<template>
  <div class="admin">
    <!-- 左侧菜单 -->
    <aside class="side">
      <div class="side__logo">
        <span class="side__logo-icon">⬡</span>
        <span class="side__logo-text">风电智慧养护系统</span>
      </div>
      <nav class="side__nav">
        <div
          class="menu" :class="{ on: isActive('/home') }"
          @click="go('/home')"
        ><i>▤</i>分析页</div>
        <div class="menu" @click="openCockpit"><i>◈</i>驾驶舱<span class="menu__ext">↗</span></div>

        <template v-for="g in groups" :key="g.name">
          <div class="menu menu--group" @click="toggle(g.name)">
            <i>{{ g.icon }}</i>{{ g.name }}
            <span v-if="groupBadge(g)" class="menu__badge">{{ groupBadge(g) }}</span>
            <span class="menu__caret" :class="{ open: openGroups.includes(g.name) }">▾</span>
          </div>
          <div v-show="openGroups.includes(g.name)" class="menu__subs">
            <div
              v-for="s in g.children" :key="s.name"
              class="menu menu--sub" :class="{ on: s.path && isActive(s.path) }"
              @click="s.path ? go(s.path) : go('/todo/' + g.name + '/' + s.name)"
            >
              <span>{{ s.name }}</span>
              <span v-if="badgeOf(s.path)" class="menu__badge menu__badge--sub">{{ badgeOf(s.path) }}</span>
            </div>
          </div>
        </template>
      </nav>
    </aside>

    <!-- 主区 -->
    <div class="main">
      <header class="topbar">
        <span class="topbar__crumb">{{ crumb }}</span>
        <div class="topbar__right">
          <span class="topbar__search">🔍 搜索 ⌘K</span>
          <span class="topbar__avatar">A</span>
          <span class="topbar__user">admin</span>
          <button class="topbar__logout" title="退出登录" @click="logout">⏻</button>
        </div>
      </header>
      <div class="tabsbar">
        <span class="tabsbar__tab tabsbar__tab--on">{{ route.meta.title || '页面' }}</span>
      </div>
      <main class="content">
        <router-view />
      </main>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../api';
import { pendingAudit, defectStats } from '../mock/defect.js';
import { orderStats } from '../mock/order.js';
import { patrolSummary } from '../mock/patrol.js';
import { inspectionSummary } from '../mock/inspection.js';
import { flowBoard } from '../mock/flow.js';

const route = useRoute();
const router = useRouter();
const openGroups = ref(['机组物联', '缺陷管理', '检修作业', '巡检管理']);

const groups = [
  { name: '机组物联', icon: '📡', children: [
    { name: '机组台账', path: '/iot/turbines' },
    { name: '机组实时状态', path: '/iot/status' },
    { name: 'SCADA 遥测', path: '/iot/scada' },
    { name: '无人机设备', path: '/iot/devices' },
    { name: '设备轨迹', path: '/iot/tracks' },
    { name: '车辆信息', path: '/iot/vehicles' },
  ]},
  { name: '缺陷管理', icon: '⚠', children: [
    { name: '巡检影像', path: '/diz/images' },
    { name: '数据审核', path: '/diz/audit' },
    { name: '缺陷事件', path: '/diz/events' },
    { name: '缺陷规则', path: '/diz/rules' },
    { name: '合并管理', path: '/diz/merge' },
  ]},
  { name: '检修作业', icon: '🛠', children: [
    { name: '工单列表', path: '/biz/orders' },
    { name: '工单催办', path: '/biz/remind' },
  ]},
  { name: '巡检管理', icon: '✈', children: [
    { name: '闭环总览', path: '/check/flow' },
    { name: '巡检计划', path: '/check/plans' },
    { name: '巡检任务', path: '/check/tasks' },
    { name: '执行工作台', path: '/check/execute' },
    { name: '巡检报告', path: '/check/report' },
    { name: '巡检排班', path: '/check/schedules' },
  ]},
  { name: '决策分析', icon: '📊', children: [
    { name: '巡检统计报告', path: '/ana/patrol' },
    { name: '机组健康度报告', path: '/ana/health' },
    { name: '统计报表', path: '/ana/report' },
  ]},
  { name: '场站空间', icon: '🗺', children: [
    { name: '风场信息', path: '/gis/farms' },
    { name: '电子围栏', path: '/gis/fence' },
    { name: '定点坐标', path: '/gis/points' },
  ]},
  { name: '系统管理', icon: '⚙', children: [
    { name: '用户管理', path: '/sys/users' },
    { name: '角色管理', path: '/sys/roles' },
    { name: '部门管理', path: '/sys/depts' },
    { name: '通知公告', path: '/sys/notices' },
  ]},
];

/* 待办角标：取自真实数据层的待处理量。
   数据层是可变数组（非响应式对象），所以角标挂在路由变化上重算——
   页面上做完判定/派单/闭环后跳一步即可看到数字刷新。 */
