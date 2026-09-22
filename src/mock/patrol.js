// 巡检管理：航线模板 / 巡检计划 / 巡检任务 / 巡检排班 / 飞行架次
//
// 口径：坝上地区无人机作业风速上限 12 m/s，雨雪天停飞；月度有效飞行日约 22 天。
//       叶片环绕航线单机 12~18 min、28~45 张影像（可见光 2000 万像素 + 红外）。

import { createRng, round, fmtYMD, fmtMD, daysAgo, TODAY } from './rng.js';
import { farms, turbines, farmById } from './farm.js';

const rng = createRng(70021);

/* ---------------- 机队与班组 ---------------- */
export const DRONES = [
  { id: 'UAV-01', name: 'UAV-01 无人机', model: '大疆 M350 RTK', payload: 'Zenmuse H20T（可见光+红外+激光测距）', maxWind: 12, endurance: 55, status: 'online', dock: 'DOCK-01' },
  { id: 'UAV-02', name: 'UAV-02 无人机', model: '大疆 M350 RTK', payload: 'Zenmuse H20T（可见光+红外+激光测距）', maxWind: 12, endurance: 55, status: 'online', dock: 'DOCK-01' },
  { id: 'UAV-03', name: 'UAV-03 无人机', model: '大疆 M30T', payload: '广角+变焦+红外', maxWind: 15, endurance: 41, status: 'online', dock: 'DOCK-02' },
  { id: 'UAV-04', name: 'UAV-04 无人机', model: '大疆 M30T', payload: '广角+变焦+红外', maxWind: 15, endurance: 41, status: 'offline', dock: 'DOCK-02' },
];

export const DOCKS = [
  { id: 'DOCK-01', name: 'DOCK-01 自动机场', model: 'DJI Dock 2', farmId: 'ZB1', lng: 114.7205, lat: 41.1528, status: 'online', cover: 22, envT: 12.4 },
  { id: 'DOCK-02', name: 'DOCK-02 自动机场', model: 'DJI Dock 2', farmId: 'ZB2', lng: 114.7642, lat: 41.1903, status: 'online', cover: 18, envT: 11.8 },
  { id: 'DOCK-03', name: 'DOCK-03 自动机场', model: 'DJI Dock 2', farmId: 'SY1', lng: 113.9708, lat: 41.0716, status: 'maintain', cover: 15, envT: 13.1 },
];

/** 运维班组（巡检与检修共用同一套班组口径，避免同一组织在两个模块里出现两套名字） */
export const TEAMS = ['运维一班', '运维二班', '运维三班', '外委·中电检修'];
const PILOTS = ['张伟', '李强', '王磊', '刘洋', '陈晨', '赵鹏', '孙涛', '周敏'];

/* ---------------- 航线模板 ---------------- */
export const ROUTE_TEMPLATES = [
  {
    id: 'RT-BLADE', name: '叶片三面环绕', object: '叶片',
    desc: '自叶根至叶尖，绕叶片迎风面/背风面/前缘各飞一条航线，云台正对叶面',
    minutes: [12, 18], photos: [28, 45], altitude: '叶根 +8m ~ 叶尖 +14m',
    partScope: '3 支叶片 × 3 面', model: 'Blade-LEP v2.3',
  },
  {
    id: 'RT-TOWER', name: '塔筒竖扫', object: '塔筒',
    desc: '自基础环沿塔筒垂直爬升拍摄，分段环拍 4 个方位',
    minutes: [8, 11], photos: [15, 22], altitude: '基础 +3m ~ 塔顶 -2m',
    partScope: '塔筒全高分节 × 4 方位', model: 'Tower-Corrosion v1.8',
  },
  {
    id: 'RT-NACELLE', name: '机舱顶视', object: '机舱',
    desc: '机舱上方悬停俯拍，覆盖机舱罩、风速仪、航标灯',
    minutes: [4, 7], photos: [8, 14], altitude: '机舱顶 +6m',
    partScope: '机舱罩 / 传感器', model: 'Nacelle-Surface v1.2',
  },
  {
    id: 'RT-FULL', name: '场区全域普查', object: '场区',
    desc: '升压站、集电线路、场区道路正射扫描，生成场区正射影像图',
    minutes: [25, 36], photos: [60, 90], altitude: '离地 120m 正射',
    partScope: '升压站 / 集电线路 / 道路', model: 'Site-Ortho v1.0',
  },
];

export const routeById = Object.fromEntries(ROUTE_TEMPLATES.map((r) => [r.id, r]));

