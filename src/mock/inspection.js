// 无人机风电巡检业务闭环数据层
//
// 全链路：制定巡检计划 → 下发/发起巡检任务 → 执飞采集 → 缺陷按任务上报 → 人工判定是否处理
//        → 生成巡检报告（网页版 + Word）→ 维修工单指派 → 维修执行 → 关闭工单
//
// 口径说明：
//   · 任务状态机与用户实际运维流程一一对应，报告在「已判定」之后即可出具；
//   · 缺陷事件通过 架次 → 影像 的链路回溯到「某次巡检任务」，不做二次编排；
//   · 未来周期的任务（计划中/待执行）不挂载架次，用于演示「发起执行巡检任务」。

import { createRng, round, clamp, fmtYMD, fmtMD, fmtMDHM, daysAgo, TODAY, DAY } from './rng.js';
import { farms, turbines, turbineById, farmById } from './farm.js';
import { sorties, sortiesByTurbine, DRONES, TEAMS, ROUTE_TEMPLATES, routeById } from './patrol.js';
import { events, images, ruleById, ruleByType, genImagesForSortie, confirmImage, defectsOfTask, judgeProgressOfTask, handleModeOf } from './defect.js';
import { orders, orderById, createOrderFromDefect, assignOrder, startRepair, finishRepair, closeOrder } from './order.js';

const rng = createRng(3152024);

/* =========================================================================
 * 一、任务状态机
 * ======================================================================= */

/** 任务状态（按流转顺序） */
export const TASK_STATUS = ['计划中', '待执行', '执行中', '待判定', '已判定', '已完成', '已归档'];

/** 各状态对应的「下一步动作」，执行工作台据此渲染主按钮 */
export const NEXT_ACTION = {
  计划中: { label: '下发任务', next: '待执行' },
  待执行: { label: '发起执行巡检任务', next: '执行中' },
  执行中: { label: '提交缺陷复核', next: '待判定' },
  待判定: { label: '完成人工判定', next: '已判定' },
  已判定: { label: '出具巡检报告', next: '已完成' },
  已完成: { label: '报告归档', next: '已归档' },
  已归档: { label: '', next: null },
};

const STATUS_COLOR = {
  计划中: '#98a6b7',
  待执行: '#f59e0b',
  执行中: '#1668dc',
  待判定: '#7c3aed',
  已判定: '#0d9488',
  已完成: '#16a34a',
  已归档: '#5b6b80',
};

export function statusStyle(s) {
  const c = STATUS_COLOR[s] || '#98a6b7';
  return { color: c, borderColor: c + '55', background: c + '14' };
}

/* =========================================================================
 * 二、检测环境与人员（报告第 2 章的数据来源）
 * ======================================================================= */

const PILOTS = [
  { name: '张伟', cert: 'CAAC 多旋翼超视距驾驶员（Ⅳ类）', no: 'CAAC-UAV-2019-0341', hours: 1860 },
  { name: '李强', cert: 'CAAC 多旋翼超视距驾驶员（Ⅳ类）', no: 'CAAC-UAV-2020-1187', hours: 1420 },
  { name: '王磊', cert: 'CAAC 多旋翼视距内驾驶员（Ⅲ类）', no: 'CAAC-UAV-2021-2206', hours: 980 },
  { name: '刘洋', cert: 'CAAC 多旋翼超视距驾驶员（Ⅳ类）', no: 'CAAC-UAV-2018-0115', hours: 2340 },
  { name: '陈晨', cert: 'CAAC 多旋翼视距内驾驶员（Ⅲ类）', no: 'CAAC-UAV-2022-0913', hours: 760 },
  { name: '赵鹏', cert: 'CAAC 多旋翼超视距驾驶员（Ⅳ类）', no: 'CAAC-UAV-2020-0772', hours: 1310 },
];

/** 报告签署人员（编制 / 审核 / 批准） */
export const REPORT_SIGNERS = {
  编制: { name: '孙涛', role: '叶片检测技术员', cert: '风力发电机组叶片检修（中级）' },
  审核: { name: '周敏', role: '生产技术部 主管', cert: '注册设备监理师（电力）' },
  批准: { name: '郑海峰', role: '副总工程师 / 生产技术部主任', cert: '高级工程师' },
};

/** 委托单位为风电场业主，检测单位为业主下属检测中心（演示口径） */
export const ORG = {
  client: '坝上新能源发电有限公司',
  clientAddr: '河北省张家口市张北县兴和路 18 号',
  tester: '坝上新能源发电有限公司 生产技术部 无人机检测中心',
  testerAddr: '河北省张家口市张北县兴和路 18 号 调度检修楼 3 层',
  credit: 'CMA 资质认定编号 180312341234（演示值）',
};

/** 检测环境条件（按季节与场址生成，取值落在坝上真实气候区间内） */
function makeConditions(day, routeId) {
  const month = day.getMonth() + 1;
  // 坝上：冬季严寒多风，夏季温和，春秋风大
  const seasonTemp = [-12, -8, 1, 8, 15, 20, 22, 21, 15, 7, -2, -10][month - 1];
  const temp = round(seasonTemp + rng.gauss(0, 2.2), 1);
  const wind = round(clamp(rng.weibull(2.1, 5.6), 1.8, 11.4), 1);
  return {
    date: fmtYMD(day),
    weather: rng.weighted([
      { w: 46, v: '晴' }, { w: 28, v: '多云' }, { w: 14, v: '阴' }, { w: 12, v: '晴间多云' },
    ]).v,
    temp,
    humidity: rng.int(22, 58),
    pressure: round(rng.float(858, 874), 1), // 坝上海拔 1400m 左右，气压显著低于平原
    wind,
    gust: round(wind * rng.float(1.18, 1.42), 1),
    windDir: rng.pick(['西北风', '西风', '北风', '东北风']),
    visibility: rng.int(12, 30),
    cloudBase: rng.int(1500, 4200),
    illum: rng.int(26000, 88000),
    // T/CES 315-2024 规定：动态检测风速 ≤8 m/s，禁止雨雪天气作业
    flyLimit: 8,
    distance: routeId === 'RT-FULL' ? 120 : rng.int(10, 20), // 静态检测 10~20 m
  };
}

/* =========================================================================
 * 三、巡检计划
 * ======================================================================= */

export const INSPECTION_PLANS = [];
let planSeq = 0;

function pushPlan(p) {
  const plan = {
    id: `PL-${String(++planSeq).padStart(3, '0')}`,
    taskIds: [],
    createdAt: daysAgo(32),
    createdBy: '生产技术部',
    ...p,
  };
  INSPECTION_PLANS.push(plan);
  return plan;
}

