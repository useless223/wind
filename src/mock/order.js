// 检修作业：工单（缺陷转工单 / 流转 / 工作票 / 停电窗口 / 催办）
//
// 口径：高空作业类缺陷需停机作业，必须配套工作票与停电窗口；
//       危急缺陷 24h 内响应、7 天闭环，严重 30 天，一般纳入批次集中处理。

import { createRng, round, fmtYMD, fmtMD, fmtMDHM, daysAgo, TODAY } from './rng.js';
import { turbineById } from './farm.js';
import { events, ruleByType } from './defect.js';
import { TEAMS } from './patrol.js';

const rng = createRng(88013);

const PERSONS = ['王磊', '赵鹏', '陈晨', '孙涛', '周敏', '李强', '刘洋', '张伟'];
const SPARES = {
  叶片: ['前缘保护漆 8kg', '玻纤布 + 环氧树脂 5kg', '叶尖接闪器 1 套', '前缘保护膜 12m'],
  塔筒: ['M36×180 高强螺栓 12 套', '防腐底漆+面漆 15kg', '密封胶 6 支'],
  机舱: ['齿轮箱滤芯 2 只', '发电机轴承 1 套', '液压油 20L', '机舱罩密封条 4m'],
  基础: ['环氧灌浆料 25kg', '锚栓防腐膏 3kg'],
};

function workPermit(n) {
  return `WPK-${TODAY.getFullYear()}${String(TODAY.getMonth() + 1).padStart(2, '0')}-${String(n).padStart(4, '0')}`;
}

function stepsFor(order) {
  const base = [
    { name: '缺陷确认与勘察', role: '技术员' },
    { name: '安全交底', role: '工作负责人' },
    { name: '工作票签发', role: '值班长' },
    { name: '停机挂牌', role: '运行值班' },
    { name: '高空作业修复', role: '检修班组' },
    { name: '质量验收', role: '技术员' },
    { name: '恢复运行与工作票终结', role: '值班长' },
  ];
  const doneCount =
    order.status === '已闭环' ? 7
      : order.status === '待验收' ? 6
        : order.status === '执行中' ? rng.int(3, 5)
          : order.status === '已派单' ? rng.int(1, 3)
            : 0;
  // 已完成环节的时刻不能超过「最后一个已发生的时间点」，否则会出现
  // 「已派单」的工单里却写着「质量验收已完成 · 时间是后天」这种时间悖论。
  const times = layoutStepTimes(doneCount, order.planStart.getTime(), happenedCap(order));
  return base.map((b, i) => ({ ...b, done: i < doneCount, at: i < doneCount ? times[i] : null }));
}

/** 工单编号 WO-年月-序号 */
function orderCode(n) {
  return `WO-${TODAY.getFullYear()}${String(TODAY.getMonth() + 1).padStart(2, '0')}-${String(n).padStart(4, '0')}`;
}

export const orders = [];
let seq = 0;

