import { createApp } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import App from './App.vue';
import { api } from './api';
import './styles/app.css';

const routes = [
  { path: '/login', component: () => import('./views/LoginView.vue'), meta: { title: '登录' } },
  { path: '/cockpit', component: () => import('./views/CockpitPage.vue'), meta: { title: '驾驶舱' } },
  {
    path: '/',
    component: () => import('./layout/AdminLayout.vue'),
    redirect: '/home',
    children: [
      { path: 'home', component: () => import('./views/HomeView.vue'), meta: { title: '分析页' } },

      /* 机组物联 */
      { path: 'iot/turbines', component: () => import('./views/TurbineListView.vue'), meta: { title: '机组台账' } },
      { path: 'iot/status', component: () => import('./views/iot/RealtimeView.vue'), meta: { title: '机组实时状态' } },
      { path: 'iot/scada', component: () => import('./views/iot/ScadaView.vue'), meta: { title: 'SCADA 遥测' } },
      { path: 'iot/devices', component: () => import('./views/iot/DeviceView.vue'), meta: { title: '无人机设备' } },
      { path: 'iot/tracks', component: () => import('./views/iot/TrackView.vue'), meta: { title: '设备轨迹' } },
      { path: 'iot/vehicles', component: () => import('./views/iot/VehicleView.vue'), meta: { title: '车辆信息' } },

      /* 缺陷管理 */
      { path: 'diz/images', component: () => import('./views/ImageWallView.vue'), meta: { title: '巡检影像' } },
      { path: 'diz/audit', component: () => import('./views/defect/AuditView.vue'), meta: { title: '数据审核' } },
      { path: 'diz/events', component: () => import('./views/defect/EventListView.vue'), meta: { title: '缺陷事件' } },
      { path: 'diz/rules', component: () => import('./views/defect/RuleView.vue'), meta: { title: '缺陷规则' } },
      { path: 'diz/merge', component: () => import('./views/defect/MergeView.vue'), meta: { title: '合并管理' } },

      /* 检修作业 */
      { path: 'biz/orders', component: () => import('./views/biz/OrderListView.vue'), meta: { title: '工单列表' } },
      { path: 'biz/remind', component: () => import('./views/biz/RemindView.vue'), meta: { title: '工单催办' } },

      /* 巡检管理
         /check/flow 是整条闭环的总览与入口，所以让它当巡检模块的默认落地页：
         用户点侧边栏「巡检管理」直接看到"哪一步堆着活、下一步点哪"，
         而不是一上来就掉进某一张明细表。 */
      { path: 'check', redirect: '/check/flow' },
      { path: 'check/flow', component: () => import('./views/check/FlowView.vue'), meta: { title: '巡检闭环总览' } },
      { path: 'check/plans', component: () => import('./views/check/PlanView.vue'), meta: { title: '巡检计划' } },
      { path: 'check/tasks', component: () => import('./views/check/TaskView.vue'), meta: { title: '巡检任务' } },
      { path: 'check/execute', component: () => import('./views/check/ExecuteView.vue'), meta: { title: '巡检执行工作台' } },
      { path: 'check/report', component: () => import('./views/check/InspectionReportView.vue'), meta: { title: '无人机巡检报告' } },
      { path: 'check/schedules', component: () => import('./views/check/ScheduleView.vue'), meta: { title: '巡检排班' } },

      /* 决策分析 */
      { path: 'ana/patrol', component: () => import('./views/ana/PatrolReportView.vue'), meta: { title: '巡检统计报告' } },
      { path: 'ana/health', component: () => import('./views/ana/HealthReportView.vue'), meta: { title: '机组健康度报告' } },
      { path: 'ana/report', component: () => import('./views/ana/StatReportView.vue'), meta: { title: '统计报表' } },

      /* 场站空间 */
      { path: 'gis/farms', component: () => import('./views/gis/FarmView.vue'), meta: { title: '风场信息' } },
      { path: 'gis/fence', component: () => import('./views/gis/FenceView.vue'), meta: { title: '电子围栏' } },
      { path: 'gis/points', component: () => import('./views/gis/PointView.vue'), meta: { title: '定点坐标' } },

      /* 系统管理 */
      { path: 'sys/users', component: () => import('./views/sys/UserView.vue'), meta: { title: '用户管理' } },
      { path: 'sys/roles', component: () => import('./views/sys/RoleView.vue'), meta: { title: '角色管理' } },
      { path: 'sys/depts', component: () => import('./views/sys/DeptView.vue'), meta: { title: '部门管理' } },
      { path: 'sys/notices', component: () => import('./views/sys/NoticeView.vue'), meta: { title: '通知公告' } },

      { path: ':pathMatch(.*)*', component: () => import('./views/PlaceholderView.vue'), meta: { title: '页面不存在' } },
    ],
  },
];

const router = createRouter({ history: createWebHistory(), routes });

// ---------- 登录守卫 ----------
// 登录态缓存 60s，避免每次路由跳转都打一次 /api/auth/me
let authCache = { ok: false, at: 0 };
async function ensureAuth(force = false) {
  if (!force && authCache.at && Date.now() - authCache.at < 60000) return authCache.ok;
  try {
    const { status } = await api.me();
    authCache = { ok: status === 200, at: Date.now() };
  } catch {
    authCache = { ok: false, at: Date.now() };
  }
  return authCache.ok;
}

router.beforeEach(async (to) => {
  if (to.path === '/login') {
    // 已登录访问登录页 → 回首页
    return (await ensureAuth()) ? { path: '/' } : true;
  }
  const ok = await ensureAuth();
  if (!ok) return { path: '/login', query: to.fullPath !== '/' ? { redirect: to.fullPath } : {} };
  return true;
});

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} - 风电智慧养护系统` : '风电智慧养护系统';
});

createApp(App).use(router).mount('#app');