/**
 * 制定依据：坝上地区机组叶片以雨蚀/沙蚀导致的叶缘损伤、雷击损伤为主，
 * 结合 NB/T 10593-2021 规定的巡检周期（叶片季度全覆盖 + 缺陷跟踪复测）确定。
 */
for (const f of farms) {
  pushPlan({
    code: `XJ-${f.id}-BLADE-${TODAY.getFullYear()}${String(TODAY.getMonth() + 1).padStart(2, '0')}`,
    name: `${f.short}·叶片月度环绕巡检`,
    farmId: f.id,
    farmName: f.name,
    routeId: 'RT-BLADE',
    routeName: '叶片三面环绕',
    cycle: '每月',
    scope: f.count,
    start: fmtYMD(daysAgo(28)),
    end: fmtYMD(daysAgo(0)),
    team: TEAMS[farms.indexOf(f) % TEAMS.length],
    droneId: DRONES[farms.indexOf(f) % 3].id,
    priority: '常规',
    basis: 'NB/T 10593-2021 规定的叶片巡检周期 + 上月缺陷跟踪复测清单',
    purpose: '覆盖全部机位叶片迎风面/背风面/前缘，识别前缘腐蚀、裂纹、雷击损伤及表面污渍，形成叶片状态画像并跟踪历史缺陷劣化趋势。',
    status: '已下发',
  });
  pushPlan({
    code: `XJ-${f.id}-TOWER-${TODAY.getFullYear()}${String(TODAY.getMonth() + 1).padStart(2, '0')}`,
    name: `${f.short}·塔筒月度竖扫`,
    farmId: f.id,
    farmName: f.name,
    routeId: 'RT-TOWER',
    routeName: '塔筒竖扫',
    cycle: '每月',
    scope: f.count,
    start: fmtYMD(daysAgo(24)),
    end: fmtYMD(daysAgo(-6)),
    team: TEAMS[(farms.indexOf(f) + 1) % TEAMS.length],
    droneId: DRONES[(farms.indexOf(f) + 1) % 3].id,
    priority: '常规',
    basis: 'DL/T 797 风力发电场检修规程 + 塔筒防腐专项跟踪',
    purpose: '沿塔筒竖直爬升分段环拍四个方位，识别塔筒锈蚀、涂层剥落、法兰螺栓标记线错位，评估防腐体系剩余寿命。',
    status: '已下发',
  });
}
pushPlan({
  code: `XJ-ALL-FULL-${TODAY.getFullYear()}Q${Math.floor(TODAY.getMonth() / 3) + 1}`,
  name: '集群场区季度全域普查',
  farmId: 'ALL',
  farmName: '坝上风电集群',
  routeId: 'RT-FULL',
  routeName: '场区全域普查',
  cycle: '每季度',
  scope: farms.length,
  start: fmtYMD(daysAgo(45)),
  end: fmtYMD(daysAgo(-45)),
  team: TEAMS[0],
  droneId: 'UAV-03',
  priority: '重点',
  basis: 'GB/T 32128 运行维护规程 + 场区道路与集电线路年度普查要求',
  purpose: '升压站、集电线路、场区道路正射扫描，生成场区正射影像图，核查净空距离、边坡与道路通行状况。',
  status: '已下发',
});

export const planById = Object.fromEntries(INSPECTION_PLANS.map((p) => [p.id, p]));

/* =========================================================================
 * 四、巡检任务
 * ======================================================================= */

export const INSPECTION_TASKS = [];
let taskSeq = 0;

const BATCH = 7;      // 每批 7 天
const BATCHES = 4;    // 近 28 天

/**
 * 批次与状态的对应关系（回填历史，保证演示数据自洽）：
 *   b = 0  最近 7 天      → 执行中 / 待判定
 *   b = 1  8~14 天前      → 待判定 / 已判定
 *   b = 2  15~21 天前     → 已完成
 *   b = 3  22~28 天前     → 已归档
 * 另加未来 7 天的计划批次 → 计划中（可演示「制定计划 → 下发 → 发起执行」）
 */
const BATCH_STATUS = [
  ['执行中', '待判定'],
  ['待判定', '已判定'],
  ['已完成', '已完成'],
  ['已归档', '已归档'],
];

function makeTask({ plan, farmId, farmName, routeId, start, end, batchLabel, status, seq }) {
  const route = routeById[routeId];
  const scopeTurbines = farmId === 'ALL'
    ? turbines
    : turbines.filter((t) => t.farmId === farmId);
  const pilot = PILOTS[seq % PILOTS.length];
  const droneId = plan?.droneId || DRONES[seq % 3].id;
  const t = {
    id: `TASK-${String(++taskSeq).padStart(3, '0')}`,
    code: `RW-${plan ? plan.farmId : farmId}-${String(seq).padStart(2, '0')}`,
    planId: plan?.id || null,
    planCode: plan?.code || null,
    planName: plan?.name || '临时任务',
    name: `${farmName.replace('风电场', '').replace('坝上风电集群', '集群')}·${route.name}·第 ${batchLabel} 批`,
    farmId,
    farmName,
    routeId,
    routeName: route.name,
    routeModel: route.model,
    team: plan?.team || TEAMS[seq % TEAMS.length],
    droneId,
    droneModel: DRONES.find((d) => d.id === droneId)?.model || '大疆 M350 RTK',
    payload: DRONES.find((d) => d.id === droneId)?.payload || 'Zenmuse H20T',
    pilot: pilot.name,
    pilotCert: pilot.cert,
    pilotNo: pilot.no,
    planned: farmId === 'ALL' ? farms.length : scopeTurbines.length,
    start: fmtYMD(start),
    end: fmtYMD(end),
    startAt: start,
    endAt: end,
    status,
    executed: [],          // 已执飞机位
    conditions: makeConditions(start, routeId),
    launchedAt: null,
    executedAt: null,
    submittedAt: null,
    judgedAt: null,
    reportedAt: null,
    archivedAt: null,
    reportNo: null,
    priority: plan?.priority || '常规',
    _scope: scopeTurbines,
  };
  INSPECTION_TASKS.push(t);
  if (plan) plan.taskIds.push(t.id);
  return t;
}