// ① 缺陷转工单：危急 100%、严重 70%、一般 8%
for (const ev of events) {
  const p = ev.level === '危急' ? 1 : ev.level === '严重' ? 0.7 : 0.08;
  if (rng.next() >= p) continue;

  const t = turbineById[ev.turbineId];
  const rule = ruleByType[ev.type];
  const n = ++seq;

  // 响应时限：危急 1 天、严重 3 天、一般 15 天
  const responseDays = ev.level === '危急' ? 1 : ev.level === '严重' ? 3 : 15;
  const planStart = new Date(ev.foundAt.getTime() + rng.int(1, responseDays) * 86400000);
  const workDays = ev.level === '危急' ? rng.int(1, 3) : ev.level === '严重' ? rng.int(2, 6) : rng.int(3, 10);
  const planEnd = new Date(planStart.getTime() + workDays * 86400000);

  const w = ev.level === '危急' ? [0, 8, 22, 18, 52] : ev.level === '严重' ? [6, 16, 20, 14, 44] : [22, 18, 14, 10, 36];
  // 计划完工日期已过：工单绝大多数应已闭环，仅少数遗留形成逾期（真实运维场景中逾期占比约 5%~8%）
  const planEndPassed = planEnd < TODAY;
  let status;
  if (planEndPassed) {
    const r = rng.next();
    status = r < 0.93 ? '已闭环' : r < 0.965 ? '待验收' : r < 0.985 ? '执行中' : '已派单';
  } else {
    status = rng.weighted(w.map((x, i) => ({ w: x, v: ['待派单', '已派单', '执行中', '待验收', '已闭环'][i] }))).v;
    if (status === '已闭环') status = '执行中'; // 未到计划完工日一般不闭环
  }
  const closed = status === '已闭环';
  const started = ['执行中', '待验收', '已闭环'].includes(status);
  const overdue = !closed && planEnd < TODAY;
  const needStop = rng.next() < 0.82; // 高空作业普遍需要停机

  const actualStart = started ? new Date(planStart.getTime() + rng.int(-1, 4) * 86400000) : null;
  const actualEnd = closed ? new Date(actualStart.getTime() + rng.int(1, workDays + 3) * 86400000) : null;

  const order = {
    id: `WD-${String(n).padStart(4, '0')}`,
    code: orderCode(n),
    category: ev.level === '危急' ? '故障抢修' : '缺陷处理',
    eventId: ev.id,
    eventCode: ev.code,
    turbineId: t.id,
    turbineCode: t.code,
    farmId: t.farmId,
    farmName: t.farmName,
    model: t.model,
    part: ev.part,
    type: ev.type,
    level: ev.level,
    pos: ev.pos,
    action: rule?.action || '按缺陷规则处理',
    status,
    overdue,
    team: status === '待派单' ? null : rng.pick(TEAMS),
    owner: status === '待派单' ? null : rng.pick(PERSONS),
    reporter: rng.pick(PERSONS),
    createdAt: new Date(ev.foundAt.getTime() + rng.int(10, 300) * 60000),
    planStart,
    planEnd,
    actualStart,
    actualEnd,
    needStop,
    workPermit: status === '待派单' ? null : workPermit(n),
    // 停电窗口：坝上白天为高发风时段，检修通常抢低风窗口或配合电网停电计划
    powerOffWindow: needStop
      ? `${fmtMD(planStart)} ${rng.pick(['06:00–11:00', '09:00–16:00', '13:00–18:00', '22:00–04:00'])}`
      : '不停机（可在线处理）',
    spares: rng.pick(SPARES[ev.part] || ['通用耗材']),
    cost: Math.round(rng.float(1200, 46000) * 0.1) * 10,
    remindCount: 0,
    lastRemindAt: null,
    images: ev.images.slice(0, 3),
  };
  order.steps = stepsFor(order);

  // 逾期未闭环的工单产生催办记录
  if (order.overdue) {
    order.remindCount = rng.int(1, 3);
    order.lastRemindAt = new Date(TODAY.getTime() - rng.int(1, 5) * 86400000 + 9 * 3600000);
  }
  orders.push(order);
}

