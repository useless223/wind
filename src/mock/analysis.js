// 决策分析：机组健康度评分 / 巡检统计报告 / 月度统计报表
//
// 口径说明：
//   · 健康度 —— 由该机位「未闭环缺陷加权扣分 + 在线监测遥测扣分 + 机组状态扣分」得到基础分，
//               再乘可用率系数。扣分权重来自行业通行的缺陷严重度分级处理时限（危急 7 天 / 严重 30 天 / 一般批量）。
//   · 月度报表 —— 当月为该月 1 日至今的真实汇总（源自 sorties / images / events / orders）；
//               历史月份按坝上逐月平均风速 → 可飞行窗口率 → 架次 → 影像 → 检出 → 工单的物理链路推算，标注为「仿真归档」。
// 替换真实后端时，将本文件导出改为接口请求即可。

import { createRng, clamp, round, fmtYMD, TODAY } from './rng.js';
import { farms, farmById, turbines, clusterSummary, statusMeta } from './farm.js';
import { events, defectStats, eventsOfTurbine, worstLevelOfTurbine, images } from './defect.js';
import { orders, orderStats } from './order.js';
import { sorties, patrolSummary, farmCoverRank, ROUTE_TEMPLATES } from './patrol.js';
import { turbineSnapshot } from './scada.js';
import { defectPartRank, defectTypeRank, defectLevelRank, defectTrend, sortieTrend } from './data.js';

/** 决策分析页复用 BI 聚合层的时间序列与构成分析 */
export { defectPartRank, defectTypeRank, defectLevelRank, defectTrend, sortieTrend };
/** 透传底层统计口径，供报表页直接引用 */
export { clusterSummary, defectStats, orderStats, patrolSummary };

/** 架次时长（小时），patrol.js 中字段名为 minutes */
const sortieHours = (list) => round(list.reduce((s, x) => s + x.minutes, 0) / 60, 1);

const rng = createRng(52017);
const DAY = 86400000;

/* ================= 一、机组健康度 ================= */

/**
 * 健康度扣分权重。
 * 注意：AI 缺陷库里「一般缺陷」在办存量天然偏大（90 天处理时限、纳入批次集中消缺），
 * 因此不能按条数线性扣分，否则所有机组都会被打成劣化——一般缺陷采用递减权重并设扣分上限。
 */
const LEVEL_DEDUCT = { 危急: 18, 严重: 8, 一般: 0.8 };
const DEDUCT_CAP = { 危急: 3, 严重: 4, 一般: 12 };
const TOTAL_DEDUCT_CAP = 58;

export const GRADE_META = {
  优: { color: '#16a34a', min: 90, desc: '状态良好，按常规周期巡检' },
  良: { color: '#0d9488', min: 82, desc: '轻微劣化，保持监测' },
  注意: { color: '#f59e0b', min: 74, desc: '建议纳入下次巡检重点机位' },
  预警: { color: '#f97316', min: 66, desc: '需安排专项检查并评估是否降载' },
  劣化: { color: '#ff4d5e', min: 0, desc: '存在严重及以上缺陷，建议立即安排消缺' },
};

export function gradeOf(score) {
  if (score >= 90) return '优';
  if (score >= 82) return '良';
  if (score >= 74) return '注意';
  if (score >= 66) return '预警';
  return '劣化';
}

