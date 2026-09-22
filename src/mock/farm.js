// 风电场 / 机型 / 机组台账
//
// 数据口径说明：本文件是「基于真实公开参数的仿真数据集」，不是某个真实风场的生产数据导出。
// 风场选址、经纬度、机型参数（额定功率/叶轮直径/轮毂高度/切入-额定-切出风速）取自公开资料，
// 机组编号、运行状态、遥测数值为按物理模型（Weibull 风速 + 机组功率曲线）生成的合成数据。

import { createRng, round } from './rng.js';

/* ---------------- 机型库（厂商公开机型手册参数） ---------------- */
export const TURBINE_MODELS = {
  'GW155-4.5': {
    vendor: '金风科技', rated: 4.5, rotor: 155, hub: 110,
    cutIn: 2.5, ratedV: 10.5, cutOut: 25, sweep: 18869, gen: '永磁直驱',
  },
  'GW165-6.25': {
    vendor: '金风科技', rated: 6.25, rotor: 165, hub: 110,
    cutIn: 2.5, ratedV: 11.0, cutOut: 25, sweep: 21382, gen: '永磁直驱',
  },
  'EN-156/4.5': {
    vendor: '远景能源', rated: 4.5, rotor: 156, hub: 100,
    cutIn: 3.0, ratedV: 10.5, cutOut: 25, sweep: 19113, gen: '双馈异步',
  },
  'MySE6.25-180': {
    vendor: '明阳智能', rated: 6.25, rotor: 180, hub: 115,
    cutIn: 2.5, ratedV: 11.0, cutOut: 25, sweep: 25447, gen: '半直驱',
  },
  'SE15532': {
    vendor: '三一重能', rated: 3.2, rotor: 155, hub: 90,
    cutIn: 3.0, ratedV: 10.5, cutOut: 25, sweep: 18869, gen: '双馈异步',
  },
  'WD156-4500': {
    vendor: '运达股份', rated: 4.5, rotor: 156, hub: 100,
    cutIn: 3.0, ratedV: 10.5, cutOut: 25, sweep: 19113, gen: '双馈异步',
  },
  'UP5000-171': {
    vendor: '联合动力', rated: 5.0, rotor: 171, hub: 110,
    cutIn: 2.5, ratedV: 10.8, cutOut: 25, sweep: 22966, gen: '永磁直驱',
  },
};

/* ---------------- 风电场（河北张家口坝上风电基地） ---------------- */
// rows × cols 为机位排布；机位间距约 700m（横向 ≈4D，纵向 ≈7D，符合主流布置原则）
// designHours 为该场址年设计利用小时；weibull 为轮毂高度年平均风速分布参数
const FARM_DEFS = [
  {
    id: 'ZB1', name: '张北坝头一场', short: '坝头一场', county: '张北县',
    lng: 114.7205, lat: 41.1528, rows: 3, cols: 11,
    models: { 'GW155-4.5': 33 }, commissioned: '2021-11', altitude: 1450,
    designHours: 2680, weibull: { k: 2.02, c: 8.1 }, feeder: 6,
  },
  {
    id: 'ZB2', name: '张北坝头二场', short: '坝头二场', county: '张北县',
    lng: 114.7642, lat: 41.1903, rows: 5, cols: 5,
    models: { 'GW165-6.25': 25 }, commissioned: '2023-06', altitude: 1480,
    designHours: 2760, weibull: { k: 2.05, c: 8.4 }, feeder: 5,
  },
  {
    id: 'SY1', name: '尚义石井场', short: '石井场', county: '尚义县',
    lng: 113.9708, lat: 41.0716, rows: 4, cols: 7,
    models: { 'EN-156/4.5': 28 }, commissioned: '2020-09', altitude: 1520,
    designHours: 2620, weibull: { k: 1.98, c: 7.9 }, feeder: 5,
  },
  {
    id: 'KB1', name: '康保卧龙山场', short: '卧龙山场', county: '康保县',
    lng: 114.6011, lat: 41.8527, rows: 5, cols: 6,
    models: { 'WD156-4500': 30 }, commissioned: '2021-05', altitude: 1390,
    designHours: 2540, weibull: { k: 1.94, c: 7.6 }, feeder: 5,
  },
  {
    id: 'GY1', name: '沽源五花草甸场', short: '五花草甸场', county: '沽源县',
    lng: 115.6843, lat: 41.6641, rows: 2, cols: 11,
    models: { 'MySE6.25-180': 22 }, commissioned: '2023-10', altitude: 1410,
    designHours: 2810, weibull: { k: 2.08, c: 8.5 }, feeder: 4,
  },
  {
    id: 'CB1', name: '察北牧场风电场', short: '察北牧场', county: '张北县（察北管理区）',
    lng: 114.9536, lat: 41.3524, rows: 2, cols: 13,
    models: { 'SE15532': 20, 'UP5000-171': 6 }, commissioned: '2018-12', altitude: 1440,
    designHours: 2480, weibull: { k: 1.92, c: 7.5 }, feeder: 4,
  },
];