// ---- 历史批次（近 28 天） ----
for (let b = BATCHES - 1; b >= 0; b--) {
  const start = daysAgo(b * BATCH + BATCH - 1);
  const end = daysAgo(b * BATCH);
  const label = BATCHES - b;
  const st = BATCH_STATUS[b];
  let k = 0;
  for (const f of farms) {
    // 叶片环绕（本周）与塔筒竖扫交替取状态，保证两种部件都有可演示样本
    const planBlade = INSPECTION_PLANS.find((p) => p.farmId === f.id && p.routeId === 'RT-BLADE');
    const planTower = INSPECTION_PLANS.find((p) => p.farmId === f.id && p.routeId === 'RT-TOWER');
    makeTask({
      plan: planBlade, farmId: f.id, farmName: f.name, routeId: 'RT-BLADE',
      start, end, batchLabel: label, status: st[0], seq: ++k + b * 10,
    });
    makeTask({
      plan: planTower, farmId: f.id, farmName: f.name, routeId: 'RT-TOWER',
      start, end, batchLabel: label, status: st[1], seq: ++k + b * 10 + 40,
    });
  }
}

// ---- 未来批次（计划中，用于演示「制定/下发/发起执行」） ----
const futureStart = daysAgo(-1);
const futureEnd = daysAgo(-7);
for (const f of farms) {
  const planBlade = INSPECTION_PLANS.find((p) => p.farmId === f.id && p.routeId === 'RT-BLADE');
  makeTask({
    plan: planBlade, farmId: f.id, farmName: f.name, routeId: 'RT-BLADE',
    start: futureStart, end: futureEnd, batchLabel: BATCHES + 1, status: '计划中', seq: 90 + farms.indexOf(f),
  });
}

// ---- 集群全域普查（季度级，跨风场） ----
const planAll = INSPECTION_PLANS.find((p) => p.farmId === 'ALL');
makeTask({
  plan: planAll, farmId: 'ALL', farmName: '坝上风电集群', routeId: 'RT-FULL',
  start: daysAgo(BATCH * 4 - 1), end: daysAgo(BATCH * 3), batchLabel: 1, status: '已归档', seq: 70,
});
makeTask({
  plan: planAll, farmId: 'ALL', farmName: '坝上风电集群', routeId: 'RT-FULL',
  start: daysAgo(BATCH * 2 - 1), end: daysAgo(BATCH), batchLabel: 2, status: '已完成', seq: 71,
});

export const taskById = Object.fromEntries(INSPECTION_TASKS.map((t) => [t.id, t]));

/* ---------- 架次归属：把已生成的架次挂到对应任务上 ---------- */
// 匹配口径：同风场 + 同航线 + 落在任务执行期内。演示数据不额外造架次，保证链路可回溯。
const sortieOfTask = new Map();
for (const task of INSPECTION_TASKS) {
  if (task.status === '计划中' || task.status === '待执行') continue;
  const s0 = new Date(task.start).getTime();
  const s1 = new Date(task.end).getTime() + DAY;
  const related = sorties.filter(
    (s) => (task.farmId === 'ALL' || s.farmId === task.farmId)
      && s.routeId === task.routeId
      && new Date(s.at).getTime() >= s0
      && new Date(s.at).getTime() < s1,
  );
  for (const s of related) {
    s.taskId = task.id;
    s.taskCode = task.code;
    sortieOfTask.set(s.id, task.id);
    task.executed.push({
      turbineId: s.turbineId,
      turbineCode: s.turbineCode,
      sortieId: s.id,
      at: s.at,
      minutes: s.minutes,
      photos: s.photos,
      windAtFly: s.windAtFly,
      pilot: s.pilot,
      droneId: s.droneId,
      status: '已完成',
    });
  }
  if (related.length) {
    task.executedAt = related[related.length - 1].at;
    if (['待判定', '已判定', '已完成', '已归档'].includes(task.status)) task.submittedAt = task.executedAt;
    if (['已判定', '已完成', '已归档'].includes(task.status)) task.judgedAt = task.executedAt;
    if (['已完成', '已归档'].includes(task.status)) task.reportedAt = task.executedAt;
    if (task.status === '已归档') task.archivedAt = task.executedAt;
  }
}

/* ---------- 计划机位口径校正 ----------
 * 批次任务并非「全场一次飞完」：月度计划按周分成 4 个批次依次覆盖。
 * 因此：
 *   · 未来批次 / 待执行 —— 计划机位 = 本月需覆盖的全场机位数（用于展示待办规模）
 *   · 正在执行的批次 —— 计划机位 = 本批应飞架次（已飞 + 少量待飞），进度条才有意义
 *   · 已收口的批次 —— 计划机位 = 本批实际执飞机位数（历史批次不存在"未完成"）
 */
for (const task of INSPECTION_TASKS) {
  if (task.status === '计划中' || task.status === '待执行') {
    task.planned = task._scope.length;
    continue;
  }
  const perBatch = Math.max(1, Math.round(task._scope.length / BATCHES));
  task.planned = task.status === '执行中'
    ? Math.min(task._scope.length, Math.max(perBatch, task.executed.length + rng.int(1, 3)))
    : Math.max(task.executed.length, 1);
}

/* ---------- 缺陷归属：影像 → 架次 → 任务 ---------- */
for (const ev of events) {
  const taskId = ev.sortieId ? sortieOfTask.get(ev.sortieId) : null;
  if (!taskId) continue;
  const task = taskById[taskId];
  ev.taskId = task.id;
  ev.taskCode = task.code;
  ev.planId = task.planId;
  ev.planCode = task.planCode;
}

// 全局一致性：凡已生成维修工单的缺陷，必然经过人工判定且结论为「需处理」，
// 否则会出现「有工单但没有判定记录」的矛盾数据。
for (const ev of events) {
  if (!ev.orderId || ev.judge) continue;
  ev.judge = {
    id: `JD-O${String(ev.code).slice(-4)}`,
    result: '需处理',
    level: ev.level,
    handleMode: handleModeOf(ev.level),
    remark: '',
    by: rng.pick(['孙涛', '周敏', '李强']),
    at: new Date(ev.foundAt.getTime() + rng.int(4, 26) * 3600000),
    deadlineDays: ruleById[ev.ruleId]?.levels.find((l) => l.level === ev.level)?.deadline ?? 90,
    historical: true,
  };
}

