// 系统管理：部门 / 角色 / 权限矩阵 / 用户 / 通知公告 / 登录日志
//
// 口径：组织架构与角色权限按「风电集团 — 区域公司 — 风电场」三级运维体系设计，
// 权限项与前端实际菜单一一对应，便于演示「角色 → 菜单可见性」的联动关系。

import { createRng, round, fmtYMD, fmtYMDHM, fmtMDHM, daysAgo } from './rng.js';
import { farms } from './farm.js';

const rng = createRng(60321);

/* ---------------- 部门 ---------------- */

export const departments = [
  { id: 'D01', name: '新能源运维有限公司', parent: null, leader: '李泓江', phone: '0313-8801000', count: 46, sort: 1 },
  { id: 'D02', name: '生产技术部', parent: 'D01', leader: '王磊', phone: '0313-8801011', count: 12, sort: 2 },
  { id: 'D03', name: '运行管理部', parent: 'D01', leader: '赵鹏', phone: '0313-8801012', count: 9, sort: 3 },
  { id: 'D04', name: '安全监察部', parent: 'D01', leader: '陈晨', phone: '0313-8801013', count: 5, sort: 4 },
  { id: 'D05', name: '检修中心', parent: 'D02', leader: '孙涛', phone: '0313-8801021', count: 14, sort: 5 },
  { id: 'D06', name: '智慧巡检班', parent: 'D05', leader: '周敏', phone: '0313-8801022', count: 6, sort: 6 },
  { id: 'D07', name: '张北坝头运维站', parent: 'D03', leader: '李强', phone: '0313-8801031', count: 11, sort: 7 },
  { id: 'D08', name: '尚义康保运维站', parent: 'D03', leader: '刘洋', phone: '0313-8801032', count: 9, sort: 8 },
];

export const deptById = Object.fromEntries(departments.map((d) => [d.id, d]));

/** 部门树（用于树形展示） */
export const deptTree = (() => {
  const map = new Map(departments.map((d) => [d.id, { ...d, children: [] }]));
  const roots = [];
  for (const d of map.values()) {
    if (d.parent && map.has(d.parent)) map.get(d.parent).children.push(d);
    else roots.push(d);
  }
  return roots;
})();

/* ---------------- 权限项（与实际菜单对应） ---------------- */

export const PERMISSIONS = [
  { code: 'home', name: '分析页', group: '概览' },
  { code: 'cockpit', name: '驾驶舱', group: '概览' },
  { code: 'iot:turbines', name: '机组台账', group: '机组物联' },
  { code: 'iot:status', name: '机组实时状态', group: '机组物联' },
  { code: 'iot:scada', name: 'SCADA 遥测', group: '机组物联' },
  { code: 'iot:devices', name: '无人机设备', group: '机组物联' },
  { code: 'iot:tracks', name: '设备轨迹', group: '机组物联' },
  { code: 'iot:vehicles', name: '车辆信息', group: '机组物联' },
  { code: 'diz:images', name: '巡检影像', group: '缺陷管理' },
  { code: 'diz:audit', name: '数据审核', group: '缺陷管理' },
  { code: 'diz:events', name: '缺陷事件', group: '缺陷管理' },
  { code: 'diz:rules', name: '缺陷规则', group: '缺陷管理' },
  { code: 'diz:merge', name: '合并管理', group: '缺陷管理' },
  { code: 'biz:orders', name: '工单列表', group: '检修作业' },
  { code: 'biz:remind', name: '工单催办', group: '检修作业' },
  { code: 'check:plans', name: '巡检计划', group: '巡检管理' },
  { code: 'check:tasks', name: '巡检任务', group: '巡检管理' },
  { code: 'check:schedules', name: '巡检排班', group: '巡检管理' },
  { code: 'ana:patrol', name: '巡检统计报告', group: '决策分析' },
  { code: 'ana:health', name: '机组健康度报告', group: '决策分析' },
  { code: 'ana:report', name: '统计报表', group: '决策分析' },
  { code: 'gis:farms', name: '风场信息', group: '场站空间' },
  { code: 'gis:fence', name: '电子围栏', group: '场站空间' },
  { code: 'gis:points', name: '定点坐标', group: '场站空间' },
  { code: 'sys:users', name: '用户管理', group: '系统管理' },
  { code: 'sys:roles', name: '角色管理', group: '系统管理' },
  { code: 'sys:depts', name: '部门管理', group: '系统管理' },
  { code: 'sys:notices', name: '通知公告', group: '系统管理' },
];

export const permissionGroups = (() => {
  const m = {};
  for (const p of PERMISSIONS) (m[p.group] ||= []).push(p);
  return Object.entries(m).map(([group, list]) => ({ group, list }));
})();

const allCodes = PERMISSIONS.map((p) => p.code);
const bizCodes = allCodes.filter((c) => !c.startsWith('sys:'));
const fieldCodes = allCodes.filter((c) => /^(iot:|diz:|biz:|check:)/.test(c));

/* ---------------- 角色 ---------------- */