// ② 计划性检修（不源于缺陷）：季度定检、螺栓力矩年检、齿轮箱换油
const PLAN_TYPES = [
  { category: '定期维护', name: '半年期定检（含螺栓力矩复核）', part: '塔筒', cycle: '每半年' },
  { category: '定期维护', name: '齿轮箱换油与滤芯更换', part: '机舱', cycle: '每年' },
  { category: '技改', name: '叶片前缘保护膜加装技改', part: '叶片', cycle: '一次性' },
  { category: '定期维护', name: '变桨系统润滑与标定', part: '机舱', cycle: '每季度' },
  { category: '定期维护', name: '基础环防腐维护', part: '基础', cycle: '每年' },
];
for (let i = 0; i < 42; i++) {
  const t = events.length ? turbineById[rng.pick(events).turbineId] : null;
  const p = PLAN_TYPES[i % PLAN_TYPES.length];
  const n = ++seq;
  const planStart = daysAgo(rng.int(-12, 26));
  const planEnd = new Date(planStart.getTime() + rng.int(1, 4) * 86400000);
  const w = [12, 16, 18, 12, 42];
  const planEndPassed = planEnd < TODAY;
  let status;
  if (planEndPassed) {
    const r = rng.next();
    status = r < 0.94 ? '已闭环' : r < 0.975 ? '待验收' : '执行中';
  } else {
    status = rng.weighted(w.map((x, idx) => ({ w: x, v: ['待派单', '已派单', '执行中', '待验收', '已闭环'][idx] }))).v;
    if (status === '已闭环') status = '执行中';
  }
  const closed = status === '已闭环';
  const order = {
    id: `WD-${String(n).padStart(4, '0')}`,
    code: orderCode(n),
    category: p.category,
    eventId: null,
    eventCode: null,
    turbineId: t.id,
    turbineCode: t.code,
    farmId: t.farmId,
    farmName: t.farmName,
    model: t.model,
    part: p.part,
    type: p.name,
    level: '一般',
    pos: '机组整体',
    action: p.name,
    status,
    overdue: !closed && planEnd < TODAY,
    team: status === '待派单' ? null : rng.pick(TEAMS),
    owner: status === '待派单' ? null : rng.pick(PERSONS),
    reporter: '系统自动生成',
    createdAt: daysAgo(rng.int(1, 30)),
    planStart,
    planEnd,
    actualStart: ['执行中', '待验收', '已闭环'].includes(status) ? planStart : null,
    actualEnd: closed ? planEnd : null,
    needStop: true,
    workPermit: status === '待派单' ? null : workPermit(n),
    powerOffWindow: `${fmtMD(planStart)} 09:00–16:00`,
    spares: rng.pick(SPARES[p.part] || ['通用耗材']),
    cost: Math.round(rng.float(3000, 86000) * 0.1) * 10,
    remindCount: 0,
    lastRemindAt: null,
    images: [],
  };
  order.steps = stepsFor(order);
  if (order.overdue) {
    order.remindCount = rng.int(1, 3);
    order.lastRemindAt = new Date(TODAY.getTime() - rng.int(1, 4) * 86400000 + 10 * 3600000);
  }
  orders.push(order);
}

export const orderById = Object.fromEntries(orders.map((o) => [o.id, o]));

// 回填：缺陷事件关联工单
for (const o of orders) {
  if (!o.eventId) continue;
  const ev = events.find((e) => e.id === o.eventId);
  if (ev) {
    ev.orderId = o.id;
    ev.orderCode = o.code;
    ev.orderStatus = o.status;
  }
}

/* ---------------- 维修档案回填（step7 的执行证据） ----------------
   历史工单是按流转状态生成的，但「执行人员执行维修」这一步必须留下可核查的过程记录：
   开工许可、作业内容、耗材工时、完工自检、验收结论。
   这里按工单状态把维修档案补齐，保证任意一张工单点开都有完整记录。 */