/* ---------- 历史任务的缺陷回填「人工判定」结论 ---------- */
// 真实运维中，一旦任务进入「已判定」，其缺陷必然都已完成判定；
// 仅「待判定」状态的任务保留未判定缺陷，用于演示 step4 的人工判定环节。
const JUDGED_TASK_STATES = ['已判定', '已完成', '已归档'];
for (const task of INSPECTION_TASKS) {
  if (!JUDGED_TASK_STATES.includes(task.status)) continue;
  for (const ev of defectsOfTask(task.id)) {
    if (ev.judge) continue;
    // 真实运维里叶片缺陷以涂层/前缘膜类轻微损伤为主，真正需要开工作票处理的占比不高；
    // 这里按「约一半需处理」设定，避免出现「绝大多数缺陷都要检修」的失真分布。
    const result = rng.weighted([
      { w: 30, v: '持续观察' },
      { w: 18, v: '无需处理' },
      { w: 52, v: '需处理' },
    ]).v;
    ev.judge = {
      id: `JD-H${String(ev.code).slice(-4)}`,
      result,
      level: ev.level,
      handleMode: result === '需处理' ? handleModeOf(ev.level) : '不处置',
      remark: '',
      by: rng.pick(['孙涛', '周敏', '李强']),
      at: new Date(ev.foundAt.getTime() + rng.int(4, 30) * 3600000),
      deadlineDays: ruleById[ev.ruleId]?.levels.find((l) => l.level === ev.level)?.deadline ?? 90,
      historical: true,
    };
    if (result !== '需处理') {
      ev.status = '已闭环';
      ev.closedAt = new Date(ev.judge.at.getTime() + rng.int(1, 6) * 86400000);
      ev.overdue = false;
      ev.closedByJudge = true;
    }
  }
}

/* ---------- 一致性收口：判定之前不可能已经进入处置流程 ---------- */
// defect.js 的初始状态是按「缺陷处理时限的消耗度」模拟出来的（时限快用完就大概率已闭环），
// 这个口径对「无巡检任务归属的存量缺陷」成立，但对「还等着人工判定的巡检任务」不成立：
// 任务停在执行中/待判定，名下缺陷却已经是已派单/执行中/已闭环，等于「没判定就先修完了」。
//
// 判定是按任务批次做的（step4「人工判定是否需处理」），因此口径统一为：
//   · 尚未进入判定环节的任务（计划中/待执行/执行中/待判定）—— 名下缺陷一律回到「待判定」，
//     并回收此前为它们生成的维修工单，避免「任务还没判定，工单已经在办」的矛盾；
//   · 已判定及之后的任务 —— 保持「判定已完成」的既成事实，不作回落。
const OPEN_TASK_STATES = ['计划中', '待执行', '执行中', '待判定'];
const recycledOrderIds = new Set();

for (const task of INSPECTION_TASKS) {
  if (!OPEN_TASK_STATES.includes(task.status)) continue;
  for (const ev of defectsOfTask(task.id)) {
    if (ev.mergedInto) continue;
    if (ev.orderId) recycledOrderIds.add(ev.orderId);
    ev.judge = null;
    ev.status = '待判定';
    ev.assignee = null;
    ev.closedAt = null;
    ev.closedByJudge = false;
    ev.orderId = null;
    ev.orderCode = null;
    ev.orderStatus = null;
    ev.overdue = false;
    // 时限从「本次上报」重新起算，否则会把上月遗留的剩余天数带到新周期
    ev.daysLeft = ruleById[ev.ruleId]?.levels.find((l) => l.level === ev.level)?.deadline ?? ev.daysLeft;
    ev.deadlineAt = new Date(ev.foundAt.getTime() + ev.daysLeft * 86400000);
  }
}

// 回收工单：这些工单的「来源缺陷」已回到待判定，工单本身不再成立。
// 不回收会让工单列表里出现指向「未判定缺陷」的孤单，把 缺陷 → 工单 的统计口径搞乱。
if (recycledOrderIds.size) {
  for (let i = orders.length - 1; i >= 0; i--) {
    if (recycledOrderIds.has(orders[i].id)) orders.splice(i, 1);
  }
  for (const id of recycledOrderIds) delete orderById[id];
}

/* ---------- 已出具报告的任务：判定为「需处理」的缺陷必须已生成维修工单 ---------- */
// 任务能走到「已完成/已归档」，前提是本批次缺陷已完成判定与工单指派；
// 维修是否结束属于工单侧的进度（可跨月推进），不阻塞任务归档。
// 这一步把「缺陷池」收紧到真正还没派单的那部分，使 缺陷→工单 的统计口径自洽。
const ORDERED_TASK_STATES = ['已完成', '已归档'];
const OWNERS = ['王磊', '赵鹏', '陈晨', '孙涛', '周敏', '李强', '刘洋', '张伟'];

/** 把工单整条时间轴平移到 createdAt=toAt（写操作 API 以「现在」为基准，回填历史需平移） */
function shiftOrderHistory(order, toAt) {
  const now = Date.now();
  // 回填的是「已经发生过」的历史，整条时间轴必须落在过去。
  // toAt 取自「缺陷判定时刻 +1~4h」，判定发生在今晚时加时后会跨过零点，
  // 用「现在 - 1h」作上限既能保留先后关系，又不会把时间轴推到未来。
  // 每张单再随机错开 0~5h，避免几百张历史工单被压到同一秒。
  const ceiling = now - 300000 - rng.int(0, 300) * 60000;
  const anchor = Math.min(toAt.getTime(), ceiling);
  const delta = anchor - order.createdAt.getTime();
  const mv = (d) => (d ? new Date(d.getTime() + delta) : d);

  order.createdAt = new Date(order.createdAt.getTime() + delta);
  order.planStart = mv(order.planStart);
  order.planEnd = mv(order.planEnd);
  order.assignedAt = mv(order.assignedAt);

  // 「已经发生」的时刻不允许落到未来：按时间倒序逐个回压，保证严格递增且在 ceiling 之前。
  const nodes = [];
  const add = (o, k) => { if (o && o[k]) nodes.push([o, k]); };
  add(order, 'actualStart'); add(order, 'actualEnd'); add(order, 'closedAt');
  if (order.repair) {
    add(order.repair, 'startedAt'); add(order.repair, 'finishedAt'); add(order.repair, 'acceptedAt');
    for (const r of order.repair.records) add(r, 'at');
  }
  for (const s of order.steps) if (s.done) add(s, 'at');
  nodes.sort((a, b) => a[0][a[1]] - b[0][b[1]]);
  let limit = ceiling;
  for (let i = nodes.length - 1; i >= 0; i--) {
    const [o, k] = nodes[i];
    const t = Math.min(o[k].getTime() + delta, limit);
    o[k] = new Date(t);
    limit = t - 60000; // 相邻环节至少间隔 1 分钟，时序仍可读
  }
  // 建单与计划开工必须早于第一个已发生环节
  if (nodes.length) {
    const earliest = nodes[0][0][nodes[0][1]].getTime() - 300000;
    if (order.createdAt.getTime() > earliest) order.createdAt = new Date(earliest);
    if (order.planStart.getTime() > earliest) order.planStart = new Date(earliest);
  }

  order.overdue = order.status !== '已闭环' && order.planEnd < TODAY;
  const ev = events.find((e) => e.id === order.eventId);
  if (ev && order.status === '已闭环') ev.closedAt = new Date(Math.min(mv(ev.closedAt).getTime(), ceiling));
}