export const roles = [
  {
    id: 'R01', code: 'SUPER_ADMIN', name: '超级管理员', scope: '全部数据', count: 1,
    perms: allCodes, desc: '系统全部功能与数据权限，含用户与角色维护',
    dataScope: 'all', status: '启用', createdAt: '2024-03-18',
  },
  {
    id: 'R02', code: 'OPS_MANAGER', name: '运维经理', scope: '本公司全部风场', count: 3,
    perms: bizCodes, desc: '全业务功能，不可维护系统管理模块',
    dataScope: 'company', status: '启用', createdAt: '2024-03-18',
  },
  {
    id: 'R03', code: 'STATION_CHIEF', name: '场站负责人', scope: '所属风场', count: 6,
    perms: ['home', 'cockpit', ...fieldCodes, 'ana:patrol', 'ana:health', 'ana:report', 'gis:farms', 'gis:fence', 'gis:points'],
    desc: '本场站巡检、缺陷、工单全流程操作与查看', dataScope: 'farm', status: '启用', createdAt: '2024-04-02',
  },
  {
    id: 'R04', code: 'INSPECTOR', name: '巡检员', scope: '所属风场', count: 8,
    perms: ['home', 'cockpit', 'iot:turbines', 'iot:status', 'iot:tracks', 'diz:images', 'diz:audit', 'check:plans', 'check:tasks', 'check:schedules'],
    desc: '执行巡检任务、上传与复核影像，无工单派发权限', dataScope: 'farm', status: '启用', createdAt: '2024-04-02',
  },
  {
    id: 'R05', code: 'MAINTAINER', name: '检修负责人', scope: '所属风场', count: 9,
    perms: ['home', 'cockpit', 'iot:turbines', 'iot:status', 'diz:events', 'diz:rules', 'biz:orders', 'biz:remind', 'ana:health'],
    desc: '接单、执行与验收检修工单，可查看缺陷事件', dataScope: 'farm', status: '启用', createdAt: '2024-05-11',
  },
  {
    id: 'R06', code: 'AUDITOR', name: '技术审核员', scope: '本公司全部风场', count: 3,
    perms: ['home', 'cockpit', 'diz:images', 'diz:audit', 'diz:events', 'diz:rules', 'diz:merge', 'ana:patrol', 'ana:health', 'ana:report'],
    desc: '缺陷复核、规则维护与重复告警收敛', dataScope: 'company', status: '启用', createdAt: '2024-06-20',
  },
  {
    id: 'R07', code: 'GUEST', name: '只读访客', scope: '演示数据', count: 2,
    perms: ['home', 'iot:turbines', 'diz:events', 'ana:report'],
    desc: '仅查看，不可做任何写操作', dataScope: 'readonly', status: '停用', createdAt: '2025-01-08',
  },
];

export const roleById = Object.fromEntries(roles.map((r) => [r.id, r]));

export const roleSummary = {
  total: roles.length,
  enabled: roles.filter((r) => r.status === '启用').length,
  users: roles.reduce((s, r) => s + r.count, 0),
  perms: PERMISSIONS.length,
};

/* ---------------- 用户 ---------------- */

const SURNAMES = ['张', '李', '王', '刘', '陈', '杨', '赵', '周', '吴', '徐', '孙', '马', '朱', '胡', '郭', '何'];
const GIVEN = ['伟', '强', '磊', '鹏', '晨', '涛', '敏', '洋', '静', '丽', '军', '杰', '勇', '超', '霞', '萌'];
const ACCOUNTS = ['zhangwei', 'liqiang', 'wanglei', 'zhaopeng', 'chenchen', 'suntao', 'zhoumin', 'liuyang', 'zhangjing', 'lili', 'wangjun', 'liujie', 'chenyong', 'yangchao', 'zhuxia', 'humeng'];

const ROLE_WEIGHT = [
  { w: 1, v: 'R01' }, { w: 3, v: 'R02' }, { w: 6, v: 'R03' }, { w: 8, v: 'R04' },
  { w: 9, v: 'R05' }, { w: 3, v: 'R06' }, { w: 2, v: 'R07' },
];

export const users = (() => {
  const list = [];
  const total = 32;
  for (let i = 0; i < total; i++) {
    const roleId = i === 0 ? 'R01' : rng.weighted(ROLE_WEIGHT).v;
    const role = roleById[roleId];
    const dept = roleId === 'R01' || roleId === 'R02' || roleId === 'R06'
      ? departments[rng.int(1, 4)]
      : departments[rng.int(4, 7)];
    const farmScope = role.dataScope === 'farm'
      ? [farms[rng.int(0, farms.length - 1)].short]
      : role.dataScope === 'company' ? ['全部风场'] : ['—'];
    const account = i === 0 ? 'admin' : (ACCOUNTS[i % ACCOUNTS.length] + (i > 15 ? i : ''));
    const name = i === 0 ? '李泓江' : SURNAMES[i % SURNAMES.length] + GIVEN[(i * 3) % GIVEN.length];
    const lastLogin = new Date(Date.now() - rng.int(0, 20) * 3600000 - rng.int(0, 59) * 60000);
    list.push({
      id: `U${String(i + 1).padStart(3, '0')}`,
      account,
      name,
      deptId: dept.id,
      deptName: dept.name,
      roleId,
      roleName: role.name,
      farmScope: farmScope.join('、'),
      phone: `138${rng.int(10000000, 99999999)}`,
      email: `${account}@wind-om.cn`,
      status: i === 0 ? '启用' : rng.next() < 0.88 ? '启用' : rng.next() < 0.6 ? '停用' : '锁定',
      lastLogin,
      lastLoginText: fmtYMDHM(lastLogin),
      lastIp: `10.20.${rng.int(1, 6)}.${rng.int(2, 240)}`,
      createdAt: fmtYMD(daysAgo(rng.int(30, 700))),
      loginCount: rng.int(12, 860),
    });
  }
  return list;
})();

