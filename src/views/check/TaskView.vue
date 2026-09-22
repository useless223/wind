<template>
  <div class="page">
    <AppCard flat>
      <div class="stat-grid stat-grid--5">
        <div class="stat-tile">
          <div class="stat-tile__label">本月任务</div>
          <div class="stat-tile__value">{{ tasks.length }}</div>
          <div class="stat-tile__sub">按「风场 × 批次」组织</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">已完成</div>
          <div class="stat-tile__value stat-tile__value--green">{{ doneCount }}</div>
          <div class="stat-tile__sub">执行中 {{ doingCount }} · 未开始 {{ todoCount }}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">计划机位</div>
          <div class="stat-tile__value">{{ sum(tasks, 'planned') }}</div>
          <div class="stat-tile__sub">实际完成 {{ sum(tasks, 'done') }} 台</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">任务完成率</div>
          <div class="stat-tile__value">{{ ((sum(tasks, 'done') / sum(tasks, 'planned')) * 100).toFixed(1) }}<em>%</em></div>
          <div class="stat-tile__sub">全部批次加权</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">累计飞行</div>
          <div class="stat-tile__value">{{ (sum(tasks, 'minutes') / 60).toFixed(1) }}<em>h</em></div>
          <div class="stat-tile__sub">影像 {{ sum(tasks, 'photos').toLocaleString() }} 张</div>
        </div>
      </div>
    </AppCard>

    <div class="filters">
      <label class="filters__item"><span>风场</span>
        <select v-model="farm"><option value="">全部</option><option v-for="x in farms" :key="x.id" :value="x.id">{{ x.name }}</option></select>
      </label>
      <label class="filters__item"><span>状态</span>
        <select v-model="status"><option value="">全部</option><option v-for="s in ['已完成','执行中','未开始']" :key="s" :value="s">{{ s }}</option></select>
      </label>
      <label class="filters__item"><span>班组</span>
        <select v-model="team"><option value="">全部</option><option v-for="t in teams" :key="t" :value="t">{{ t }}</option></select>
      </label>
      <button class="btn" @click="farm = ''; status = ''; team = ''">重置</button>
      <span class="filters__spacer"></span>
      <span class="muted">共 {{ filtered.length }} 个任务</span>
      <button class="btn btn--primary">＋ 下发任务</button>
    </div>

    <AppCard title="巡检任务" extra="任务下挂飞行架次，架次采集影像进入缺陷识别流程">
      <table class="tt">
        <thead>
          <tr>
            <th style="width:90px">任务号</th>
            <th style="width:190px">任务名称</th>
            <th style="width:140px">风场</th>
            <th style="width:130px">航线</th>
            <th style="width:130px">班组 / 设备</th>
            <th style="width:180px">执行期</th>
            <th style="width:80px">机位</th>
            <th style="width:70px">架次</th>
            <th style="width:80px">影像</th>
            <th style="width:170px">完成率</th>
            <th style="width:80px">状态</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="t in filtered" :key="t.id" @click="open(t)">
            <td class="mono">{{ t.code }}</td>
            <td><b>{{ t.name }}</b></td>
            <td>{{ t.farmName }}</td>
            <td>{{ t.routeName }}</td>
            <td>{{ t.team }}<div class="muted" style="font-size:11.5px">{{ t.droneId }}</div></td>
            <td class="mono muted">{{ t.start }} ~ {{ t.end }}</td>
            <td class="mono">{{ t.done }}/{{ t.planned }}</td>
            <td class="mono">{{ t.sorties }}</td>
            <td class="mono">{{ t.photos }}</td>
            <td>
              <div class="prog">
                <div class="prog__bar"><i :style="{ width: rate(t) + '%' }"></i></div>
                <span class="mono">{{ rate(t) }}%</span>
              </div>
            </td>
            <td><span class="tag" :style="statusStyle(t.status)">{{ t.status }}</span></td>
          </tr>
          <tr v-if="!filtered.length"><td colspan="11" class="empty-state">无匹配任务</td></tr>
        </tbody>
      </table>
    </AppCard>

    <AppDrawer v-model="drawer" :title="cur?.name || ''" :subtitle="cur ? `${cur.code} · ${cur.routeName} · ${cur.team}` : ''" :width="860">
      <template v-if="cur">
        <div class="stat-grid stat-grid--4" style="margin-bottom:14px">
          <div class="stat-tile"><div class="stat-tile__label">计划机位</div><div class="stat-tile__value">{{ cur.planned }}<em>台</em></div></div>
          <div class="stat-tile"><div class="stat-tile__label">已完成</div><div class="stat-tile__value stat-tile__value--blue">{{ cur.done }}<em>台</em></div></div>
          <div class="stat-tile"><div class="stat-tile__label">飞行架次</div><div class="stat-tile__value">{{ cur.sorties }}<em>次</em></div></div>
          <div class="stat-tile"><div class="stat-tile__label">累计飞行</div><div class="stat-tile__value">{{ (cur.minutes / 60).toFixed(1) }}<em>h</em></div></div>
        </div>
        <div class="sec-title">任务信息</div>
        <dl class="kv kv--3">
          <div><dt>任务号</dt><dd class="mono">{{ cur.code }}</dd></div>
          <div><dt>风场</dt><dd>{{ cur.farmName }}</dd></div>
          <div><dt>航线模板</dt><dd>{{ cur.routeName }}</dd></div>
          <div><dt>执行班组</dt><dd>{{ cur.team }}</dd></div>
          <div><dt>执飞设备</dt><dd>{{ cur.droneId }}</dd></div>
          <div><dt>执行期</dt><dd class="mono">{{ cur.start }} ~ {{ cur.end }}</dd></div>
          <div><dt>采集影像</dt><dd class="mono">{{ cur.photos }} 张</dd></div>
          <div><dt>累计时长</dt><dd class="mono">{{ cur.minutes }} min</dd></div>
          <div><dt>状态</dt><dd>{{ cur.status }}</dd></div>
        </dl>
        <div class="sec-title" style="margin-top:16px">架次明细</div>
        <table class="lut">
          <thead><tr><th style="width:110px">架次号</th><th style="width:64px">机位</th><th style="width:110px">航线</th><th style="width:70px">设备</th><th style="width:64px">飞手</th><th style="width:116px">起飞时间</th><th style="width:70px">时长</th><th style="width:56px">风速</th><th style="width:56px">影像</th></tr></thead>
          <tbody>
            <tr v-for="s in curSorties" :key="s.id">
              <td class="mono">{{ s.id }}</td>
              <td class="mono">{{ s.turbineCode }}</td>
              <td>{{ s.routeName }}</td>
              <td>{{ s.droneId }}</td>
              <td>{{ s.pilot }}</td>
              <td class="mono">{{ fmt(s.at) }}</td>
              <td class="mono">{{ s.minutes }} min</td>
              <td class="mono">{{ s.windAtFly }} m/s</td>
              <td class="mono">{{ s.photos }}</td>
            </tr>
          </tbody>
        </table>
      </template>
    </AppDrawer>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import AppCard from '../../components/AppCard.vue';