for (const task of INSPECTION_TASKS) {
  if (!ORDERED_TASK_STATES.includes(task.status)) continue;
  for (const ev of defectsOfTask(task.id)) {
    if (ev.judge?.result !== '需处理' || ev.orderId) continue;
    const order = createOrderFromDefect(ev, {
      team: rng.pick(TEAMS),
      owner: rng.pick(OWNERS),
      operator: ev.judge.by,
      remark: ev.judge.remark,
    });
    order.cost = Math.round(rng.float(1200, 46000) * 0.1) * 10;
    order.powerOffWindow = order.needStop
      ? `${fmtMD(new Date(ev.judge.at.getTime() + rng.int(1, 3) * 86400000))} ${rng.pick(['06:00–11:00', '09:00–16:00', '13:00–18:00'])}`
      : '不停机（可在线处理）';

    // 越早发现的缺陷，闭环概率越高
    const ageDays = Math.round((TODAY - ev.foundAt) / 86400000);
    const r = rng.next();
    const closeP = ageDays > 60 ? 0.96 : ageDays > 30 ? 0.9 : 0.82;
    const toAt = new Date(ev.judge.at.getTime() + rng.int(1, 3) * 3600000);
    // 一次完整闭环（排产 → 停机窗口 → 高空修复 → 固化 → 验收）至少跨若干天。
    // 判定就发生在近几天的缺陷物理上不可能已经修完，这类单只推进到在办状态，
    // 否则会把「完工、验收」时刻挤到未来，出现「已闭环但还没修」的时间悖论。
    const roomDays = (Date.now() - toAt.getTime()) / 86400000;
    if (r < closeP && roomDays > 8) {
      startRepair(order, { by: order.owner });
      finishRepair(order, { by: order.owner });
      closeOrder(order, { result: '合格', by: rng.pick(['李强', '孙涛']), remark: '修复区外观平整，敲击无空鼓，符合 NB/T 10561-2021 验收要求。' });
    } else if (r < closeP + 0.07 && roomDays > 4) {
      startRepair(order, { by: order.owner });
      finishRepair(order, { by: order.owner });
    } else if (r < closeP + 0.13 && roomDays > 1) {
      startRepair(order, { by: order.owner });
    }
    shiftOrderHistory(order, toAt);
  }
}

/* ---------- 存量缺陷（无巡检任务归属）的判定回填 ---------- */
// 缺陷库里的缺陷不只来自无人机巡检：还有在线监测告警与往期人工巡检补录。
// 这些记录同样必须有判定结论，否则列表里会长期存在「找不到归属、也没有处置意见」的行。
const legacyPool = [];
for (const ev of events) {
  if (ev.taskId || ev.judge || ev.mergedInto) continue;
  // 监测告警以跟踪观察为主，影像补录的缺陷需要处置的比例更高
  const result = rng.weighted(ev.fromMonitor
    ? [{ w: 62, v: '持续观察' }, { w: 22, v: '无需处理' }, { w: 16, v: '需处理' }]
    : [{ w: 34, v: '持续观察' }, { w: 24, v: '无需处理' }, { w: 42, v: '需处理' }]).v;
  ev.judge = {
    id: `JD-L${String(ev.code).slice(-4)}`,
    result,
    level: ev.level,
    handleMode: result === '需处理' ? handleModeOf(ev.level) : '不处置',
    remark: ev.fromMonitor ? '在线监测告警，结合运行工况跟踪观察。' : '往期巡检补录缺陷，按缺陷规则复核。',
    by: rng.pick(['孙涛', '周敏', '李强', '刘洋']),
    at: new Date(Math.min(ev.foundAt.getTime() + rng.int(6, 48) * 3600000, Date.now())),
    deadlineDays: ruleById[ev.ruleId]?.levels.find((l) => l.level === ev.level)?.deadline ?? 90,
    historical: true,
    legacy: true,
  };
  if (result !== '需处理') {
    ev.status = '已闭环';
    // 闭环时间同样不能落到未来（判定就在近期时 +1~8 天会越界）
    ev.closedAt = new Date(Math.min(ev.judge.at.getTime() + rng.int(1, 8) * 86400000, Date.now() - 3600000));
    ev.overdue = false;
    ev.closedByJudge = true;
  } else {
    legacyPool.push(ev);
  }
}

// 存量「需处理」缺陷同样进入工单流程（历史批次，绝大多数已闭环）
for (const ev of legacyPool) {
  const order = createOrderFromDefect(ev, {
    team: rng.pick(TEAMS),
    owner: rng.pick(OWNERS),
    operator: ev.judge.by,
    remark: ev.judge.remark,
  });
  order.cost = Math.round(rng.float(800, 32000) * 0.1) * 10;
  const r = rng.next();
  const toAt = new Date(ev.judge.at.getTime() + rng.int(1, 4) * 3600000);
  const roomDays = (Date.now() - toAt.getTime()) / 86400000;
  if (r < 0.78 && roomDays > 8) {
    startRepair(order, { by: order.owner });
    finishRepair(order, { by: order.owner });
    closeOrder(order, { result: '合格', by: rng.pick(['李强', '孙涛']), remark: '修复区检查合格，工作票已终结。' });
  } else if (r < 0.86 && roomDays > 4) {
    startRepair(order, { by: order.owner });
    finishRepair(order, { by: order.owner });
  } else if (r < 0.93 && roomDays > 1) {
    startRepair(order, { by: order.owner });
  }
  shiftOrderHistory(order, toAt);
}

// 报告编号（已出具报告的任务）
for (const task of INSPECTION_TASKS) {
  if (task.status === '已完成' || task.status === '已归档') {
    task.reportNo = `XJBG-${task.farmId}-${task.start.slice(0, 4)}${task.start.slice(5, 7)}-${task.code.slice(-2)}`;
  }
}

/* =========================================================================
 * 五、任务聚合
 * ======================================================================= */

export function taskSorties(task) {
  return task.executed
    .map((x) => sorties.find((s) => s.id === x.sortieId))
    .filter(Boolean)
    .sort((a, b) => b.at - a.at);
}

/**
 * 某次巡检任务的缺陷（不含「已合并的重复上报」）。
 * 同机位同部件同类型的重复检出会互相合并，只保留一条主记录；
 * 被合并的那条在缺陷列表里本就不展示，若仍计入任务统计，
 * 会出现「任务显示待判定 20 处，判定页只有 12 处可判」这种永远收不了口的情况。
 */