/** 单机健康度：返回总分、等级、扣分明细 */
export function healthOf(t) {
  const openEvents = eventsOfTurbine(t.id).filter((e) => e.status !== '已闭环');
  const snap = turbineSnapshot(t);
  const factors = [];
  let base = 100;

  const byLevel = { 危急: 0, 严重: 0, 一般: 0 };
  for (const e of openEvents) byLevel[e.level] = (byLevel[e.level] || 0) + 1;

  function deductOf(level, count) {
    if (!count) return 0;
    const w = LEVEL_DEDUCT[level];
    const capN = DEDUCT_CAP[level];
    // 超过上限的部分按半权计入，体现「同类多发性」的边际影响递减
    const eff = Math.min(count, capN + Math.max(0, count - capN) * 0.5);
    const capScore = level === '一般' ? 14 : capN * w + 20;
    return -round(Math.min(eff * w, capScore), 1);
  }

  const dCritical = deductOf('危急', byLevel.危急);
  const dSevere = deductOf('严重', byLevel.严重);
  const dMinor = deductOf('一般', byLevel.一般);
  if (openEvents.length) {
    factors.push({ name: '未闭环缺陷', deduct: dCritical + dSevere + dMinor, detail: `危急 ${byLevel.危急} · 严重 ${byLevel.严重} · 一般 ${byLevel.一般}` });
    if (dCritical) factors.push({ name: '危急缺陷', deduct: dCritical, detail: `${byLevel.危急} 项，7 天时限` });
    if (dSevere) factors.push({ name: '严重缺陷', deduct: dSevere, detail: `${byLevel.严重} 项，30 天时限` });
    if (dMinor) factors.push({ name: '一般缺陷', deduct: dMinor, detail: `${byLevel.一般} 项，纳入批次消缺` });
  }
  base += dCritical + dSevere + dMinor;

  let tele = 0;
  if (snap.vib > 4.5) { tele -= 10; factors.push({ name: '轴承振动', deduct: -10, detail: `${snap.vib} mm/s，超出 ISO 10816 报警区` }); }
  else if (snap.vib > 2.8) { tele -= 4; factors.push({ name: '轴承振动', deduct: -4, detail: `${snap.vib} mm/s，处于注意区` }); }
  if (snap.gearboxTemp > 72) { tele -= 6; factors.push({ name: '齿轮箱油温', deduct: -6, detail: `${snap.gearboxTemp} ℃，高于正常上限 72 ℃` }); }
  base += tele;

  const statusDeduct = { fault: -12, maintain: -5, stop: -4, run: 0 }[t.status] || 0;
  if (statusDeduct) factors.push({ name: '机组状态', deduct: statusDeduct, detail: `当前${statusMeta[t.status].label}` });
  base += statusDeduct;

  // 总扣分上限：避免遥测与缺陷同时异常时分数被压到 0 而失去区分度
  const totalDeduct = round(100 - base, 1);
  const cappedDeduct = Math.min(totalDeduct, TOTAL_DEDUCT_CAP);
  const availFactor = round(0.85 + 0.15 * (snap.availability / 100), 4);
  const score = round(clamp(100 - cappedDeduct, 0, 100) * availFactor, 1);

  return {
    id: t.id,
    code: t.code,
    farmId: t.farmId,
    farmName: t.farmName,
    short: farmById[t.farmId].short,
    model: t.model,
    vendor: t.vendor,
    rated: t.rated,
    status: t.status,
    statusLabel: statusMeta[t.status].label,
    score,
    grade: gradeOf(score),
    openDefects: openEvents.length,
    byLevel,
    worstLevel: worstLevelOfTurbine(t.id),
    vib: snap.vib,
    gearboxTemp: snap.gearboxTemp,
    availability: snap.availability,
    running: snap.running,
    power: snap.power,
    todayGen: snap.todayGen,
    factors,
    totalDeduct: cappedDeduct,
    availFactor,
  };
}

/** 全集群健康度明细（按分数升序，最差的排最前） */
export const healthList = turbines
  .map(healthOf)
  .sort((a, b) => a.score - b.score);

export const healthSummary = (() => {
  const list = healthList;
  const avg = round(list.reduce((s, x) => s + x.score, 0) / list.length, 1);
  const dist = {};
  for (const g of Object.keys(GRADE_META)) dist[g] = list.filter((x) => x.grade === g).length;
  const watch = list.filter((x) => ['预警', '劣化'].includes(x.grade));
  return {
    avg,
    dist,
    total: list.length,
    watch: watch.length,
    worst: list[0],
    best: list[list.length - 1],
    withDefect: list.filter((x) => x.openDefects > 0).length,
    availability: round(list.reduce((s, x) => s + x.availability, 0) / list.length, 2),
    // 健康度低于良（<82）的机组占比
    lowRate: round((list.filter((x) => x.score < 82).length / list.length) * 100, 1),
  };
})();

/** 风场健康度排行 */
export const farmHealthRank = farms
  .map((f) => {
    const list = healthList.filter((x) => x.farmId === f.id);
    return {
      farmId: f.id,
      name: f.name,
      short: f.short,
      count: list.length,
      avg: round(list.reduce((s, x) => s + x.score, 0) / list.length, 1),
      watch: list.filter((x) => ['预警', '劣化'].includes(x.grade)).length,
      defects: list.reduce((s, x) => s + x.openDefects, 0),
      availability: round(list.reduce((s, x) => s + x.availability, 0) / list.length, 2),
    };
  })
  .sort((a, b) => b.avg - a.avg);