import AppDrawer from '../../components/AppDrawer.vue';
import { tasks, sorties } from '../../mock/patrol.js';
import { farms } from '../../mock/farm.js';

const farm = ref('');
const status = ref('');
const team = ref('');
const drawer = ref(false);
const cur = ref(null);

const teams = [...new Set(tasks.map((t) => t.team))];
const doneCount = computed(() => tasks.filter((t) => t.status === '已完成').length);
const doingCount = computed(() => tasks.filter((t) => t.status === '执行中').length);
const todoCount = computed(() => tasks.filter((t) => t.status === '未开始').length);
const filtered = computed(() => tasks.filter((t) =>
  (!farm.value || t.farmId === farm.value) && (!status.value || t.status === status.value) && (!team.value || t.team === team.value)));

const curSorties = computed(() => {
  if (!cur.value) return [];
  const s = new Date(cur.value.start).getTime();
  const e = new Date(cur.value.end).getTime() + 86400000;
  return sorties.filter((x) => x.farmId === cur.value.farmId && new Date(x.at).getTime() >= s && new Date(x.at).getTime() <= e);
});

function sum(list, key) { return list.reduce((s, x) => s + (x[key] || 0), 0); }
function rate(t) { return t.planned ? Math.min(100, Math.round((t.done / t.planned) * 100)) : 0; }
function fmt(d) {
  const x = new Date(d);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(x.getMonth() + 1)}-${p(x.getDate())} ${p(x.getHours())}:${p(x.getMinutes())}`;
}
function statusStyle(s) {
  const c = { 已完成: '#16a34a', 执行中: '#1668dc', 未开始: '#98a6b7' }[s] || '#98a6b7';
  return { color: c, borderColor: c + '55', background: c + '14' };
}
function open(t) { cur.value = t; drawer.value = true; }
</script>

<style scoped>
.tt { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.tt th { text-align: left; padding: 9px 10px; background: #f7f9fb; color: #6b7c93; font-weight: 500; border-bottom: 1px solid #eef2f5; }
.tt td { padding: 9px 10px; border-bottom: 1px solid #f2f5f8; color: #45566b; }
.tt tbody tr { cursor: pointer; }
.tt tbody tr:hover { background: #f7fafd; }
.prog { display: flex; align-items: center; gap: 8px; }
.prog__bar { flex: 1; height: 7px; border-radius: 4px; background: #eef2f5; overflow: hidden; }
.prog__bar i { display: block; height: 100%; background: linear-gradient(90deg, #1668dc, #35c6de); }
.mono { font-variant-numeric: tabular-nums; }
.lut { width: 100%; border-collapse: collapse; font-size: 12px; }
.lut th { text-align: left; color: #98a6b7; font-weight: 400; padding: 6px 8px; background: #f7f9fb; }
.lut td { padding: 7px 8px; border-bottom: 1px solid #f2f5f8; color: #45566b; }
</style>