/* ---------------- 巡检计划 ---------------- */
// 月度周期计划：每个风场 2 条（叶片月度 + 塔筒月度），另加集群季度全域普查
export const plans = (() => {
  const list = [];
  let n = 0;
  for (const f of farms) {
    list.push({
      id: `PL-${String(++n).padStart(3, '0')}`,
      code: `XJ-${f.id}-BLADE-${TODAY.getFullYear()}${String(TODAY.getMonth() + 1).padStart(2, '0')}`,
      name: `${f.short}·叶片月度环绕巡检`,
      farmId: f.id,
      farmName: f.name,
      routeId: 'RT-BLADE',
      routeName: '叶片三面环绕',
      cycle: '每月',
      scope: f.count,
      start: fmtYMD(daysAgo(29)),
      end: fmtYMD(daysAgo(0)),
      team: TEAMS[n % TEAMS.length],
      droneId: DRONES[n % 3].id,
      done: f.count - rng.int(0, 3),
      status: '进行中',
      progress: round(rng.float(0.86, 1) * 100, 1),
    });
    list.push({
      id: `PL-${String(++n).padStart(3, '0')}`,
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
      team: TEAMS[(n + 1) % TEAMS.length],
      droneId: DRONES[(n + 1) % 3].id,
      done: Math.max(0, f.count - rng.int(2, 9)),
      status: '进行中',
      progress: round(rng.float(0.55, 0.92) * 100, 1),
    });
  }
  // 季度全域普查（集群级）
  list.push({
    id: `PL-${String(++n).padStart(3, '0')}`,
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
    done: 4,
    status: '进行中',
    progress: 66.7,
  });
  return list;
})();

/* ---------------- 飞行架次（近 30 天） ---------------- */
// 每个架次 = 一架次无人机飞一台机组的一条航线；全域普查按场区计
export const sorties = (() => {
  const list = [];
  let n = 0;
  for (let d = 29; d >= 0; d--) {
    const day = daysAgo(d);
    const flyable = rng.next() < 0.75; // 有效飞行日 ≈ 22 天/月
    if (!flyable) continue;
    const count = rng.int(14, 22);
    for (let i = 0; i < count; i++) {
      const farm = farms[rng.int(0, farms.length - 1)];
      const t = farm.turbines[rng.int(0, farm.turbines.length - 1)];
      const route = rng.weighted([
        { w: 46, v: ROUTE_TEMPLATES[0] },
        { w: 32, v: ROUTE_TEMPLATES[1] },
        { w: 16, v: ROUTE_TEMPLATES[2] },
        { w: 6, v: ROUTE_TEMPLATES[3] },
      ]).v;
      const photos = rng.int(route.photos[0], route.photos[1]);
      const drone = DRONES[rng.int(0, 2)];
      list.push({
        id: `SORTIE-${String(++n).padStart(4, '0')}`,
        farmId: farm.id,
        farmName: farm.name,
        turbineId: route.id === 'RT-FULL' ? null : t.id,
        turbineCode: route.id === 'RT-FULL' ? '场区' : t.code,
        routeId: route.id,
        routeName: route.name,
        droneId: drone.id,
        pilot: PILOTS[rng.int(0, PILOTS.length - 1)],
        at: new Date(day.getTime() + rng.int(8, 16) * 3600000 + rng.int(0, 59) * 60000),
        minutes: round(rng.float(route.minutes[0], route.minutes[1]), 1),
        photos,
        windAtFly: round(rng.float(2.5, 9.8), 1),
        status: '已完成',
      });
    }
  }
  // 今日进行中的架次（演示实时感）
  const live = farms[0].turbines[7];
  list.push({
    id: `SORTIE-${String(++n).padStart(4, '0')}`,
    farmId: live.farmId, farmName: live.farmName, turbineId: live.id, turbineCode: live.code,
    routeId: 'RT-BLADE', routeName: '叶片三面环绕', droneId: 'UAV-01', pilot: '张伟',
    at: new Date(TODAY.getTime() + 15 * 3600000 + 28 * 60000),
    minutes: 6.2, photos: 17, windAtFly: 6.4, status: '执行中',
  });
  return list;
})();

export const sortiesByTurbine = (() => {
  const m = {};
  for (const s of sorties) {
    if (!s.turbineId) continue;
    (m[s.turbineId] ||= []).push(s);
  }
  return m;
})();