const rng = createRng(20260920);

// 机位间距（经纬度换算，坝上纬度 ≈41.4°：1° 纬 ≈ 111.0km，1° 经 ≈ 83.3km）
const D_LAT = 0.0063; // ≈700 m
const D_LNG = 0.0084; // ≈700 m

/** 全量机组台账 */
export const turbines = [];
/** 风场（含派生统计） */
export const farms = [];

for (const def of FARM_DEFS) {
  // 按机型展开机位序列
  const modelQueue = [];
  for (const [model, n] of Object.entries(def.models)) {
    for (let i = 0; i < n; i++) modelQueue.push(model);
  }

  const farmTurbines = [];
  let idx = 0;
  for (let r = 0; r < def.rows; r++) {
    for (let c = 0; c < def.cols && idx < modelQueue.length; c++, idx++) {
      const model = modelQueue[idx];
      const spec = TURBINE_MODELS[model];

      // 运行状态分布：可用率 ≈ 96%（运行 88% / 检修 6% / 停机 4% / 故障 2%）
      const roll = rng.next();
      const status = roll < 0.88 ? 'run' : roll < 0.94 ? 'maintain' : roll < 0.98 ? 'stop' : 'fault';

      const code = `F${String(idx + 1).padStart(2, '0')}`;
      const t = {
        id: `${def.id}-${code}`,
        code,
        farmId: def.id,
        farmName: def.name,
        model,
        vendor: spec.vendor,
        rated: spec.rated,
        rotor: spec.rotor,
        hub: spec.hub,
        gen: spec.gen,
        lng: round(def.lng + (c - (def.cols - 1) / 2) * D_LNG, 5),
        lat: round(def.lat - (r - (def.rows - 1) / 2) * D_LAT, 5),
        row: r,
        col: c,
        feeder: `L${(idx % def.feeder) + 1}`,
        status,
        serial: `${def.id}-${model.replace(/[^0-9A-Za-z]/g, '')}-${String(idx + 1).padStart(3, '0')}`,
        commissioned: def.commissioned,
        designHours: def.designHours,
        // 该机位轮毂高度处年平均风速（用于偏差分析）
        refWind: round(def.weibull.c * 0.8862 + rng.gauss(0, 0.18), 2),
      };
      farmTurbines.push(t);
      turbines.push(t);
    }
  }

  const capacity = round(farmTurbines.reduce((s, t) => s + t.rated, 0), 2);
  farms.push({
    ...def,
    capacity,
    count: farmTurbines.length,
    models: Object.keys(def.models),
    turbines: farmTurbines,
    // 场站中心经纬度即机组布局中心
    center: { lng: def.lng, lat: def.lat },
  });
}

export const farmById = Object.fromEntries(farms.map((f) => [f.id, f]));
export const turbineById = Object.fromEntries(turbines.map((t) => [t.id, t]));

/** 集群汇总（用于驾驶舱顶部与决策分析） */
export const clusterSummary = (() => {
  const capacity = round(turbines.reduce((s, t) => s + t.rated, 0), 2);
  const designGen = round(
    turbines.reduce((s, t) => s + t.rated * t.designHours, 0) / 10000, 1,
  ); // 万 kWh
  return {
    farms: farms.length,
    turbines: turbines.length,
    capacity,
    designGen,
    avgDesignHours: Math.round(
      turbines.reduce((s, t) => s + t.designHours, 0) / turbines.length,
    ),
    // 集群年平均风速（各场 Weibull 期望的加权平均）
    avgWind: round(
      farms.reduce((s, f) => s + f.weibull.c * 0.8862 * f.count, 0) / turbines.length, 2,
    ),
  };
})();

export const statusMeta = {
  run: { label: '运行', color: '#21E6A1' },
  fault: { label: '故障', color: '#FF4D5E' },
  maintain: { label: '检修', color: '#FFB020' },
  stop: { label: '停机', color: '#5A6B7F' },
};
