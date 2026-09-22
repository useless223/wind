// BI 聚合层：驾驶舱 / 分析页所需的全部指标（字段契约与后端 /bi/... 接口一一对应）
//
// 数据来源全部由 farm / scada / defect / order / patrol / iot 六个实体模块派生，
// 替换真实后端时，只需把本文件的导出改为接口请求，页面无需改动。

import { round, clamp, fmtMD, fmtMDHM, fmtYMD, daysAgo, TODAY } from './rng.js';
import { farms, farmById, turbines as allTurbines, clusterSummary, statusMeta } from './farm.js';
import { turbineSnapshot } from './scada.js';
import { events, defectStats, images as allImages, defectCountByTurbine, worstLevelOfTurbine } from './defect.js';
import { orders, orderStats, orderTrend as orderTrendRaw } from './order.js';
import { sorties, patrolSummary, farmCoverRank as farmCoverRaw, DRONES } from './patrol.js';
import { deviceStats, heartbeat as heartbeatRaw } from './iot.js';

export { statusMeta, clusterSummary, defectStats, orderStats, patrolSummary, deviceStats };

/* ================= 分析页 ================= */

/** 集群汇总卡（分析页顶部/驾驶舱） */
export const monthSummary = {
  patrolHours: patrolSummary.hours,
  patrolTurbines: patrolSummary.coveredTurbines,
  sorties: patrolSummary.sorties,
  holdHours: round(allTurbines.reduce((s, t) => s + t.designHours, 0) / allTurbines.length, 0),
};

/** 数据流转漏斗：巡检影像 → AI 检出缺陷 → 人工确认事件 */
export const overviewFunnel = [
  { key: '巡检影像', value: defectStats.images },
  { key: '识别缺陷', value: defectStats.detected },
  { key: '确认事件', value: defectStats.confirmed },
];

/** 巡检覆盖排行（按风场） */
export const farmCoverRank = farmCoverRaw.map((f) => ({
  name: f.name,
  short: f.short,
  cover: f.cover,
  total: f.total,
  done: f.done,
  sorties: f.sorties,
  farmId: f.id,
}));

/** 巡检架次趋势（近 30 天，计划 vs 实际） */
export const sortieTrend = (() => {
  const out = [];
  for (let d = 29; d >= 0; d--) {
    const day = daysAgo(d);
    const key = day.toDateString();
    const actual = sorties.filter((s) => new Date(s.at).toDateString() === key).length;
    out.push({ date: fmtMD(day), full: fmtYMD(day), plan: 14, actual });
  }
  return out;
})();

/* ================= 缺陷分析 ================= */

/** 缺陷趋势（近 30 天确认事件数） */
export const defectTrend = (() => {
  const out = [];
  for (let d = 29; d >= 0; d--) {
    const day = daysAgo(d);
    const key = day.toDateString();
    const list = events.filter((e) => new Date(e.foundAt).toDateString() === key);
    out.push({
      date: fmtMD(day),
      full: fmtYMD(day),
      count: list.length,
      severe: list.filter((e) => e.level !== '一般').length,
    });
  }
  return out;
})();

/** 缺陷类型排行 */
export const defectTypeRank = (() => {
  const m = {};
  for (const e of events) m[e.type] = (m[e.type] || 0) + 1;
  return Object.entries(m)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
})();

/** 缺陷部件构成（占比 %） */
export const defectPartRank = (() => {
  const m = {};
  for (const e of events) m[e.part] = (m[e.part] || 0) + 1;
  return Object.entries(m)
    .map(([name, value]) => ({ name, value, pct: round((value / events.length) * 100, 1) }))
    .sort((a, b) => b.value - a.value);
})();

/** 缺陷等级构成 */
export const defectLevelRank = ['一般', '严重', '危急'].map((level) => ({
  level,
  value: defectStats.byLevel[level],
  pct: round((defectStats.byLevel[level] / defectStats.confirmed) * 100, 1),
}));

