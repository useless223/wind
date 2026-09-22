// 检修作业：工单（缺陷转工单 / 流转 / 工作票 / 停电窗口 / 催办）
//
// 口径：高空作业类缺陷需停机作业，必须配套工作票与停电窗口；
//       危急缺陷 24h 内响应、7 天闭环，严重 30 天，一般纳入批次集中处理。

import { createRng, round, fmtYMD, fmtMD, fmtMDHM, daysAgo, TODAY } from './rng.js';
import { turbineById } from './farm.js';
import { events, ruleByType } from './defect.js';

const rng = createRng(88013);

const TEAMS = ['检修一班', '检修二班', '巡检一班', '外委·中电检修'];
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
  return base.map((b, i) => {
    const at = i < doneCount
      ? new Date(order.planStart.getTime() + Math.round((i / 7) * (order.planEnd - order.planStart)))
      : null;
    return { ...b, done: i < doneCount, at };
  });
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
  const planEndPassed = planEnd < new Date();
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
  const overdue = !closed && planEnd < new Date();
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
  const planEndPassed = planEnd < new Date();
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
    overdue: !closed && planEnd < new Date(),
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

/* ---------------- 统计 ---------------- */
export const orderStats = (() => {
  const byStatus = { 待派单: 0, 已派单: 0, 执行中: 0, 待验收: 0, 已闭环: 0 };
  let cost = 0;
  let overdue = 0;
  for (const o of orders) {
    byStatus[o.status]++;
    cost += o.cost;
    if (o.overdue) overdue++;
  }
  const closed = orders.filter((o) => o.status === '已闭环');
  const avgDays = closed.length
    ? round(closed.reduce((s, o) => s + (o.actualEnd - o.createdAt) / 86400000, 0) / closed.length, 1)
    : 0;
  return {
    total: orders.length,
    byStatus,
    overdue,
    cost,
    avgCloseDays: avgDays,
    closeRate: round((byStatus.已闭环 / orders.length) * 100, 1),
    stopRequired: orders.filter((o) => o.needStop).length,
  };
})();

/** 近 30 天每日新增工单 */
export const orderTrend = (() => {
  const out = [];
  for (let d = 29; d >= 0; d--) {
    const day = daysAgo(d);
    const key = day.toDateString();
    const created = orders.filter((o) => new Date(o.createdAt).toDateString() === key).length;
    const closed = orders.filter((o) => o.actualEnd && new Date(o.actualEnd).toDateString() === key).length;
    out.push({ date: fmtMD(day), full: fmtYMD(day), created, closed });
  }
  return out;
})();

/** 工单类型构成 */
export const orderCategoryRank = (() => {
  const m = {};
  for (const o of orders) m[o.category] = (m[o.category] || 0) + 1;
  return Object.entries(m)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
})();

/** 超期工单（催办列表） */
export const overdueOrders = orders
  .filter((o) => o.overdue)
  .sort((a, b) => a.planEnd - b.planEnd);

export { fmtMDHM };