export const userSummary = {
  total: users.length,
  enabled: users.filter((u) => u.status === '启用').length,
  disabled: users.filter((u) => u.status === '停用').length,
  locked: users.filter((u) => u.status === '锁定').length,
  online: 7,
};

/* ---------------- 通知公告 ---------------- */

export const notices = [
  {
    id: 'N001', title: '关于开展 9 月份叶片专项巡检的通知', type: '巡检任务', level: '重要',
    publisher: '生产技术部', publishAt: daysAgo(1), status: '已发布', readCount: 38, total: 46,
    scope: '全部风场', content: '结合 9 月大风季来临前的窗口期，要求各场站于 9 月 30 日前完成全部机组叶片三面环绕巡检，AI 检出缺陷须在 48 小时内完成人工复核。',
  },
  {
    id: 'N002', title: '无人机作业空域报备流程调整', type: '制度规范', level: '重要',
    publisher: '安全监察部', publishAt: daysAgo(3), status: '已发布', readCount: 41, total: 46,
    scope: '智慧巡检班 / 各运维站', content: '自 10 月 1 日起，所有场区巡检飞行须提前 24 小时在空域管理平台报备，电子围栏越界告警将纳入班组考核。',
  },
  {
    id: 'N003', title: '张北坝头一场 F07 机组齿轮箱油温异常处置说明', type: '缺陷通报', level: '紧急',
    publisher: '检修中心', publishAt: daysAgo(0), status: '已发布', readCount: 19, total: 46,
    scope: '张北坝头运维站', content: 'F07 机组齿轮箱油温连续 3 个采样周期超过 72 ℃，已生成缺陷工单并安排停机检查，请运行值班关注停电窗口。',
  },
  {
    id: 'N004', title: '智慧养护平台 v1.2 功能上线公告', type: '系统通知', level: '普通',
    publisher: '系统管理员', publishAt: daysAgo(5), status: '已发布', readCount: 44, total: 46,
    scope: '全体用户', content: '本次上线新增驾驶舱下钻明细、机组健康度报告、电子围栏管理三项功能，原机组台账支持按风场与机型筛选。',
  },
  {
    id: 'N005', title: '冬季低温作业安全提示（草稿）', type: '安全提示', level: '重要',
    publisher: '安全监察部', publishAt: daysAgo(0), status: '草稿', readCount: 0, total: 46,
    scope: '全体用户', content: '坝上 11 月起最低气温可达 -30 ℃，高空作业须严格执行低温作业防护要求，无人机电池需保温转运。',
  },
  {
    id: 'N006', title: '关于工单闭环时限考核口径的补充说明', type: '制度规范', level: '普通',
    publisher: '生产技术部', publishAt: daysAgo(9), status: '已发布', readCount: 36, total: 46,
    scope: '检修中心 / 各运维站', content: '危急缺陷 7 天内闭环、严重缺陷 30 天内闭环；超期工单将在月度绩效中按单扣分，逾期 3 单以上需提交书面说明。',
  },
];

export const noticeSummary = {
  total: notices.length,
  published: notices.filter((n) => n.status === '已发布').length,
  draft: notices.filter((n) => n.status === '草稿').length,
  urgent: notices.filter((n) => n.level === '紧急').length,
  readRate: round((notices.filter((n) => n.status === '已发布').reduce((s, n) => s + n.readCount, 0)
    / (notices.filter((n) => n.status === '已发布').length * 46)) * 100, 1),
};

/* ---------------- 登录日志 ---------------- */

export const loginLogs = users.slice(0, 12).map((u, i) => ({
  id: `LOG-${String(i + 1).padStart(4, '0')}`,
  account: u.account,
  name: u.name,
  ip: u.lastIp,
  device: rng.pick(['Chrome 128 / macOS', 'Edge 127 / Windows 11', 'Chrome 128 / Windows 10', 'Safari 18 / iPadOS']),
  result: rng.next() < 0.92 ? '成功' : '密码错误',
  at: u.lastLogin,
  atText: fmtMDHM(u.lastLogin),
}));

export const sysSummary = {
  users: userSummary,
  roles: roleSummary,
  depts: departments.length,
  notices: noticeSummary,
};