export function taskDefects(task) {
  return defectsOfTask(task.id).filter((e) => !e.mergedInto);
}

export function taskStats(task) {
  const defs = taskDefects(task);
  const withJudge = defs.filter((d) => d.judge);
  const needHandle = withJudge.filter((d) => d.judge.result === '需处理');
  const ordersOfTask = orders.filter((o) => defs.some((d) => d.id === o.eventId));
  return {
    planned: task.planned,
    executed: task.executed.length,
    progress: task.planned ? round(Math.min(100, (task.executed.length / task.planned) * 100), 1) : 0,
    sorties: task.executed.length,
    photos: task.executed.reduce((s, x) => s + x.photos, 0),
    minutes: round(task.executed.reduce((s, x) => s + x.minutes, 0), 1),
    defects: defs.length,
    defectsJudged: withJudge.length,
    needHandle: needHandle.length,
    noHandle: withJudge.filter((d) => d.judge.result !== '需处理').length,
    pendingJudge: defs.length - withJudge.length,
    orders: ordersOfTask.length,
    ordersClosed: ordersOfTask.filter((o) => o.status === '已闭环').length,
    byLevel: {
      危急: defs.filter((d) => d.level === '危急').length,
      严重: defs.filter((d) => d.level === '严重').length,
      一般: defs.filter((d) => d.level === '一般').length,
    },
  };
}

function computeInspectionSummary() {
  const byStatus = {};
  for (const s of TASK_STATUS) byStatus[s] = 0;
  for (const t of INSPECTION_TASKS) byStatus[t.status] = (byStatus[t.status] || 0) + 1;
  const done = INSPECTION_TASKS.filter((t) => ['已完成', '已归档'].includes(t.status));
  return {
    plans: INSPECTION_PLANS.length,
    tasks: INSPECTION_TASKS.length,
    byStatus,
    active: INSPECTION_TASKS.filter((t) => ['执行中', '待判定', '已判定'].includes(t.status)).length,
    reported: done.length,
    pendingJudge: events.filter((e) => e.taskId && !e.judge && !e.mergedInto).length,
    needHandle: events.filter((e) => e.judge?.result === '需处理' && !e.orderId).length,
  };
}

/**
 * 巡检任务聚合。
 *
 * ⚠️ 必须走 Proxy 实时重算，不能是模块装载时算好的一次性快照。
 * 这个对象被任务页指标卡、报告页门槛、侧边栏角标、闭环看板共同消费；
 * 做成快照的话，用户在工作台推进一步后，指标卡里的「执行中 / 待判定」会原地不动 ——
 * 数据和列表对不上，是比数字错更糟的体验。同类问题在 orderStats / defectStats 上已修过。
 */
export const inspectionSummary = new Proxy({}, {
  get: (_, k) => computeInspectionSummary()[k],
  has: (_, k) => k in computeInspectionSummary(),
  ownKeys: () => Reflect.ownKeys(computeInspectionSummary()),
  getOwnPropertyDescriptor: (_, k) => (
    k in computeInspectionSummary()
      ? { configurable: true, enumerable: true, value: computeInspectionSummary()[k] }
      : undefined
  ),
});

export const inspectionSummarySnapshot = computeInspectionSummary;

/* =========================================================================
 * 六、写操作：制定计划 → 下发 → 发起执行 → 上报缺陷 → 提交复核
 * ======================================================================= */

/** ① 制定巡检计划 */
let newPlanSeq = 0;
export function createInspectionPlan(form) {
  const farm = farmById[form.farmId];
  const route = routeById[form.routeId] || ROUTE_TEMPLATES[0];
  const now = new Date();
  const plan = {
    id: `PL-N${String(++newPlanSeq).padStart(2, '0')}`,
    code: form.code || `XJ-${form.farmId}-${route.id.slice(3)}-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}-N${newPlanSeq}`,
    name: form.name || `${farm?.short || form.farmId}·${route.name}`,
    farmId: form.farmId,
    farmName: farm?.name || form.farmId,
    routeId: route.id,
    routeName: route.name,
    cycle: form.cycle || '每月',
    scope: form.scope || (form.farmId === 'ALL' ? farms.length : farm?.count || 0),
    start: form.start,
    end: form.end,
    team: form.team || TEAMS[0],
    droneId: form.droneId || DRONES[0].id,
    priority: form.priority || '常规',
    basis: form.basis || '按 NB/T 10593-2021 规定的巡检周期制定',
    purpose: form.purpose || `按 ${route.name} 航线对目标机位实施全覆盖检测。`,
    status: '已下发',
    taskIds: [],
    createdAt: now,
    createdBy: 'admin',
    fresh: true,
  };
  INSPECTION_PLANS.unshift(plan);
  planById[plan.id] = plan;
  return plan;
}

/** ② 下发计划 → 生成巡检任务 */
export function launchPlan(plan, { batchLabel } = {}) {
  const n = plan.taskIds.length + 1;
  const task = makeTask({
    plan,
    farmId: plan.farmId,
    farmName: plan.farmName,
    routeId: plan.routeId,
    start: new Date(plan.start),
    end: new Date(plan.end),
    batchLabel: batchLabel || n,
    status: '待执行',
    seq: 200 + n,
  });
  taskById[task.id] = task;
  task.launchedAt = new Date();
  return task;
}

/**
 * ②′ 下发任务：计划中 → 待执行。
 * 计划页「下发任务」会直接生成待执行任务，但未来批次的任务是随计划预生成的，
 * 停在「计划中」——执行工作台必须能把它下发出去，否则这条链路走不下去。
 */
export function dispatchTask(task, operator = 'admin') {
  if (!task || task.status !== '计划中') return task;
  task.status = '待执行';
  task.launchedAt = task.launchedAt || new Date();
  task.dispatchedAt = new Date();
  task.dispatchedBy = operator;
  return task;
}

/** ③ 发起执行巡检任务 */
export function startTask(task, operator = 'admin') {
  task.status = '执行中';
  task.launchedAt = task.launchedAt || new Date();
  task.startedBy = operator;
  task.startedAt = new Date();
  return task;
}

let liveSortieSeq = 9000;

/**
 * ④ 执飞单台机位：生成架次 + 采集影像（AI 识别结果标记为待上报）
 * 演示环境中单机执行是瞬时的（真实场景为 12~18 min 飞行 + 20~900 min 复核）。
 */