/** 各风场缺陷分布（风场排行） */
export const farmDefectRank = farms
  .map((f) => {
    const list = events.filter((e) => e.farmId === f.id);
    return {
      farmId: f.id,
      name: f.name,
      short: f.short,
      total: list.length,
      perTurbine: round(list.length / f.count, 2),
      severe: list.filter((e) => e.level === '严重').length,
      critical: list.filter((e) => e.level === '危急').length,
      open: list.filter((e) => e.status !== '已闭环').length,
      overdue: list.filter((e) => e.overdue).length,
    };
  })
  .sort((a, b) => b.total - a.total);

/* ================= 工单 ================= */

export const orderTrend = orderTrendRaw;

/** 重点事件滚动（严重/危急，按时间倒序） */
export const heavyEvents = events
  .filter((e) => e.level !== '一般')
  .sort((a, b) => b.foundAt - a.foundAt)
  .slice(0, 40)
  .map((e) => ({
    id: e.id,
    type: e.type,
    part: e.part,
    level: e.level,
    levelType: e.level === '危急' ? 'danger' : 'warn',
    time: fmtMDHM(e.foundAt),
    turbine: e.turbineCode,
    turbineId: e.turbineId,
    farm: e.farmName,
    farmId: e.farmId,
    status: e.status,
  }));

/** 场站巡检详情（驾驶舱左下 / 可切换风场） */
export function farmDetailOf(farmId) {
  const f = farmById[farmId];
  const cover = farmCoverRaw.find((x) => x.id === farmId);
  const evs = events.filter((e) => e.farmId === farmId);
  const ods = orders.filter((o) => o.farmId === farmId);
  return [
    { label: '在运机位', value: `${f.count} 台` },
    { label: '本月已巡', value: `${cover?.done ?? 0} 台` },
    { label: '确认缺陷', value: `${evs.length} 项` },
    { label: '在办工单', value: `${ods.filter((o) => o.status !== '已闭环').length} 单` },
    { label: '危急缺陷', value: `${evs.filter((e) => e.level === '危急').length} 项` },
    { label: '装机容量', value: `${f.capacity} MW` },
  ];
}
export const farmDetail = farmDetailOf('ZB1');

/* ================= 云巡检模式 ================= */

export const cloudSummary = {
  flights: patrolSummary.sorties,
  onlineHours: patrolSummary.hours,
  defects: defectStats.confirmed,
  flyDays: patrolSummary.flyDays,
  coverRate: patrolSummary.coverRate,
};

/** 云巡检缺陷列表（最近确认的缺陷） */
export const cloudDefectList = events
  .slice()
  .sort((a, b) => b.foundAt - a.foundAt)
  .slice(0, 60)
  .map((e, i) => ({
    id: e.id,
    idx: i + 1,
    type: e.type,
    part: e.part,
    pos: `${e.farmName.replace(/风电场$/, '')} ${e.turbineCode} ${e.pos.split(' ').slice(0, 2).join(' ')}`,
    turbineId: e.turbineId,
    turbineCode: e.turbineCode,
    time: fmtMDHM(e.foundAt),
    level: e.level,
    status: e.status,
    imageId: e.imageId,
  }));

export const heartbeat = heartbeatRaw();

/* ================= 3D 场景映射 ================= */
// 1 场景单位 ≈ 5 m（机位间距 700m ≈ 140 单位），使风机尺寸与间距比例接近真实（间距 ≈4D~7D）
const X_UNIT_MAX = 1400;
const Z_UNIT_MAX = 760;