/** 机型（厂商）健康度排行 */
export const vendorHealthRank = (() => {
  const m = {};
  for (const h of healthList) {
    const g = (m[h.vendor] ||= { vendor: h.vendor, count: 0, sum: 0, watch: 0, defects: 0, models: new Set() });
    g.count++;
    g.sum += h.score;
    g.models.add(h.model);
    if (['预警', '劣化'].includes(h.grade)) g.watch++;
    g.defects += h.openDefects;
  }
  return Object.values(m)
    .map((g) => ({
      vendor: g.vendor,
      count: g.count,
      models: [...g.models].join(' / '),
      avg: round(g.sum / g.count, 1),
      watch: g.watch,
      defects: g.defects,
    }))
    .sort((a, b) => b.avg - a.avg);
})();

/** 健康度分档（用于分布图） */
export const healthBands = (() => {
  const bands = [
    { name: '90~100 优', min: 90, max: 100 },
    { name: '82~90 良', min: 82, max: 90 },
    { name: '74~82 注意', min: 74, max: 82 },
    { name: '66~74 预警', min: 66, max: 74 },
    { name: '0~66 劣化', min: 0, max: 66 },
  ];
  return bands.map((b) => ({
    name: b.name,
    value: healthList.filter((x) => x.score >= b.min && x.score < b.max + (b.max === 100 ? 1 : 0)).length,
  }));
})();

/* ================= 二、月度报表 ================= */

const MONTH_NAMES = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];

/** 坝上地区逐月平均风速（m/s），用于推算可飞行窗口与发电量——公开气象资料量级 */
const MONTH_WIND = [8.8, 8.6, 9.2, 8.9, 7.6, 6.4, 5.8, 5.6, 6.5, 7.8, 8.7, 9.0];

/** 可飞行窗口率：风速越高、超过无人机 12 m/s 抗风的时长越多 */
function flyWindowRate(v) {
  return clamp(1 - Math.pow(v / 12.5, 3.1), 0.18, 0.95);
}

const curYear = TODAY.getFullYear();
const curMonth = TODAY.getMonth(); // 0-11

/** 近 12 个月（含当月） */
export const monthlyReports = (() => {
  const out = [];
  for (let k = 11; k >= 0; k--) {
    const dt = new Date(curYear, curMonth - k, 1);
    const y = dt.getFullYear();
    const m = dt.getMonth();
    const isCurrent = k === 0;
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const days = isCurrent ? TODAY.getDate() : daysInMonth;
    const prefix = `${y}-${String(m + 1).padStart(2, '0')}`;

    if (isCurrent) {
      const inMonth = (d) => {
        const x = new Date(d);
        return x.getFullYear() === y && x.getMonth() === m;
      };
      const s = sorties.filter((x) => inMonth(x.at));
      const img = images.filter((x) => inMonth(x.at));
      const ev = events.filter((x) => inMonth(x.foundAt));
      const od = orders.filter((x) => inMonth(x.createdAt));
      const closed = od.filter((x) => x.status === '已闭环');
      out.push({
        key: prefix, year: y, month: m + 1, label: MONTH_NAMES[m], isCurrent: true, source: '实时汇总',
        days, avgWind: round(MONTH_WIND[m], 1),
        sorties: s.length,
        hours: sortieHours(s),
        turbines: new Set(s.map((x) => x.turbineId)).size,
        photos: img.length,
        detected: img.filter((x) => x.hasDefect).length,
        confirmed: ev.length,
        severe: ev.filter((x) => x.level !== '一般').length,
        orders: od.length,
        closed: closed.length,
        closeRate: od.length ? round((closed.length / od.length) * 100, 1) : 0,
        coverRate: patrolSummary.coverRate,
        gen: round(clusterSummary.capacity * clusterSummary.avgDesignHours * (daysInMonth / 365) * (1 + rng.gauss(0, 0.02)) / 10000, 1),
      });
    } else {
      // 历史月份：由风速 → 窗口率 → 架次 → 影像 → 检出 → 工单逐级推算
      const v = MONTH_WIND[m];
      const windowRate = flyWindowRate(v);
      const flyDays = Math.round(daysInMonth * windowRate * 0.82);
      const perDay = 11 + rng.int(-2, 3);
      const s = flyDays * perDay;
      const hours = round(s * rng.float(0.22, 0.29), 1);
      const turbinesCovered = Math.round(clusterSummary.turbines * clamp(windowRate * rng.float(0.94, 1.0), 0.6, 0.99));
      const photos = s * rng.int(26, 34);
      // 冬季低温与结冰导致叶片/机舱类缺陷高发，夏季雷击与高温占比上升
      const winterBoost = [1.35, 1.28, 1.12, 1.0, 0.92, 0.88, 0.9, 0.92, 0.96, 1.06, 1.2, 1.32][m];
      const detectRate = 0.126 * winterBoost;
      const detected = Math.round(photos * detectRate);
      const confirmed = Math.round(detected * 0.86);
      const severe = Math.round(confirmed * (0.3 + (winterBoost - 1) * 0.35));
      const od = Math.round(confirmed * 0.38);
      const closed = Math.round(od * clamp(rng.float(0.9, 0.97), 0.9, 0.97));
      out.push({
        key: prefix, year: y, month: m + 1, label: MONTH_NAMES[m], isCurrent: false, source: '仿真归档',
        days: daysInMonth, avgWind: round(v, 1),
        sorties: s,
        hours,
        turbines: turbinesCovered,
        photos,
        detected,
        confirmed,
        severe,
        orders: od,
        closed,
        closeRate: od ? round((closed / od) * 100, 1) : 0,
        coverRate: round((turbinesCovered / clusterSummary.turbines) * 100, 1),
        gen: round(clusterSummary.capacity * clusterSummary.avgDesignHours * (daysInMonth / 365) * (1 + rng.gauss(0, 0.05)) / 10000, 1),
      });
    }
  }
  return out;
})();