export function executeTurbine(task, turbine, { operator = 'admin' } = {}) {
  const route = routeById[task.routeId];
  const drone = DRONES.find((d) => d.id === task.droneId) || DRONES[0];
  const photos = rng.int(route.photos[0], route.photos[1]);
  const minutes = round(rng.float(route.minutes[0], route.minutes[1]), 1);
  const at = new Date();

  const sortie = {
    id: `SORTIE-N${String(++liveSortieSeq).padStart(4, '0')}`,
    taskId: task.id,
    taskCode: task.code,
    farmId: task.farmId,
    farmName: task.farmName,
    turbineId: turbine.id,
    turbineCode: turbine.code,
    routeId: route.id,
    routeName: route.name,
    droneId: drone.id,
    pilot: task.pilot,
    at,
    minutes,
    photos,
    windAtFly: task.conditions ? round(clamp(task.conditions.wind + rng.gauss(0, 0.6), 1.5, 11.5), 1) : 6,
    status: '已完成',
    live: true,
  };
  sorties.push(sortie);
  (sortiesByTurbine[turbine.id] ||= []).push(sortie);

  const imgs = genImagesForSortie(sortie, { auto: false });
  const detected = imgs.filter((i) => i.hasDefect);

  task.executed.push({
    turbineId: turbine.id,
    turbineCode: turbine.code,
    sortieId: sortie.id,
    at,
    minutes,
    photos,
    windAtFly: sortie.windAtFly,
    pilot: sortie.pilot,
    droneId: sortie.droneId,
    status: '已完成',
  });
  task.executedAt = at;
  task.executedBy = operator;
  task.status = '执行中';

  return { sortie, images: imgs, detected };
}

/** 批量执飞（连续 n 台未执行的机位） */
export function autoExecute(task, n = 1, { operator = 'admin' } = {}) {
  const done = new Set(task.executed.map((x) => x.turbineId));
  const todo = task._scope.filter((t) => !done.has(t.id)).slice(0, n);
  const out = [];
  for (const t of todo) out.push({ turbine: t, ...executeTurbine(task, t, { operator }) });
  return out;
}

/** ⑤ 缺陷上报：把 AI 检出的缺陷按当前任务写入缺陷库 */
export function reportDefect(task, img, { type, level, operator = 'admin' } = {}) {
  const ev = confirmImage(img, {
    type: type || img.aiType,
    level: level || img.level,
    operator,
    taskId: task.id,
    taskCode: task.code,
    planId: task.planId,
    planCode: task.planCode,
  });
  ev.sortieId = img.sortieId;
  task.defectReportedAt = new Date();
  return ev;
}

/** ⑥ 提交缺陷复核 → 任务进入待判定 */
export function submitTask(task, operator = 'admin') {
  task.status = '待判定';
  task.submittedAt = new Date();
  task.submittedBy = operator;
  return task;
}

/** 完成任务判定（全部缺陷已判定时由调用方触发） */
export function markJudged(task, operator = 'admin') {
  if (task.status === '待判定') {
    task.status = '已判定';
    task.judgedAt = new Date();
    task.judgedBy = operator;
  }
  return task;
}

/**
 * step4 收口：本任务名下缺陷全部有判定结论时，自动把任务由「待判定」推进到「已判定」。
 *
 * 这是「生成报告必须先完成人工审核」这条约束的落地点：
 * 人工判定分散在「缺陷事件」页逐条做，任务状态必须跟着判定进度自己往前走，
 * 否则任务会永远停在待判定，报告页也就永远拿不到可出具的任务。
 *
 * @returns {boolean} 本次调用是否发生了状态推进
 */
export function syncTaskJudgement(task, operator = 'admin') {
  if (!task || task.status !== '待判定') return false;
  const p = judgeProgressOfTask(task.id);
  if (!p.allJudged) return false;
  markJudged(task, operator);
  return true;
}

/** 报告出具 / 归档 */
export function markReported(task, reportNo, operator = 'admin') {
  task.reportNo = reportNo;
  if (task.status === '已判定') task.status = '已完成';
  task.reportedAt = new Date();
  task.reportedBy = operator;
  return task;
}

export function archiveTask(task, operator = 'admin') {
  task.status = '已归档';
  task.archivedAt = new Date();
  task.archivedBy = operator;
  return task;
}

/* =========================================================================
 * 六′、流程引导：每一步的「下一步动作」与「报告门槛」
 * 驾驶舱、任务页、执行工作台、报告页都从这里取口径，避免各页各写一套。
 * ======================================================================= */

/** 可出具报告的任务状态 */
export const REPORTABLE_TASK_STATES = ['已判定', '已完成', '已归档'];

/** 当前步骤的下一步动作（供各页统一渲染主按钮与引导文案） */
export function taskNextAction(task) {
  if (!task) return null;
  const st = taskStats(task);
  switch (task.status) {
    case '计划中':
      return {
        key: 'dispatch', kind: 'dispatch', label: '下发任务',
        desc: '计划已制定。下发后生成待执行的巡检任务，并通知执行班组。',
      };
    case '待执行':
      return {
        key: 'start', kind: 'start', label: '发起执行巡检任务',
        desc: '作业条件、执飞设备与飞手执照已校核，可开始执飞采集。',
      };
    case '执行中':
      return {
        key: 'submit', kind: 'submit',
        label: `提交缺陷复核（${st.defects} 处）`,
        disabled: !st.defects,
        disabledReason: '尚未上报任何缺陷：请先执飞采集并把 AI 检出的疑似缺陷上报到缺陷库',
        desc: `已执飞 ${st.executed}/${st.planned} 台。执飞完成后上报缺陷，再提交人工复核。`,
      };
    case '待判定':
      return {
        key: 'judge', kind: 'judge',
        label: st.pendingJudge ? `执行人工判定（剩 ${st.pendingJudge} 处）` : '完成人工判定',
        desc: '全部缺陷给出处理意见后，任务自动进入「已判定」，即可出具报告。',
      };
    case '已判定':
      return {
        key: 'report', kind: 'report', label: '出具巡检报告',
        desc: '人工审核已完成，可生成网页版报告并下载 Word 版。',
      };
    case '已完成':
      return {
        key: 'archive', kind: 'archive', label: '报告归档',
        desc: `报告 ${task.reportNo || ''} 已出具，归档后本次巡检闭环。`,
      };
    default:
      return { key: 'done', kind: 'done', label: '', desc: '任务已归档，本次巡检全流程闭环完成。' };
  }
}

/**
 * 报告出具门槛：先完成人工判定，才允许生成巡检报告。
 * 返回 { ok, code, title, desc, action }，视图据此渲染「可出具」或「阻断 + 跳转」。
 */
