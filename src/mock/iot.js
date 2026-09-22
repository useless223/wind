// 机组物联：无人机 / 自动机场 / 塔筒爬壁机器人 / 物联网卡 / 运维车辆 / 飞行轨迹

import { createRng, round, fmtYMD, fmtMDHM, daysAgo, TODAY } from './rng.js';
import { farms, farmById, turbines } from './farm.js';
import { DRONES, DOCKS } from './patrol.js';

const rng = createRng(31077);

/* ---------------- 设备台账 ---------------- */
export const devices = [
  ...DRONES.map((d) => ({
    id: d.id,
    name: d.name,
    type: '无人机',
    model: d.model,
    vendor: '深圳市大疆创新',
    farmId: d.dock === 'DOCK-01' ? 'ZB1' : 'ZB2',
    payload: d.payload,
    sim: `1440${rng.int(1000000, 9999999)}`,
    carrier: '中国移动',
    status: d.status,
    buyAt: '2024-03',
    flightHours: round(rng.float(120, 480), 1),
    flightSorties: rng.int(180, 620),
    maxWind: d.maxWind,
    endurance: d.endurance,
    lastCalibration: fmtYMD(daysAgo(rng.int(3, 60))),
    health: round(rng.float(88, 99), 1),
  })),
  ...DOCKS.map((d) => ({
    id: d.id,
    name: d.name,
    type: '自动机场',
    model: d.model,
    vendor: '深圳市大疆创新',
    farmId: d.farmId,
    payload: '双机位 / 自动充电 / 环境监测',
    sim: `1440${rng.int(1000000, 9999999)}`,
    carrier: '中国移动',
    status: d.status,
    buyAt: '2024-03',
    flightHours: 0,
    flightSorties: rng.int(200, 800),
    maxWind: 12,
    endurance: 0,
    lastCalibration: fmtYMD(daysAgo(rng.int(5, 90))),
    health: round(rng.float(90, 99.5), 1),
  })),
  {
    id: 'ROB-01', name: 'ROB-01 塔筒爬壁机器人', type: '爬壁机器人',
    model: '磁吸附履带式 TWR-200', vendor: '中科蓝海',
    farmId: 'SY1', payload: '焊缝超声测厚 + 高清摄像', sim: '—', carrier: '本地专网',
    status: 'offline', buyAt: '2025-06', flightHours: 0, flightSorties: 34,
    maxWind: 18, endurance: 0, lastCalibration: fmtYMD(daysAgo(12)), health: 86.4,
  },
  {
    id: 'SEN-01', name: 'SEN-01 场区气象桅杆', type: '测风塔',
    model: '10~100m 六层风速风向', vendor: '北京鉴衡',
    farmId: 'ZB1', payload: '风速/风向/温湿度/气压/辐照', sim: '—', carrier: '本地专网',
    status: 'online', buyAt: '2021-10', flightHours: 0, flightSorties: 0,
    maxWind: 70, endurance: 0, lastCalibration: fmtYMD(daysAgo(30)), health: 97.2,
  },
];

export const deviceById = Object.fromEntries(devices.map((d) => [d.id, d]));

/** 设备在线统计（分析页/驾驶舱） */
export const deviceStats = (() => {
  const total = devices.length;
  const online = devices.filter((d) => d.status === 'online').length;
  return {
    total,
    online,
    offline: total - online,
    onlineRate: round((online / total) * 100, 1),
    todayAdded: 1,
    maintain: devices.filter((d) => d.status === 'maintain').length,
  };
})();

/* ---------------- 物联网卡 ---------------- */
export const simCards = devices
  .filter((d) => d.sim !== '—')
  .map((d, i) => ({
    id: `SIM-${String(i + 1).padStart(3, '0')}`,
    iccid: `89860${rng.int(100000000000, 999999999999)}`,
    phone: `1440${rng.int(1000000, 9999999)}`,
    carrier: '中国移动',
    deviceId: d.id,
    deviceName: d.name,
    plan: '20GB/月',
    usedMB: rng.int(1200, 18000),
    status: d.status === 'online' ? '正常' : '停机保号',
    activeAt: '2024-03-18',
    expireAt: fmtYMD(daysAgo(-420 + rng.int(0, 60))),
  }));

/* ---------------- 运维车辆 ---------------- */
export const vehicles = [
  { id: 'CAR-01', plate: '冀G·8F2L7', type: '皮卡（长城炮）', farmId: 'ZB1', driver: '张伟', status: '在途', mileage: 68420, fuel: 62, task: '坝头一场叶片巡检保障' },
  { id: 'CAR-02', plate: '冀G·3K9M2', type: '皮卡（长城炮）', farmId: 'SY1', driver: '李强', status: '在场', mileage: 91350, fuel: 38, task: '石井场塔筒作业' },
  { id: 'CAR-03', plate: '冀G·7Q1P8', type: '工程车（含高空作业斗）', farmId: 'ZB2', driver: '王磊', status: '作业中', mileage: 42870, fuel: 74, task: '坝头二场螺栓复紧' },
  { id: 'CAR-04', plate: '冀G·5T4N6', type: '越野车', farmId: 'KB1', driver: '赵鹏', status: '在场', mileage: 112300, fuel: 51, task: '卧龙山场例行巡视' },
  { id: 'CAR-05', plate: '冀G·2W6R3', type: '越野车', farmId: 'GY1', driver: '陈晨', status: '休息', mileage: 55610, fuel: 83, task: '—' },
  { id: 'CAR-06', plate: '冀G·9Y8C4', type: '皮卡（长城炮）', farmId: 'CB1', driver: '孙涛', status: '在途', mileage: 37540, fuel: 29, task: '察北牧场全域普查' },
];