const REPAIR_ACTIONS = {
  叶片: [
    '裂纹区打磨至无分层，铺设玻纤布 3 层真空导入固化，表面涂层修复',
    '前缘保护膜整体更换，边缘搭接宽度 60 mm',
    '叶尖接闪器更换并做导通连续性测试',
    '涂层整体修补，巴氏硬度复测达到技术条件要求',
  ],
  塔筒: [
    '法兰螺栓力矩复核至标准值，螺纹部位涂覆防腐膏',
    '焊缝打磨除锈至 St3 级，补涂环氧底漆 + 聚氨酯面漆',
    '塔筒门密封条更换，门锁机构润滑并做防水处理',
  ],
  机舱: [
    '齿轮箱滤芯更换并补加油至标定油位',
    '发电机轴承加注润滑脂并做振动测点记录',
    '机舱罩密封条更换，罩体紧固件防松标记检查',
  ],
  基础: [
    '锚栓防腐膏涂覆，基础环周边灌浆料修补',
    '基础环与塔筒连接面密封处理',
  ],
};
const LOCAL_TZ_DAY = 86400000;
const clampPast = (d) => (d && d > TODAY ? new Date(TODAY) : d);
for (const o of orders) {
  if (o.repair) continue;

  // 归一化：工期还没开始的工单不可能已经开工/待验收；实际开工与完工也不能晚于当前时刻。
  if (o.actualStart && o.actualStart > TODAY) {
    o.status = o.owner ? '已派单' : '待派单';
    o.actualStart = null;
    o.actualEnd = null;
  }
  o.actualStart = clampPast(o.actualStart);
  o.actualEnd = clampPast(o.actualEnd);
  // 建单时刻也必须落在过去：历史回填按「缺陷发现时刻 + 10~300 分钟」推建单时间，
  // 缺陷若发生在今天傍晚就会推到未来，导致新工单永远排不到列表首行。
  o.createdAt = clampPast(o.createdAt);
  o.overdue = o.status !== '已闭环' && o.planEnd < TODAY;

  // 逾期未闭环的工单产生催办记录
  if (o.overdue && !o.remindCount) {
    o.remindCount = rng.int(1, 3);
    o.lastRemindAt = new Date(TODAY.getTime() - rng.int(1, 5) * LOCAL_TZ_DAY + 9 * 3600000);
  }

  const started = ['执行中', '待验收', '已闭环'].includes(o.status);
  const finished = ['待验收', '已闭环'].includes(o.status);
  const accepted = o.status === '已闭环';
  const base = o.actualStart || o.planStart;
  const records = [];
  const at = (ms) => new Date(Math.min(ms, TODAY.getTime()));
  if (started) {
    records.push({
      at: at(base.getTime()),
      by: o.owner,
      stage: '开工（工作票许可）',
      content: `工作票${o.workPermit ? ` ${o.workPermit} ` : ' '}许可完成，停机、挂牌、验电确认无电压，安全措施执行到位，开始高空作业。`,
      spares: '—',
      hours: 0.5,
    });
    const acts = REPAIR_ACTIONS[o.part] || ['按缺陷处理卡实施修复'];
    const steps = o.level === '危急' ? 2 : 1;
    for (let i = 0; i < steps; i++) {
      records.push({
        at: at(base.getTime() + (i + 1) * 0.5 * LOCAL_TZ_DAY),
        by: o.owner,
        stage: '过程记录',
        content: `${acts[i % acts.length]}。作业过程影像已上传，班组自检合格。`,
        spares: o.spares,
        hours: round(rng.float(2, 6), 1),
      });
    }
  }
  if (finished) {
    records.push({
      at: at((o.actualEnd || o.planEnd).getTime()),
      by: o.owner,
      stage: '完工',
      content: '缺陷修复完成，修复区打磨平整、涂层固化达标，工器具清点无误，具备验收条件。',
      spares: '—',
      hours: round(rng.float(0.5, 2), 1),
    });
  }
  const acceptAt = accepted
    ? new Date(Math.min((o.actualEnd || o.planEnd).getTime() + rng.int(1, 3) * LOCAL_TZ_DAY, TODAY.getTime()))
    : null;
  o.closedAt = accepted ? acceptAt : null;
  o.repair = {
    records,
    startedAt: started ? new Date(base) : null,
    startedBy: started ? o.owner : null,
    finishedAt: finished ? new Date(o.actualEnd || o.planEnd) : null,
    finishedBy: finished ? o.owner : null,
    acceptResult: accepted ? '合格' : null,
    acceptedBy: accepted ? rng.pick(PERSONS) : null,
    acceptedAt: acceptAt,
    acceptRemark: accepted
      ? '修复区外观平整、敲击无空鼓，涂层颜色与母材一致，巴氏硬度达到 NB/T 10561-2021 验收要求；工作票已终结，机组恢复运行。'
      : '',
  };
  // 同步缺陷侧状态（历史工单回填后，缺陷的开闭状态要与工单一致）
  syncEvent(o);
}