const badges = computed(() => {
  void route.fullPath;
  return {
    /* 闭环总览的角标 = 八步里所有积压之和，是"整条巡检还剩多少活"的单一数字 */
    '/check/flow': flowBoard().reduce((s, x) => s + x.pending, 0),
    '/diz/audit': pendingAudit().length,
    '/diz/events': defectStats.pendingJudge,
    '/biz/orders': defectStats.pendingOrder,
    '/biz/remind': orderStats.overdue,
    '/check/tasks': inspectionSummary.pendingJudge + (inspectionSummary.byStatus['执行中'] || 0),
  };
});
function badgeOf(path) { return badges.value[path] || 0; }
function groupBadge(g) {
  return g.children.reduce((s, c) => s + badgeOf(c.path), 0);
}

const crumb = computed(() => route.meta.title || '分析页');

function isActive(p) { return route.path === p; }
function go(p) { router.push(p); }
function toggle(n) {
  const i = openGroups.value.indexOf(n);
  if (i >= 0) openGroups.value.splice(i, 1);
  else openGroups.value.push(n);
}
function openCockpit() {
  // 与原系统一致：驾驶舱新窗口打开
  window.open('/cockpit', '_blank');
}
async function logout() {
  try { await api.logout(); } catch { /* 忽略网络异常，照常跳回登录页 */ }
  location.href = '/login';
}
</script>

<style scoped>
.admin { display: flex; height: 100vh; background: #f4f7f9; }

/* 侧边栏 */
.side { width: 224px; flex: none; background: #fff; border-right: 1px solid #e8edf2; display: flex; flex-direction: column; }
.side__logo { display: flex; align-items: center; gap: 8px; height: 52px; padding: 0 14px; border-bottom: 1px solid #eef2f5; }
.side__logo-icon { width: 28px; height: 28px; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, #1668dc, #35c6de); color: #fff; border-radius: 6px; font-size: 15px; }
.side__logo-text { font-weight: 600; font-size: 14px; color: #1f2d3d; }
.side__nav { flex: 1; overflow-y: auto; padding: 8px; }
.menu {
  display: flex; align-items: center; gap: 8px;
  height: 38px; padding: 0 12px; margin-bottom: 2px;
  border-radius: 6px; font-size: 13px; color: #45566b; cursor: pointer;
}
.menu i { font-style: normal; font-size: 14px; width: 18px; text-align: center; }
.menu:hover { background: #f0f5fa; }
.menu.on { background: #e8f1fd; color: #1668dc; font-weight: 600; }
.menu__ext { margin-left: auto; font-size: 11px; color: #98a6b7; }
.menu__caret { margin-left: auto; font-size: 10px; color: #98a6b7; transition: transform 0.2s; }
.menu__caret.open { transform: rotate(180deg); }
.menu__subs { margin-left: 18px; border-left: 1px solid #eef2f5; }
.menu--sub { height: 34px; font-size: 12.5px; }
.menu--sub span:first-child { flex: 1; }
.menu__badge {
  min-width: 18px; height: 17px; padding: 0 5px; margin-right: 6px;
  display: inline-flex; align-items: center; justify-content: center;
  background: #ffecee; color: #ff4d5e; border-radius: 9px;
  font-size: 10.5px; font-variant-numeric: tabular-nums; line-height: 1;
}
.menu__badge--sub { margin-left: auto; margin-right: 0; }

/* 主区 */
.main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.topbar { height: 52px; background: #fff; border-bottom: 1px solid #e8edf2; display: flex; align-items: center; padding: 0 16px; }
.topbar__crumb { font-size: 13px; color: #6b7c93; }
.topbar__right { margin-left: auto; display: flex; align-items: center; gap: 12px; }
.topbar__search { font-size: 12px; color: #98a6b7; border: 1px solid #e8edf2; border-radius: 14px; padding: 4px 12px; }
.topbar__avatar { width: 28px; height: 28px; border-radius: 50%; background: linear-gradient(135deg, #1668dc, #35c6de); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 13px; }
.topbar__user { font-size: 13px; color: #45566b; }
.topbar__logout {
  width: 28px; height: 28px; border-radius: 6px; border: 1px solid #e8edf2;
  background: #fff; color: #98a6b7; font-size: 14px; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
}
.topbar__logout:hover { color: #ff4d5e; border-color: #ffccd1; }
.tabsbar { height: 40px; background: #fff; border-bottom: 1px solid #e8edf2; display: flex; align-items: flex-end; padding: 0 16px; }
.tabsbar__tab { font-size: 12.5px; color: #6b7c93; background: #f4f7f9; border: 1px solid #e8edf2; border-bottom: none; border-radius: 6px 6px 0 0; padding: 7px 16px; }
.tabsbar__tab--on { color: #1668dc; background: #fff; font-weight: 600; }
.content { flex: 1; overflow: auto; padding: 14px; }
</style>