/* ---------------- 车辆出车记录 ---------------- */
const VEHICLE_PURPOSES = ['叶片巡检保障', '塔筒螺栓复紧', '备件运输', '例行巡视', '缺陷复核', '升压站值守', '全域普查'];

export const vehicleLogs = vehicles.flatMap((v) => {
  const r = createRng(9 * 100000 + (v.mileage % 9973));
  const list = [];
  for (let d = 29; d >= 0; d--) {
    if (r.next() > 0.45) continue;
    const start = new Date(daysAgo(d).getTime() + r.int(6, 9) * 3600000 + r.int(0, 59) * 60000);
    list.push({
      id: `${v.id}-LOG-${String(list.length + 1).padStart(3, '0')}`,
      vehicleId: v.id,
      plate: v.plate,
      driver: v.driver,
      at: start,
      date: fmtYMD(start),
      from: `${farmById[v.farmId].short}运维站`,
      to: `${farmById[v.farmId].short} ${['F05', 'F12', 'F18', 'F23', 'F31', '升压站', '场区北线'][r.int(0, 6)]}`,
      purpose: VEHICLE_PURPOSES[r.int(0, VEHICLE_PURPOSES.length - 1)],
      km: round(r.float(18, 96), 1),
      hours: round(r.float(0.6, 4.2), 1),
    });
  }
  return list.sort((a, b) => b.at - a.at);
});

export const vehicleSummary = (() => {
  const inUse = vehicles.filter((v) => ['在途', '作业中'].includes(v.status)).length;
  const km = round(vehicleLogs.reduce((s, l) => s + l.km, 0), 1);
  return {
    total: vehicles.length,
    inUse,
    idle: vehicles.length - inUse,
    lowFuel: vehicles.filter((v) => v.fuel < 40).length,
    totalMileage: vehicles.reduce((s, v) => s + v.mileage, 0),
    monthKm: km,
    monthTrips: vehicleLogs.length,
    avgKm: round(km / vehicleLogs.length, 1),
  };
})();

/* ---------------- 飞行轨迹（轨迹回放用） ---------------- */
// 以机位为中心，生成叶片三面环绕的航点（水平面绕机位约 ±60m，高度从叶根到叶尖）
export function flightTrack(turbineId, droneId = 'UAV-01') {
  const t = turbines.find((x) => x.id === turbineId) || turbines[0];
  const r = createRng(Number(`7${t.col}${t.row}`) + 5);
  const pts = [];
  const n = 90;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const radius = 55 + r.float(-6, 6);
    pts.push({
      i,
      t: fmtMDHM(new Date(TODAY.getTime() + 15 * 3600000 + i * 9000)),
      lng: round(t.lng + (Math.cos(a) * radius) / 83300, 6),
      lat: round(t.lat + (Math.sin(a) * radius) / 111000, 6),
      alt: round(8 + (i / n) * 118, 1),
      wind: round(r.float(3, 11), 1),
    });
  }
  return { turbine: t, droneId, points: pts, duration: 13.5, totalAltitude: 118 };
}

/** 云巡检：实时心跳（驾驶舱云巡检面板） */
export function heartbeat() {
  const now = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const hhmmss = (offset) => {
    const d = new Date(now.getTime() - offset * 1000);
    return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  };
  return [
    { dev: 'UAV-01 无人机', link: 'DOCK-01', cam: '可见光 H20T', speed: '8.4 m/s', alt: '112 m', battery: 64, time: hhmmss(2) },
    { dev: 'UAV-02 无人机', link: 'DOCK-01', cam: '红外 H20T', speed: '6.1 m/s', alt: '98 m', battery: 51, time: hhmmss(5) },
    { dev: 'DOCK-01 自动机场', link: '—', cam: '环境监测', speed: '—', alt: '—', battery: 100, time: hhmmss(8) },
    { dev: 'UAV-03 无人机', link: 'DOCK-02', cam: '广角 M30T', speed: '7.7 m/s', alt: '86 m', battery: 37, time: hhmmss(11) },
  ];
}

/** 无人机月度飞行统计 */
export const uavSummary = (() => {
  const drones = devices.filter((d) => d.type === '无人机');
  return {
    sorties: drones.reduce((s, d) => s + d.flightSorties, 0),
    hours: round(drones.reduce((s, d) => s + d.flightHours, 0), 1),
    avgHealth: round(drones.reduce((s, d) => s + d.health, 0) / drones.length, 1),
  };
})();