export function reportGate(task) {
  if (!task) {
    return {
      ok: false, code: 'no-task', title: '未选择巡检任务',
      desc: '请先在上方选择需要出具报告的任务。', action: null,
    };
  }
  const p = judgeProgressOfTask(task.id);
  const backToExec = { label: '前往执行工作台', to: { path: '/check/execute', query: { task: task.id } } };
  const toJudge = {
    label: p.pending ? `前往人工判定（剩 ${p.pending} 处）` : '前往人工判定',
    to: { path: '/diz/events', query: { task: task.id, stage: 'pendingJudge' } },
  };

  if (task.status === '计划中' || task.status === '待执行') {
    return {
      ok: false, code: 'not-started', title: '任务尚未执行，没有检测数据',
      desc: `该任务当前状态为「${task.status}」，尚未执飞采集影像。检测报告必须基于实际检测数据生成。`,
      action: backToExec,
    };
  }
  if (task.status === '执行中') {
    const st = taskStats(task);
    return {
      ok: false, code: 'executing', title: '任务仍在执行中，尚未提交人工判定',
      desc: `已执飞 ${st.executed}/${st.planned} 台，确认缺陷 ${st.defects} 处。请先在执行工作台提交缺陷复核。`,
      action: backToExec,
    };
  }
  if (task.status === '待判定') {
    return {
      ok: false, code: 'pending-judge', title: '人工判定未完成，暂不能生成报告',
      desc: `本任务共 ${p.total} 处缺陷，已判定 ${p.judged} 处，仍有 ${p.pending} 处未给出处理意见。按闭环要求，全部缺陷判定完成后才可出具报告。`,
      action: toJudge,
    };
  }
  // 已判定 / 已完成 / 已归档 —— 再兜底校验一次判定完整性
  if (!p.allJudged) {
    return {
      ok: false, code: 'pending-judge', title: '人工判定未完成，暂不能生成报告',
      desc: `仍有 ${p.pending} 处缺陷未给出处理意见（共 ${p.total} 处）。`,
      action: toJudge,
    };
  }
  const label = { 已判定: '待出具', 已完成: '已出具', 已归档: '已归档' }[task.status] || '';
  return {
    ok: true, code: 'ok',
    title: `人工审核已完成（${p.judged}/${p.total} 处已判定），可生成巡检报告`,
    desc: `报告状态：${label}${task.reportNo ? ' · 编号 ' + task.reportNo : ''}`,
    action: null,
  };
}

/** 可执行机位（尚未执飞） */
export function remainingTurbines(task) {
  const done = new Set(task.executed.map((x) => x.turbineId));
  return task._scope.filter((t) => !done.has(t.id));
}

/* =========================================================================
 * 六″、作业条件校核：风速超限时的出口
 * 场景：任务已下发、班组已到位，但现场风速 10.3 m/s > 限值 8 m/s 不能起飞。
 * 真实系统里调度员会「刷新气象报文 → 等下一个作业窗口」，这里给出两个对应动作，
 * 否则演示链路会卡在「待执行」再也推不动。
 * ======================================================================= */

/**
 * 重新校核作业条件：向气象源再要一次现场实测（风速/阵风/能见度都会变）。
 * 真实系统对接气象 API；演示环境用确定性随机流重采样，并记录观测时间。
 */
export function refreshConditions(task) {
  if (!task) return null;
  const c = makeConditions(new Date(), task.routeId);
  c.observedAt = new Date();
  c.source = '现场实测 · 手动重校';
  task.conditions = c;
  return c;
}

/**
 * 等待下一个满足起飞条件的作业窗口：
 * 连续重采样，直到风速 ≤ 作业限值（等价于「等风停」），最多试 max 次。
 * 演示辅助 —— 真实场景由调度员等待气象窗口，这里一次性推进到窗口出现。
 */
export function waitForFlyWindow(task, max = 60) {
  if (!task) return null;
  for (let i = 0; i < max; i++) {
    const c = makeConditions(new Date(), task.routeId);
    c.observedAt = new Date();
    c.source = `等待作业窗口 · 第 ${i + 1} 次报文`;
    task.conditions = c;
    if (c.wind <= c.flyLimit) return c;
  }
  return task.conditions;
}

/** 作业条件是否满足起飞（T/CES 315-2024：动态检测风速 ≤ 8 m/s） */
export function isFlyable(task) {
  return !!task && task.conditions.wind <= task.conditions.flyLimit;
}

/* =========================================================================
 * 七、报告选单：默认给出「最值得展示」的任务
 * ======================================================================= */

/**
 * 默认报告任务：优先取「最近的、已完成且样本充足」的批次任务。
 * 领导翻报告时第一眼看到的应是本周期最新一份，同时缺陷样本要足够撑起分析章节。
 */
export const defaultReportTask = (() => {
  const RANK = { 已判定: 3, 已完成: 2, 已归档: 1 };
  const cands = INSPECTION_TASKS.filter(
    (t) => RANK[t.status] && taskStats(t).defects >= 8,
  );
  if (!cands.length) return INSPECTION_TASKS[0] || null;
  const best = cands.filter((t) => t.status === '已完成');
  const pool = best.length ? best : cands;
  return pool.slice().sort(
    (a, b) => new Date(b.start) - new Date(a.start) || taskStats(b).defects - taskStats(a).defects,
  )[0];
})();

/**
 * 演示任务：优先给出「下一步马上能做动作」的任务，让引导卡点进去就能接着走。
 * 优先级：待执行（可直接发起执行）> 计划中（需先下发）> 执行中（可执飞/提交复核）> 待判定（可去判定）。
 * 不宜直接给「待判定」——那是流程的后半段，点进去反而没有可执行的下一步。
 */
export const demoTask = (() => {
  const PREF = ['待执行', '计划中', '执行中', '待判定'];
  for (const s of PREF) {
    const pool = INSPECTION_TASKS.filter((t) => t.status === s);
    if (!pool.length) continue;
    if (s === '待判定') {
      // 待判定里挑缺陷最少的，避免演示时要点几十次
      return pool.slice().sort((a, b) => taskStats(a).pendingJudge - taskStats(b).pendingJudge)[0];
    }
    return pool.slice().sort((a, b) => new Date(a.start) - new Date(b.start))[0];
  }
  return INSPECTION_TASKS[0] || null;
})();

/** 待判定任务（判定的入口列表） */
export const tasksPendingJudge = () => INSPECTION_TASKS.filter((t) => t.status === '待判定');

export { sorties, turbines, farms, farmById, turbineById, DRONES, TEAMS, ROUTE_TEMPLATES, routeById, fmtYMD, fmtMD, fmtMDHM, daysAgo, TODAY, round, clamp };