/* ---------------- 统计 ---------------- */
// 演示环境支持在线派单/执行/闭环，统计量必须随内存数据实时变化，
// 因此以 Proxy 暴露：读取任意字段时按当前 orders 重新汇总，调用方写法保持不变。
function computeOrderStats() {
  const byStatus = { 待派单: 0, 已派单: 0, 执行中: 0, 待验收: 0, 已闭环: 0 };
  let cost = 0;
  let overdue = 0;
  for (const o of orders) {
    byStatus[o.status] = (byStatus[o.status] || 0) + 1;
    cost += o.cost;
    if (o.overdue) overdue++;
  }
  const closed = orders.filter((o) => o.status === '已闭环');
  const avgDays = closed.length
    ? round(closed.reduce((s, o) => s + ((o.actualEnd || o.planEnd) - o.createdAt) / 86400000, 0) / closed.length, 1)
    : 0;
  return {
    total: orders.length,
    byStatus,
    overdue,
    cost,
    avgCloseDays: avgDays,
    closeRate: orders.length ? round((byStatus.已闭环 / orders.length) * 100, 1) : 0,
    stopRequired: orders.filter((o) => o.needStop).length,
  };
}

export const orderStats = new Proxy({}, {
  get: (_, k) => computeOrderStats()[k],
  has: (_, k) => k in computeOrderStats(),
  ownKeys: () => Reflect.ownKeys(computeOrderStats()),
  getOwnPropertyDescriptor: (_, k) => (
    k in computeOrderStats()
      ? { configurable: true, enumerable: true, value: computeOrderStats()[k] }
      : undefined
  ),
});

/** 工单状态计数（供看板直接调用） */
export const orderStatsSnapshot = computeOrderStats;

/**
 * 实时数组视图。
 * 演示环境支持在线派单/维修/验收，工单集合随时会变（inspection.js 还会在装载时
 * 回收「任务尚未判定」的工单）。若把这些聚合结果在模块装载时一次性算成常量，
 * 看板就会和 orderStats / 工单列表对不上。这里包一层 Proxy，读取时才重算。
 */
function liveArray(build) {
  return new Proxy([], {
    get(_, k) {
      const arr = build();
      const v = arr[k];
      return typeof v === 'function' ? v.bind(arr) : v;
    },
    has: (_, k) => k in build(),
    ownKeys: () => Reflect.ownKeys(build()),
    getOwnPropertyDescriptor: (_, k) => {
      const arr = build();
      return k in arr
        ? { configurable: true, enumerable: true, value: arr[k] }
        : undefined;
    },
  });
}

/** 近 30 天每日新增/闭环工单 */
export const orderTrend = liveArray(() => {
  const out = [];
  for (let d = 29; d >= 0; d--) {
    const day = daysAgo(d);
    const key = day.toDateString();
    const created = orders.filter((o) => new Date(o.createdAt).toDateString() === key).length;
    const closed = orders.filter((o) => o.actualEnd && new Date(o.actualEnd).toDateString() === key).length;
    out.push({ date: fmtMD(day), full: fmtYMD(day), created, closed });
  }
  return out;
});

/** 工单类型构成 */
export const orderCategoryRank = liveArray(() => {
  const m = {};
  for (const o of orders) m[o.category] = (m[o.category] || 0) + 1;
  return Object.entries(m)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
});

/** 超期工单（催办列表） */
export const overdueOrders = liveArray(() => orders
  .filter((o) => o.overdue)
  .sort((a, b) => a.planEnd - b.planEnd));

/* =========================================================================
 * 检修作业闭环写操作
 *   缺陷转工单（指派） → 执行人员执行维修 → 提交验收 → 关闭工单
 * ======================================================================= */

/** 标准作业步骤模板（与真实工作票流程一致） */
const STEP_TEMPLATE = [
  { name: '缺陷确认与现场勘察', role: '技术员', key: 'survey' },
  { name: '安全交底与风险辨识', role: '工作负责人', key: 'brief' },
  { name: '工作票签发与许可', role: '值班长', key: 'permit' },
  { name: '停机挂牌与安全措施', role: '运行值班', key: 'lockout' },
  { name: '高空作业 / 缺陷修复', role: '检修班组', key: 'repair' },
  { name: '质量验收与无损检测', role: '技术员', key: 'accept' },
  { name: '恢复运行与工作票终结', role: '值班长', key: 'restore' },
];

