// SCADA 遥测（由 Weibull 风速分布 + 机组功率曲线派生的合成时序）
//
// 建模口径：
//   · 风速          —— 场址 Weibull(k, c) 采样，叠加 AR(1) 时间自相关与昼夜变化
//   · 有功功率      —— 机组功率曲线（切入 3m/s 附近起，额定风速以上恒功率，切出 25m/s 停机）
//   · 转速          —— 由最佳叶尖速比 λ≈8 换算，额定风速以上保持恒速
//   · 齿轮箱油温    —— 随负荷上升，正常区间 42~72℃
//   · 轴承振动      —— 速度有效值 mm/s，按 ISO 10816 分区（≤2.8 良好 / 2.8~4.5 注意 / >4.5 报警）

import { createRng, clamp, round } from './rng.js';
import { farmById, turbines } from './farm.js';

/** 机型气动参数（切入/额定/切出风速），初始化时挂到每台机组上 */
const SPEC = {
  'GW155-4.5': { cutIn: 2.5, ratedV: 10.5, cutOut: 25 },
  'GW165-6.25': { cutIn: 2.5, ratedV: 11.0, cutOut: 25 },
  'EN-156/4.5': { cutIn: 3.0, ratedV: 10.5, cutOut: 25 },
  'MySE6.25-180': { cutIn: 2.5, ratedV: 11.0, cutOut: 25 },
  SE15532: { cutIn: 3.0, ratedV: 10.5, cutOut: 25 },
  'WD156-4500': { cutIn: 3.0, ratedV: 10.5, cutOut: 25 },
  'UP5000-171': { cutIn: 2.5, ratedV: 10.8, cutOut: 25 },
};

for (const t of turbines) {
  t.modelSpec = { rated: t.rated, rotor: t.rotor, hub: t.hub, ...SPEC[t.model] };
}