/* ---------------- 巡检任务（按批次组织架次） ---------------- */
export const tasks = (() => {
  const list = [];
  let n = 0;
  // 以「风场 × 5 天批次」聚合，近 30 天 → 每场 6 批
  for (let batch = 5; batch >= 0; batch--) {
    for (const f of farms) {
      const start = daysAgo(batch * 5 + 4);
      const end = daysAgo(batch * 5);
      const scope = Math.max(1, Math.round(f.count / 6));
      const related = sorties.filter((s) => s.farmId === f.id && s.at >= start && s.at <= new Date(end.getTime() + 86400000));
      const planned = scope * 2;
      const done = Math.min(planned, related.length);
      list.push({
        id: `TASK-${String(++n).padStart(3, '0')}`,
        code: `RW-${f.id}-${String(batch).padStart(2, '0')}`,
        name: `${f.short}第 ${6 - batch} 批巡检`,
        farmId: f.id,
        farmName: f.name,
        routeId: rng.bool(0.6) ? 'RT-BLADE' : 'RT-TOWER',
        routeName: rng.bool(0.6) ? '叶片三面环绕' : '塔筒竖扫',
        team: TEAMS[n % TEAMS.length],
        droneId: DRONES[n % 3].id,
        start: fmtYMD(start),
        end: fmtYMD(end),
        planned,
        done,
        sorties: related.length,
        photos: related.reduce((s, x) => s + x.photos, 0),
        minutes: round(related.reduce((s, x) => s + x.minutes, 0), 1),
        status: done >= planned ? '已完成' : done === 0 ? '未开始' : '执行中',
      });
    }
  }
  return list;
})();

/* ---------------- 巡检排班（本周） ---------------- */
export const schedules = (() => {
  const list = [];
  const week = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const slots = ['08:30–11:30', '13:00–16:00', '16:00–18:00'];
  for (let d = 0; d < 7; d++) {
    const day = daysAgo(6 - d);
    for (let k = 0; k < 3; k++) {
      const farm = farms[(d + k) % farms.length];
      const weekend = d >= 5;
      list.push({
        id: `SCH-${d}-${k}`,
        date: fmtYMD(day),
        week: week[d],
        slot: slots[k],
        team: TEAMS[(d + k) % TEAMS.length],
        farmId: farm.id,
        farmName: farm.name,
        routeId: k === 2 ? 'RT-NACELLE' : k === 0 ? 'RT-BLADE' : 'RT-TOWER',
        routeName: k === 2 ? '机舱顶视' : k === 0 ? '叶片三面环绕' : '塔筒竖扫',
        droneId: DRONES[(d + k) % 3].id,
        pilot: PILOTS[(d + k) % PILOTS.length],
        plan: k === 0 ? 6 : k === 1 ? 5 : 8,
        status: d < 6 ? '已完成' : weekend ? '待执行' : '执行中',
      });
    }
  }
  return list;
})();

/* ---------------- 月度汇总 ---------------- */
export const patrolSummary = (() => {
  const days = new Set(sorties.map((s) => new Date(s.at).toDateString()));
  const minutes = sorties.reduce((s, x) => s + x.minutes, 0);
  const photos = sorties.reduce((s, x) => s + x.photos, 0);
  const covered = new Set(sorties.filter((s) => s.turbineId).map((s) => s.turbineId));
  return {
    sorties: sorties.length,
    flyDays: days.size,
    hours: round(minutes / 60, 1),
    photos,
    coveredTurbines: covered.size,
    totalTurbines: turbines.length,
    coverRate: round((covered.size / turbines.length) * 100, 1),
    avgMinutes: round(minutes / sorties.length, 1),
  };
})();

/** 各风场巡检覆盖 */
export const farmCoverRank = (() => {
  const m = new Map();
  for (const s of sorties) {
    if (!s.turbineId) continue;
    if (!m.has(s.farmId)) m.set(s.farmId, new Set());
    m.get(s.farmId).add(s.turbineId);
  }
  return farms
    .map((f) => {
      const done = m.get(f.id)?.size || 0;
      return {
        id: f.id,
        name: f.name,
        short: f.short,
        cover: round((done / f.count) * 100, 1),
        total: f.count,
        done,
        sorties: sorties.filter((s) => s.farmId === f.id).length,
      };
    })
    .sort((a, b) => b.cover - a.cover);
})();

/** 近 30 天每日巡检架次 */
export const sortieTrend = (() => {
  const out = [];
  for (let d = 29; d >= 0; d--) {
    const day = daysAgo(d);
    const key = day.toDateString();
    const n = sorties.filter((s) => new Date(s.at).toDateString() === key).length;
    out.push({ date: fmtMD(day), full: fmtYMD(day), plan: 14, actual: n, day: day.getDay() });
  }
  return out;
})();

/** 今日飞行受限提示（用于驾驶舱顶部/巡检任务页） */
export const flightCondition = {
  todayWind: round(rng.float(3.5, 9.5), 1),
  limit: 12,
  flyable: true,
  weather: '晴，能见度 18km',
  sunrise: '05:41',
  sunset: '18:52',
  usableMinutes: round(rng.float(320, 430), 0),
};