const STEP_DONE_BY_STATUS = {
  待派单: 0, 已派单: 1, 执行中: 4, 待验收: 5, 已闭环: 7,
};

/**
 * 已完成环节的时间排布：以「最后一个已发生时刻」（cap）为终点向前逐个回推。
 * 不能按「计划开工 → 计划完工」线性插值——计划完工常常在几十天后，会把「已完成」的环节排到未来。
 * 保证：严格递增、不早于 start、不晚于 cap。
 */
function layoutStepTimes(doneCount, startMs, capMs) {
  if (!doneCount) return [];
  // cap 绝不能超过当前时刻：现场演示时工单是「刚刚创建」，start 就是此刻，
  // 若把 cap 抬到 start 之后就会排出未来的时间。
  const cap = Math.min(capMs, Date.now() - 5000);
  const start = Math.min(startMs, cap - 60000);
  const span = Math.max(60000, cap - start);
  // 按可用窗口均分：窗口大（历史工单）时按天/小时排，窗口小（演示中一分钟走完全流程）
  // 时按秒排——不能用固定 1 分钟间隔，否则 7 道工序会全部塌陷到 cap 同一秒。
  const spacing = Math.min(Math.max(span / (doneCount + 1), 5000), 24 * 3600000);
  return Array.from({ length: doneCount }, (_, i) => new Date(cap - (doneCount - 1 - i) * spacing));
}

/** 最后一个「已经发生」的时刻，作为环节排布的终点（永远不晚于当前时刻） */
function happenedCap(order, extra = []) {
  const cands = [order.actualEnd, order.closedAt, order.repair?.acceptedAt, order.repair?.finishedAt, ...extra]
    .filter(Boolean).map((d) => d.getTime());
  return Math.min(Date.now() - 120000, cands.length ? Math.max(...cands) : Date.now());
}

/**
 * 构建/刷新工单的作业步骤。
 * 新建工单与在线流转都走这里，避免步骤与状态脱节。
 */
export function buildSteps(order) {
  const doneCount = STEP_DONE_BY_STATUS[order.status] ?? 0;
  const t0 = (order.actualStart || order.planStart || order.createdAt).getTime();
  const times = layoutStepTimes(doneCount, t0, happenedCap(order));
  order.steps = STEP_TEMPLATE.map((b, i) => ({
    ...b,
    done: i < doneCount,
    at: i < doneCount ? times[i] : null,
  }));
  return order.steps;
}

/* 这里原本另有一个 createSeq 计数器，只被一个从未被读取的局部变量递增，
   属于死代码且会遮蔽模块级 seq，已移除：工单编号统一由上面的 seq 单调递增产出，
   避免两套计数器不同步导致工单编号撞号。 */

/* 缺陷转单的费用估算基准（元）与等级系数：给一个能自圆其说的量级，
   避免新建工单在「预计费用」一栏显示 ¥0。 */
const COST_BASE = { 叶片: 18000, 塔筒: 9000, 机舱: 6500, 基础: 4200 };
const COST_MULT = { 危急: 2.6, 严重: 1.6, 一般: 1 };

