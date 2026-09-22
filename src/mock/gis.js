// 场站空间：电子围栏 / 禁飞区 / 定点坐标
//
// 数据口径：风场中心经纬度、海拔、机位排布来自 farm.js 的仿真台账；
// 围栏与禁飞区为按机位包围盒 + 真实行业规则（水平安全距离、升压站净空、国道缓冲区）派生的几何图形。
// 经纬度换算按坝上纬度 ≈41.4°：1° 纬 ≈ 111.0 km，1° 经 ≈ 83.3 km。

import { createRng, round, fmtYMD, daysAgo } from './rng.js';
import { farms, farmById, turbines } from './farm.js';

const rng = createRng(91522);

const LAT_M = 111000;
const LNG_M = 83300;
const M_PER_DEG_LNG = LNG_M;
const M_PER_DEG_LAT = LAT_M;

/** 机位海拔：场址基准高程 + 微地形起伏（±12 m） */
const altOf = (t) => round(farmById[t.farmId].altitude + rng.gauss(0, 5.5), 0);
const altMap = Object.fromEntries(turbines.map((t) => [t.id, altOf(t)]));

/* ================= 电子围栏 ================= */

/** 围栏规则模板：与《民用无人驾驶航空器运行管理规定》+ 电网巡检作业惯例一致的约束项 */
function fenceRules(f) {
  return [
    { name: '水平安全距离', value: '≥ 80 m', desc: '叶轮旋转包络外缘水平投影安全距离' },
    { name: '垂直安全高度', value: '≤ 150 m', desc: '轮毂高度 110 m + 40 m 安全余量' },
    { name: '最大作业风速', value: '12 m/s', desc: '超过机型抗风等级自动返航' },
    { name: '限飞时段', value: '06:00 - 19:00', desc: '民用航空管制时段外禁止起降' },
    { name: '电子围栏告警', value: '越界 30 m 触发', desc: '触发后自动悬停并上报云端' },
  ];
}

export const fences = farms.map((f) => {
  const lngs = f.turbines.map((t) => t.lng);
  const lats = f.turbines.map((t) => t.lat);
  const cx = (Math.max(...lngs) + Math.min(...lngs)) / 2;
  const cy = (Math.max(...lats) + Math.min(...lats)) / 2;
  const rxM = ((Math.max(...lngs) - Math.min(...lngs)) / 2) * M_PER_DEG_LNG + 250;
  const ryM = ((Math.max(...lats) - Math.min(...lats)) / 2) * M_PER_DEG_LAT + 250;
  const N = 24;
  const points = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const j = 1 + Math.sin(i * 2.3) * 0.035; // 轻微不规则，接近实际测绘折线
    points.push({
      lng: round(cx + (Math.cos(a) * rxM * j) / M_PER_DEG_LNG, 6),
      lat: round(cy + (Math.sin(a) * ryM * j) / M_PER_DEG_LAT, 6),
    });
  }
  const areaKm2 = round((Math.PI * rxM * ryM * 1.08) / 1e6, 2);
  const perimeter = round(
    points.reduce((s, p, i) => {
      const q = points[(i + 1) % N];
      const dx = (q.lng - p.lng) * M_PER_DEG_LNG;
      const dy = (q.lat - p.lat) * M_PER_DEG_LAT;
      return s + Math.hypot(dx, dy);
    }, 0) / 1000,
    2,
  );
  return {
    id: `FENCE-${f.id}`,
    farmId: f.id,
    name: `${f.name} 作业围栏`,
    short: f.short,
    county: f.county,
    center: { lng: round(cx, 6), lat: round(cy, 6) },
    rxM: Math.round(rxM),
    ryM: Math.round(ryM),
    areaKm2,
    perimeter,
    maxAlt: 150,
    turbineCount: f.count,
    status: '生效中',
    version: `V1.${(f.id.charCodeAt(0) % 5) + 1}`,
    updatedAt: fmtYMD(daysAgo(20 + (f.id.charCodeAt(1) % 40))),
    operator: '运行管理部 · 空域管理员',
    points,
    rules: fenceRules(f),
  };
});

export const fenceByFarm = Object.fromEntries(fences.map((x) => [x.farmId, x]));

/* ================= 禁飞区 ================= */

/** 禁飞区类型：升压站净空 / 村庄人口密集区 / 国道与公路缓冲 / 鸟类迁徙通道（季节性） */
const NOFLY_TEMPLATES = [
  { type: '升压站净空区', r: 300, alt: 200, level: '禁止飞入', season: '全年' },
  { type: '村庄人口密集区', r: 600, alt: 120, level: '禁止飞入', season: '全年' },
  { type: '国道缓冲带', r: 250, alt: 100, level: '限高飞越', season: '全年' },
  { type: '候鸟迁徙通道', r: 800, alt: 150, level: '季节性禁飞', season: '3 月 - 5 月 / 9 月 - 11 月' },
  { type: '微波中继保护带', r: 400, alt: 180, level: '限高飞越', season: '全年' },
];