function hashCode(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/* ---------------- 机组功率曲线 ---------------- */
/** 单机理论功率曲线，返回 kW */
export function powerCurve(m, v) {
  if (v < m.cutIn || v >= m.cutOut) return 0;
  if (v >= m.ratedV) return m.rated * 1000;
  const num = v ** 3 - m.cutIn ** 3;
  const den = m.ratedV ** 3 - m.cutIn ** 3;
  return m.rated * 1000 * clamp(num / den, 0, 1);
}

/** 转速 rpm：λ≈8 换算，额定风速以上恒速 */
function rotorRpm(m, v) {
  if (v < m.cutIn) return 0;
  const R = m.rotor / 2;
  const ratedRpm = ((8 * m.ratedV) / R) * (60 / (2 * Math.PI));
  return clamp(((8 * Math.min(v, m.ratedV)) / R) * (60 / (2 * Math.PI)), 0, ratedRpm);
}

/* ---------------- 单机实时快照 ---------------- */
/**
 * 机组实时快照。同一时间桶内反复调用结果一致（观感接近真实采集的稳定性），
 * 跨桶后数值自然变化。
 * @param {object} t 机组
 * @param {{bucketSec?:number}} opt 时间桶长度，默认 300s；实时大屏页可用更小的桶获得刷新感
 */
export function turbineSnapshot(t, { bucketSec = 300 } = {}) {
  const bucket = Math.floor(Date.now() / (bucketSec * 1000));
  const r = createRng(hashCode(t.id) ^ bucket);
  const farm = farmById[t.farmId];
  const m = t.modelSpec;

  const wind = clamp(r.weibull(farm.weibull.k, farm.weibull.c), 0, 30);
  const running = t.status === 'run';
  const kw = running ? powerCurve(m, wind) * (0.97 + r.float(0, 0.03)) : 0;
  const load = kw / (m.rated * 1000);

  // 今日累计发电量（万kWh）：按当日容量因子与已过小时数估算（坝上风电场年利用小时 2500~2800 → 日容量因子约 0.30~0.35）
  const now = new Date();
  const hoursToday = now.getHours() + now.getMinutes() / 60;
  const dayCf = clamp(0.33 * (1 + r.gauss(0, 0.13)), 0.04, 0.6);
  const todayGen = running || hoursToday > 8
    ? round((m.rated * hoursToday * dayCf) / 10, 2)
    : 0;

  return {
    id: t.id,
    running,
    wind: round(wind, 1),
    power: round(kw / 1000, 2),
    loadRate: round(load * 100, 1),
    rpm: round(running ? rotorRpm(m, wind) : 0, 1),
    pitch: round(wind > m.ratedV ? clamp((wind - m.ratedV) * 2.6, 0, 28) : r.float(-0.4, 0.6), 1),
    yaw: r.int(0, 359),
    gearboxTemp: round(42 + load * 28 + r.gauss(0, 2.2), 1),
    bearingTemp: round(38 + load * 22 + r.gauss(0, 1.8), 1),
    vib: round(clamp(0.6 + load * 2.1 + Math.abs(r.gauss(0, 0.35)), 0.2, 9), 2),
    availability: round(clamp(98.6 + r.gauss(0, 0.8), 92, 100), 2),
    todayGen,
  };
}

/* ---------------- 时序曲线 ---------------- */
const seriesCache = new Map();

/**
 * 单机遥测时序
 * @param {object} t 机组
 * @param {{hours?:number, stepMin?:number}} opt
 */
export function turbineSeries(t, { hours = 24, stepMin = 15 } = {}) {
  const key = `${t.id}|${hours}|${stepMin}`;
  if (seriesCache.has(key)) return seriesCache.get(key);

  const farm = farmById[t.farmId];
  const m = t.modelSpec;
  const n = Math.round((hours * 60) / stepMin);
  const start = Date.now() - hours * 3600 * 1000;
  const r = createRng(hashCode(t.id) ^ 0x51ed);

  const out = [];
  let v = r.weibull(farm.weibull.k, farm.weibull.c);
  for (let i = 0; i <= n; i++) {
    const at = new Date(start + i * stepMin * 60000);
    const sample = r.weibull(farm.weibull.k, farm.weibull.c);
    // AR(1) 自相关 + 昼夜调制
    const diurnal = 1 + 0.12 * Math.sin(((at.getHours() - 9) / 24) * 2 * Math.PI);
    v = clamp(0.82 * v + 0.18 * sample, 0, 32) * diurnal;
    const wind = clamp(v, 0, 30);

    const running = t.status === 'run';
    const kw = running ? powerCurve(m, wind) : 0;
    const load = kw / (m.rated * 1000);
    out.push({
      t: at,
      wind: round(wind, 1),
      power: round(kw / 1000, 2),
      rpm: round(running ? rotorRpm(m, wind) : 0, 1),
      temp: round(42 + load * 28 + r.gauss(0, 1.6), 1),
      vib: round(clamp(0.6 + load * 2.1 + Math.abs(r.gauss(0, 0.3)), 0.2, 9), 2),
    });
  }
  seriesCache.set(key, out);
  return out;
}

/** 风场总有功功率时序（各机型按装机容量加权，乘机组可用率） */
export function farmPowerSeries(farmId, { hours = 24, stepMin = 30 } = {}) {
  const key = `farm|${farmId}|${hours}|${stepMin}`;
  if (seriesCache.has(key)) return seriesCache.get(key);

  const farm = farmById[farmId];
  const n = Math.round((hours * 60) / stepMin);
  const start = Date.now() - hours * 3600 * 1000;
  const r = createRng(hashCode(farmId) ^ 0x7a11);

  // 预聚合：机型 → {台数, 容量, 气动参数}
  const byModel = {};
  for (const t of farm.turbines) {
    const g = (byModel[t.model] ||= { count: 0, capacity: 0, spec: t.modelSpec });
    g.count++;
    g.capacity += t.rated;
  }
  const groups = Object.values(byModel);

  const out = [];
  let v = r.weibull(farm.weibull.k, farm.weibull.c);
  for (let i = 0; i <= n; i++) {
    const at = new Date(start + i * stepMin * 60000);
    const sample = r.weibull(farm.weibull.k, farm.weibull.c);
    const diurnal = 1 + 0.1 * Math.sin(((at.getHours() - 9) / 24) * 2 * Math.PI);
    v = clamp(0.85 * v + 0.15 * sample, 0, 32) * diurnal;
    const wind = clamp(v, 0, 30);

    let mw = 0;
    for (const g of groups) {
      mw += (powerCurve(g.spec, wind * r.float(0.96, 1.04)) / 1000) * g.count;
    }
    const total = mw * 0.96; // 可用率
    out.push({
      t: at,
      wind: round(wind, 1),
      power: round(total, 1),
      loadRate: round((total / farm.capacity) * 100, 1),
    });
  }
  seriesCache.set(key, out);
  return out;
}

/** 场址风速频率分布（Weibull 理论值，用于风速直方图/资源评估） */
export function windHistogram(farmId) {
  const { k, c } = farmById[farmId].weibull;
  const bins = [];
  for (let v = 0; v < 25; v++) {
    const p = (k / c) * (v / c) ** (k - 1) * Math.exp(-((v / c) ** k));
    bins.push({ bin: v, pct: round(p * 100, 2), hours: Math.round(p * 8760) });
  }
  return bins;
}

/* ---------------- 集群/风场实时汇总 ---------------- */
export function clusterRealtime() {
  let power = 0;
  let windSum = 0;
  let running = 0;
  const perFarm = {};
  for (const t of turbines) {
    const s = turbineSnapshot(t);
    power += s.power;
    windSum += s.wind;
    if (t.status === 'run') running++;
    const g = (perFarm[t.farmId] ||= { power: 0, count: 0, running: 0 });
    g.power += s.power;
    g.count++;
    if (t.status === 'run') g.running++;
  }
  return {
    power: round(power, 1),
    wind: round(windSum / turbines.length, 2),
    running,
    total: turbines.length,
    availability: round((running / turbines.length) * 100, 2),
    perFarm: Object.entries(perFarm).map(([id, g]) => ({
      farmId: id,
      farmName: farmById[id].name,
      power: round(g.power, 1),
      capacity: farmById[id].capacity,
      loadRate: round((g.power / farmById[id].capacity) * 100, 1),
      running: g.running,
      count: g.count,
    })),
  };
}

export { hashCode };