/** 缺陷 → 维修工单（step6：根据人工审核的缺陷进行维修工单指派） */
export function createOrderFromDefect(ev, {
  team, owner, planEnd, planStart, category, remark, operator = 'admin',
} = {}) {
  const t = turbineById[ev.turbineId];
  const rule = ruleByType[ev.type];
  /* 工单序号必须取自与「加载期批量生成」同一个单调计数器 seq。
     早期实现用 orders.length + 1 推编号 —— 但 orders.length 并不等于 seq 的当前值
     （模块加载期 events 会被后续加载的模块继续追加，工单总量因此随加载顺序变化），
     于是新工单会与已有工单撞号：实测在特定加载顺序下出现 38 组重复 WD 编号，
     同一 id 既有「缺陷处理」又有「技改」工单，工单列表的 ?order= 深链会跳到另一张单上。
     顺带删掉原先的 `const seq = ++createSeq` —— 它是个从未被读取的死变量，
     而且会遮蔽模块级 seq，使这里无法直接使用 ++seq。 */
  const n = ++seq;
  const now = new Date();
  const start = planStart ? new Date(planStart) : now;
  // 响应时限：危急 1 天、严重 3 天、一般 15 天（与演示数据口径一致）
  const autoDays = ev.level === '危急' ? 3 : ev.level === '严重' ? 10 : 30;
  const end = planEnd ? new Date(planEnd) : new Date(start.getTime() + autoDays * 86400000);
  const needStop = ev.part !== '基础';

  const order = {
    id: `WD-${String(n).padStart(4, '0')}`,
    code: orderCode(n),
    // 费用估算：按「部件基准单价 × 等级系数」给一个可解释的量级
    // （叶片高空修复要叶修平台/吊装，单价最高；基础作业可在线处理，最便宜）
    cost: Math.round((COST_BASE[ev.part] || 6000) * (COST_MULT[ev.level] || 1) / 100) * 100,
    category: category || (ev.level === '危急' ? '故障抢修' : '缺陷处理'),
    eventId: ev.id,
    eventCode: ev.code,
    taskId: ev.taskId || null,
    taskCode: ev.taskCode || null,
    turbineId: t.id,
    turbineCode: t.code,
    farmId: t.farmId,
    farmName: t.farmName,
    model: t.model,
    part: ev.part,
    type: ev.type,
    level: ev.level,
    pos: ev.pos,
    action: ev.action || rule?.action || '按缺陷规则处理',
    judgeRemark: ev.judge?.remark || '',
    status: '已派单',
    overdue: false,
    team: team || TEAMS[0],
    owner: owner || '待指派',
    reporter: operator,
    createdAt: now,
    planStart: start,
    planEnd: end,
    actualStart: null,
    actualEnd: null,
    needStop,
    workPermit: needStop ? `WPK-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}-${String(n).padStart(4, '0')}` : null,
    powerOffWindow: needStop ? '待运行值班确认停电窗口' : '不停机（可在线处理）',
    spares: SPARES[ev.part] ? SPARES[ev.part][0] : '按标准措施领用',
    remindCount: 0,
    lastRemindAt: null,
    images: (ev.images || []).slice(0, 3),
    remark: remark || '',
    repair: { records: [], startedAt: null, startedBy: null, finishedAt: null, finishedBy: null, acceptResult: null, acceptedBy: null, acceptedAt: null, acceptRemark: '' },
  };
  buildSteps(order);

  orders.unshift(order);
  orderById[order.id] = order;

  // 回写缺陷事件
  ev.orderId = order.id;
  ev.orderCode = order.code;
  ev.orderStatus = order.status;
  ev.status = '已派单';
  ev.assignee = order.team;
  return order;
}

/** 工单指派（待派单 → 已派单） */
export function assignOrder(order, { team, owner, planStart, planEnd, operator = 'admin' } = {}) {
  order.team = team || order.team || TEAMS[0];
  order.owner = owner || order.owner || '待指派';
  if (planStart) order.planStart = new Date(planStart);
  if (planEnd) order.planEnd = new Date(planEnd);
  order.status = '已派单';
  order.assignedAt = new Date();
  order.assignedBy = operator;
  if (order.needStop && !order.workPermit) {
    order.workPermit = `WPK-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}-${order.id.slice(-4)}`;
  }
  buildSteps(order);
  syncEvent(order);
  return order;
}