/** 近 12 个月累计 */
export const reportTotals = (() => {
  const t = (k) => round(monthlyReports.reduce((s, x) => s + x[k], 0), 1);
  return {
    sorties: t('sorties'),
    hours: t('hours'),
    photos: t('photos'),
    detected: t('detected'),
    confirmed: t('confirmed'),
    severe: t('severe'),
    orders: t('orders'),
    closed: t('closed'),
    gen: t('gen'),
    closeRate: round((monthlyReports.reduce((s, x) => s + x.closed, 0) / Math.max(1, monthlyReports.reduce((s, x) => s + x.orders, 0))) * 100, 1),
    coverRate: round(monthlyReports.reduce((s, x) => s + x.coverRate, 0) / monthlyReports.length, 1),
  };
})();

/* ================= 三、巡检统计报告 ================= */

/** 工单平均闭环天数 */
export const avgCloseDays = (() => {
  const done = orders.filter((o) => o.status === '已闭环' && o.actualEnd);
  if (!done.length) return 0;
  return round(done.reduce((s, o) => s + (new Date(o.actualEnd) - new Date(o.createdAt)) / DAY, 0) / done.length, 1);
})();

/** 航线效率：各航线模板的架次 / 影像 / 时长 / 单架次影像 */
export const routeEfficiency = ROUTE_TEMPLATES.map((r) => {
  const list = sorties.filter((s) => s.routeId === r.id);
  const photos = list.reduce((a, x) => a + x.photos, 0);
  return {
    id: r.id,
    name: r.name,
    object: r.object,
    scope: r.partScope,
    altitude: r.altitude,
    model: r.model,
    minutes: `${r.minutes[0]}~${r.minutes[1]} 分钟`,
    sorties: list.length,
    photos,
    hours: sortieHours(list),
    avgMinutes: list.length ? round(list.reduce((a, x) => a + x.minutes, 0) / list.length, 1) : 0,
    photoPerSortie: list.length ? Math.round(photos / list.length) : 0,
    windAtFly: list.length ? round(list.reduce((a, x) => a + x.windAtFly, 0) / list.length, 1) : 0,
    sortieShare: round((list.length / Math.max(1, sorties.length)) * 100, 1),
  };
}).sort((a, b) => b.sorties - a.sorties);

/** 风场综合效能（覆盖 + 缺陷密度 + 工单） */
export const farmEffectRank = farms
  .map((f) => {
    const cover = farmCoverRank.find((x) => x.id === f.id);
    const evs = events.filter((e) => e.farmId === f.id);
    const ods = orders.filter((o) => o.farmId === f.id);
    return {
      farmId: f.id,
      name: f.name,
      short: f.short,
      count: f.count,
      capacity: f.capacity,
      cover: cover?.cover ?? 0,
      done: cover?.done ?? 0,
      sorties: cover?.sorties ?? 0,
      defects: evs.length,
      defectsPerTurbine: round(evs.length / f.count, 2),
      severe: evs.filter((e) => e.level !== '一般').length,
      orders: ods.length,
      open: ods.filter((o) => o.status !== '已闭环').length,
      closedRate: ods.length ? round((ods.filter((o) => o.status === '已闭环').length / ods.length) * 100, 1) : 0,
    };
  })
  .sort((a, b) => b.cover - a.cover);

export const analysisSummary = {
  cluster: clusterSummary,
  defect: defectStats,
  order: orderStats,
  patrol: patrolSummary,
  avgCloseDays,
  defectPartRank,
  defectTypeRank,
  defectLevelRank,
  todayKey: fmtYMD(TODAY),
};