export function sceneTurbinesOf(farmId) {
  const f = farmById[farmId] || farms[0];
  const cols = f.cols;
  const rows = f.rows;
  const xs = clamp(X_UNIT_MAX / Math.max(cols - 1, 1), 90, 150);
  const zs = rows <= 2 ? 230 : clamp(Z_UNIT_MAX / Math.max(rows - 1, 1), 130, 200);

  return f.turbines.map((t) => {
    const snap = turbineSnapshot(t);
    return {
      id: t.code,
      fullId: t.id,
      farmId: t.farmId,
      farmName: t.farmName,
      row: t.row,
      col: t.col,
      x: round((t.col - (cols - 1) / 2) * xs, 1),
      z: round((t.row - (rows - 1) / 2) * zs, 1),
      status: t.status,
      windSpeed: snap.wind.toFixed(1),
      power: snap.power.toFixed(2),
      rpm: snap.rpm.toFixed(1),
      defects: defectCountByTurbine[t.id] || 0,
      worstLevel: worstLevelOfTurbine(t.id),
      model: t.model,
      vendor: t.vendor,
      rated: t.rated,
      rotor: t.rotor,
      hub: t.hub,
      gen: t.gen,
      serial: t.serial,
      feeder: t.feeder,
      lng: t.lng,
      lat: t.lat,
      commissioned: t.commissioned,
      todayGen: snap.todayGen,
      availability: snap.availability,
      gearboxTemp: snap.gearboxTemp,
      vib: snap.vib,
    };
  });
}

/** 默认展示的风场（驾驶舱进入时的场站） */
export const DEFAULT_FARM = 'ZB1';

/** 默认 3D 场景机组（保持既有引用名 turbines，WindFarmScene 直接使用） */
export const turbines = sceneTurbinesOf(DEFAULT_FARM);

/** 风场下拉选项（驾驶舱场站切换） */
export const cockpitFarms = farms.map((f) => ({
  id: f.id,
  name: f.name,
  short: f.short,
  count: f.count,
  capacity: f.capacity,
}));

/** 场站边界（3D 地面多边形用） */
export function farmBoundary(farmId) {
  const list = sceneTurbinesOf(farmId);
  const xs = list.map((t) => t.x);
  const zs = list.map((t) => t.z);
  return {
    rx: Math.max(300, (Math.max(...xs) - Math.min(...xs)) / 2 + 200),
    rz: Math.max(260, (Math.max(...zs) - Math.min(...zs)) / 2 + 200),
    cx: (Math.max(...xs) + Math.min(...xs)) / 2,
    cz: (Math.max(...zs) + Math.min(...zs)) / 2,
  };
}

/* ================= 单机详情（驾驶舱 3D 下钻） ================= */

/** 机位完整档案：遥测 + 缺陷 + 工单 + 巡检记录 */
export function turbineProfile(turbineId) {
  const t = allTurbines.find((x) => x.id === turbineId);
  if (!t) return null;
  const snap = turbineSnapshot(t);
  const myEvents = events
    .filter((e) => e.turbineId === turbineId)
    .sort((a, b) => b.foundAt - a.foundAt);
  const mySorties = sorties
    .filter((s) => s.turbineId === turbineId)
    .sort((a, b) => b.at - a.at);
  const myOrders = orders.filter((o) => o.turbineId === turbineId);
  return {
    turbine: { ...t, ...snap },
    events: myEvents,
    orders: myOrders,
    sorties: mySorties,
    level: worstLevelOfTurbine(turbineId),
    lastPatrol: mySorties[0] || null,
    overview: [
      { label: '在办缺陷', value: myEvents.filter((e) => e.status !== '已闭环').length },
      { label: '危急/严重', value: myEvents.filter((e) => e.level !== '一般' && e.status !== '已闭环').length },
      { label: '在办工单', value: myOrders.filter((o) => o.status !== '已闭环').length },
      { label: '本月巡检', value: mySorties.length },
    ],
  };
}

/** 事件/工单总量（用于详情抽屉页脚） */
export const totals = {
  images: allImages.length,
  detections: defectStats.detected,
  events: events.length,
  orders: orders.length,
  turbines: allTurbines.length,
  farms: farms.length,
  sorties: sorties.length,
};

export { farms, farmById, allTurbines, events, orders, allImages, sorties, DRONES, TODAY };