/** step7：执行人员开始维修 */
export function startRepair(order, { by = 'admin', content, spares, hours } = {}) {
  const now = new Date();
  order.status = '执行中';
  order.actualStart = now;
  order.repair.startedAt = now;
  order.repair.startedBy = by;
  order.repair.records.push({
    at: now,
    by,
    stage: '开始作业',
    content: content || '工作票许可完成，安全措施执行到位（停机、挂牌、验电），开始高空作业。',
    spares: spares || '—',
    hours: hours || 0,
  });
  buildSteps(order);
  syncEvent(order);
  return order;
}

/** 维修过程记录（影像、耗材、工时） */
export function addRepairRecord(order, { by = 'admin', stage = '过程记录', content, spares = '—', hours = 1 } = {}) {
  order.repair.records.push({ at: new Date(), by, stage, content, spares, hours });
  return order;
}

/** 维修完成 → 提交验收 */
export function finishRepair(order, { by = 'admin', content, spares, hours } = {}) {
  const now = new Date();
  order.repair.finishedAt = now;
  order.repair.finishedBy = by;
  order.repair.records.push({
    at: now,
    by,
    stage: '作业完成',
    content: content || '缺陷修复完成，修复区打磨平整、涂层固化达到巴氏硬度要求，工器具清点无误，具备验收条件。',
    spares: spares || '—',
    hours: hours || 0,
  });
  order.status = '待验收';
  order.actualEnd = now;
  buildSteps(order);
  syncEvent(order);
  return order;
}

/** step8：关闭维修工单（验收结论） */
export function closeOrder(order, { result = '合格', remark = '', by = 'admin' } = {}) {
  const now = new Date();
  order.repair.acceptResult = result;
  order.repair.acceptedBy = by;
  order.repair.acceptedAt = now;
  order.repair.acceptRemark = remark;
  order.status = '已闭环';
  order.overdue = false;
  order.actualEnd = order.actualEnd || now;
  order.closedAt = now;
  buildSteps(order);
  syncEvent(order);
  return order;
}

/** 验收不合格 → 退回执行中 */
export function rejectAccept(order, { remark = '', by = 'admin' } = {}) {
  order.repair.acceptResult = '不合格';
  order.repair.acceptRemark = remark;
  order.repair.acceptedBy = by;
  order.repair.acceptedAt = new Date();
  order.repair.records.push({
    at: new Date(), by, stage: '验收退回', content: `验收不合格：${remark || '未达到标准要求'}，退回班组返修。`, spares: '—', hours: 0,
  });
  order.status = '执行中';
  buildSteps(order);
  syncEvent(order);
  return order;
}

/** 同步缺陷事件状态，保证缺陷库与工单流转一致 */
function syncEvent(order) {
  if (!order.eventId) return;
  const ev = events.find((e) => e.id === order.eventId);
  if (!ev) return;
  ev.orderStatus = order.status;
  ev.assignee = order.team;
  if (order.status === '已闭环') {
    ev.status = '已闭环';
    ev.closedAt = order.closedAt || new Date();
    ev.overdue = false;
  } else if (order.status === '待验收') {
    ev.status = '待验收';
  } else if (order.status === '执行中') {
    ev.status = '执行中';
  } else if (order.status === '已派单') {
    ev.status = '已派单';
  } else {
    ev.status = '待派单';
  }
}

/** 某工单对应的缺陷事件 */
export function defectOfOrder(order) {
  return order.eventId ? events.find((e) => e.id === order.eventId) || null : null;
}

/** 现场作业记录模板（催办/记录留痕用） */
export const REPAIR_RECORD_TEMPLATES = {
  叶片: '按 NB/T 10561-2021 要求，打磨至坚实基材并做坡口处理，铺设玻纤布补强，固化后打磨平整并恢复前缘保护涂层。',
  塔筒: '除锈至 Sa2.5 级，检查环焊缝与法兰力矩，按配套涂层体系分底漆/中间漆/面漆三道涂装，测厚合格。',
  机舱: '定位渗漏/异常点，更换密封件与滤芯，清理机舱并试运验证油位、油温与振动回归正常区间。',
  基础: '清理基础环锈蚀面，做防水封堵与环氧灌浆，防腐涂层恢复，复核锚栓力矩。',
};

export { fmtMDHM };