export const noFlyZones = farms.flatMap((f, fi) => {
  const r = createRng(7700 + fi * 13);
  const n = 3;
  const picks = [0, 1, 2].map((i) => NOFLY_TEMPLATES[(fi + i * 2) % NOFLY_TEMPLATES.length]);
  return picks.map((tpl, i) => {
    const ang = (i / n) * Math.PI * 2 + r.float(-0.3, 0.3);
    const dist = r.float(520, 900);
    return {
      id: `NFZ-${f.id}-${i + 1}`,
      farmId: f.id,
      farmName: f.name,
      name: `${f.short} ${tpl.type}`,
      ...tpl,
      lng: round(f.lng + (Math.cos(ang) * dist) / M_PER_DEG_LNG, 6),
      lat: round(f.lat + (Math.sin(ang) * dist) / M_PER_DEG_LAT, 6),
      radiusM: tpl.r,
      status: tpl.level === '季节性禁飞' ? '当前生效' : '长期生效',
      source: '空域主管部门备案',
    };
  });
});

/* ================= 定点坐标 ================= */

/** 坐标类型：机位 / 自动机场 / 升压站 / 测风塔 / 场界角点 / 道路交汇 */
export const geoPoints = [];

// 1) 机位
for (const t of turbines) {
  geoPoints.push({
    id: t.id,
    code: t.code,
    name: `${t.farmName} ${t.code} 机位`,
    type: '机位',
    category: 'turbine',
    farmId: t.farmId,
    farmName: t.farmName,
    short: farmById[t.farmId].short,
    lng: t.lng,
    lat: t.lat,
    alt: altMap[t.id],
    row: t.row,
    col: t.col,
    model: t.model,
    rated: t.rated,
    feeder: t.feeder,
    status: '已校验',
    surveyAt: fmtYMD(daysAgo(90 + (t.col * 7) % 500)),
    note: `叶片中心标高 ${t.hub} m`,
  });
}

// 2) 自动机场 / 升压站 / 测风塔 / 场界角点
const EXTRA_TYPES = [
  { type: '自动机场', category: 'dock', name: (f) => `${f.short} 自动机场`, dLng: -260, dLat: 210, alt: 6 },
  { type: '升压站', category: 'substation', name: (f) => `${f.short} 220kV 升压站`, dLng: 180, dLat: 620, alt: 4 },
  { type: '测风塔', category: 'mast', name: (f) => `${f.short} 测风塔`, dLng: 420, dLat: -330, alt: 10 },
  { type: '场界角点', category: 'corner', name: (f) => `${f.short} 围栏东南角点`, dLng: 900, dLat: -760, alt: 0 },
];

for (const f of farms) {
  for (const e of EXTRA_TYPES) {
    geoPoints.push({
      id: `${f.id}-${e.category.toUpperCase()}`,
      code: e.category === 'dock' ? 'DOCK' : e.category === 'substation' ? 'SUB' : e.category === 'mast' ? 'MAST' : 'CORNER',
      name: e.name(f),
      type: e.type,
      category: e.category,
      farmId: f.id,
      farmName: f.name,
      short: f.short,
      lng: round(f.lng + e.dLng / M_PER_DEG_LNG, 6),
      lat: round(f.lat + e.dLat / M_PER_DEG_LAT, 6),
      alt: e.type === '升压站' ? f.altitude + 3 : altMap[`${f.id}-F01`] + e.alt,
      row: null,
      col: null,
      model: e.type === '自动机场' ? '大疆机场 2' : e.type === '测风塔' ? '10~100m 六层' : '—',
      rated: null,
      feeder: '—',
      status: '已校验',
      surveyAt: fmtYMD(daysAgo(60 + (f.id.charCodeAt(1) % 200))),
      note: e.type === '场界角点' ? '电子围栏折线顶点' : '',
    });
  }
}

export const gisSummary = (() => {
  const points = geoPoints.length;
  const turbinesN = turbines.length;
  return {
    farms: farms.length,
    fences: fences.length,
    fenceArea: round(fences.reduce((s, f) => s + f.areaKm2, 0), 1),
    noFlyZones: noFlyZones.length,
    points,
    turbinePoints: turbinesN,
    extraPoints: points - turbinesN,
    checked: geoPoints.filter((p) => p.status === '已校验').length,
    lastSurvey: fmtYMD(daysAgo(12)),
  };
})();

export { M_PER_DEG_LAT, M_PER_DEG_LNG };
