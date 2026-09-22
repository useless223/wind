<template>
  <div class="page">
    <AppCard title="航线模板" extra="叶片 / 塔筒 / 机舱 / 场区四类标准作业航线">
      <div class="tpl">
        <div v-for="t in ROUTE_TEMPLATES" :key="t.id" class="tpl__card">
          <div class="tpl__head">
            <b>{{ t.name }}</b>
            <span class="tag" style="color:#1668dc;border-color:#c4dcf8;background:#eaf2fd">{{ t.object }}</span>
          </div>
          <p class="tpl__desc">{{ t.desc }}</p>
          <dl class="tpl__kv">
            <div><dt>覆盖范围</dt><dd>{{ t.partScope }}</dd></div>
            <div><dt>单机时长</dt><dd class="mono">{{ t.minutes[0] }}~{{ t.minutes[1] }} min</dd></div>
            <div><dt>单机影像</dt><dd class="mono">{{ t.photos[0] }}~{{ t.photos[1] }} 张</dd></div>
            <div><dt>飞行高度</dt><dd>{{ t.altitude }}</dd></div>
            <div><dt>识别模型</dt><dd>{{ t.model }}</dd></div>
            <div><dt>模板编号</dt><dd class="mono">{{ t.id }}</dd></div>
          </dl>
        </div>
      </div>
    </AppCard>

    <div class="filters">
      <label class="filters__item"><span>风场</span>
        <select v-model="farm"><option value="">全部</option><option v-for="x in farms" :key="x.id" :value="x.id">{{ x.name }}</option></select>
      </label>
      <label class="filters__item"><span>周期</span>
        <select v-model="cycle"><option value="">全部</option><option>每月</option><option>每季度</option></select>
      </label>
      <label class="filters__item"><span>状态</span>
        <select v-model="status"><option value="">全部</option><option>进行中</option><option>已完成</option></select>
      </label>
      <button class="btn" @click="farm = ''; cycle = ''; status = ''">重置</button>
      <span class="filters__spacer"></span>
      <span class="muted">共 {{ filtered.length }} 个计划</span>
      <button class="btn btn--primary">＋ 新建巡检计划</button>
    </div>

    <AppCard title="巡检计划" extra="周期计划按航线模板自动生成任务与排班">
      <table class="pt">
        <thead>
          <tr>
            <th style="width:80px">计划编号</th>
            <th style="width:220px">计划名称</th>
            <th style="width:150px">风场</th>
            <th style="width:130px">航线</th>
            <th style="width:64px">周期</th>
            <th style="width:72px">范围</th>
            <th style="width:180px">执行期</th>
            <th style="width:120px">班组 / 设备</th>
            <th style="width:170px">进度</th>
            <th style="width:80px">状态</th>
            <th style="width:70px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in filtered" :key="p.id" @click="open(p)">
            <td class="mono">{{ p.id }}</td>
            <td><b>{{ p.name }}</b><div class="muted mono" style="font-size:11.5px">{{ p.code }}</div></td>
            <td>{{ p.farmName }}</td>
            <td>{{ p.routeName }}</td>
            <td>{{ p.cycle }}</td>
            <td class="mono">{{ p.done }}/{{ p.scope }}</td>
            <td class="mono muted">{{ p.start }} ~ {{ p.end }}</td>
            <td>{{ p.team }}<div class="muted" style="font-size:11.5px">{{ p.droneId }}</div></td>
            <td>
              <div class="prog">
                <div class="prog__bar"><i :style="{ width: Math.min(100, p.progress) + '%' }"></i></div>
                <span class="mono">{{ p.progress }}%</span>
              </div>
            </td>
            <td><span class="tag" :style="statusStyle(p.status)">{{ p.status }}</span></td>
            <td><span class="link">详情</span></td>
          </tr>
          <tr v-if="!filtered.length"><td colspan="11" class="empty-state">无匹配计划</td></tr>
        </tbody>
      </table>
    </AppCard>

    <AppDrawer v-model="drawer" :title="cur?.name || ''" :subtitle="cur ? `${cur.code} · ${cur.routeName} · ${cur.cycle}` : ''" :width="820">
      <template v-if="cur">
        <div class="stat-grid stat-grid--4" style="margin-bottom:14px">
          <div class="stat-tile"><div class="stat-tile__label">计划范围</div><div class="stat-tile__value">{{ cur.scope }}<em>台</em></div></div>
          <div class="stat-tile"><div class="stat-tile__label">已完成</div><div class="stat-tile__value stat-tile__value--blue">{{ cur.done }}<em>台</em></div></div>
          <div class="stat-tile"><div class="stat-tile__label">执行架次</div><div class="stat-tile__value">{{ curSorties.length }}<em>次</em></div></div>
          <div class="stat-tile"><div class="stat-tile__label">影像产出</div><div class="stat-tile__value">{{ curPhotos }}<em>张</em></div></div>
        </div>

        <div class="sec-title">计划信息</div>
        <dl class="kv kv--3">
          <div><dt>计划编号</dt><dd class="mono">{{ cur.id }}</dd></div>
          <div><dt>计划任务号</dt><dd class="mono">{{ cur.code }}</dd></div>
          <div><dt>风场</dt><dd>{{ cur.farmName }}</dd></div>
          <div><dt>航线模板</dt><dd>{{ cur.routeName }}（{{ cur.routeId }}）</dd></div>
          <div><dt>巡检周期</dt><dd>{{ cur.cycle }}</dd></div>
          <div><dt>执行班组</dt><dd>{{ cur.team }}</dd></div>
          <div><dt>执飞设备</dt><dd>{{ cur.droneId }}</dd></div>
          <div><dt>执行期</dt><dd class="mono">{{ cur.start }} ~ {{ cur.end }}</dd></div>
          <div><dt>当前状态</dt><dd>{{ cur.status }}</dd></div>
        </dl>

        <div class="sec-title" style="margin-top:16px">关联巡检任务</div>
        <table class="lut">
          <thead><tr><th style="width:90px">任务号</th><th>名称</th><th style="width:110px">航线</th><th style="width:80px">架次</th><th style="width:90px">影像</th><th style="width:90px">状态</th></tr></thead>
          <tbody>
            <tr v-for="t in curTasks" :key="t.id">
              <td class="mono">{{ t.code }}</td>
              <td>{{ t.name }}</td>
              <td>{{ t.routeName }}</td>
              <td class="mono">{{ t.sorties }}</td>
              <td class="mono">{{ t.photos }}</td>
              <td>{{ t.status }}</td>
            </tr>
            <tr v-if="!curTasks.length"><td colspan="6" class="empty-state">暂无关联任务</td></tr>
          </tbody>
        </table>

        <div class="sec-title" style="margin-top:16px">近期执行架次</div>
        <table class="lut">
          <thead><tr><th style="width:110px">架次号</th><th style="width:64px">机位</th><th style="width:120px">航线</th><th style="width:70px">设备</th><th style="width:64px">飞手</th><th style="width:116px">起飞时间</th><th style="width:70px">时长</th><th style="width:64px">影像</th></tr></thead>
          <tbody>
            <tr v-for="s in curSorties.slice(0, 12)" :key="s.id">
              <td class="mono">{{ s.id }}</td>
              <td class="mono">{{ s.turbineCode }}</td>
              <td>{{ s.routeName }}</td>
              <td>{{ s.droneId }}</td>
              <td>{{ s.pilot }}</td>
              <td class="mono">{{ s.atText }}</td>
              <td class="mono">{{ s.minutes }} min</td>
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
import { plans, tasks, sorties, ROUTE_TEMPLATES } from '../../mock/patrol.js';
import { farms } from '../../mock/farm.js';

const farm = ref('');
const cycle = ref('');
const status = ref('');
const drawer = ref(false);
const cur = ref(null);

const filtered = computed(() => plans.filter((p) =>
  (!farm.value || p.farmId === farm.value) && (!cycle.value || p.cycle === cycle.value) && (!status.value || p.status === status.value)));

const curSorties = computed(() => (cur.value
  ? sorties.filter((s) => s.farmId === cur.value.farmId).slice(-24).reverse().map((s) => ({
    ...s, atText: fmt(s.at),
  }))
  : []));
const curTasks = computed(() => (cur.value ? tasks.filter((t) => t.farmId === cur.value.farmId) : []));
const curPhotos = computed(() => curSorties.value.reduce((s, x) => s + x.photos, 0));

function fmt(d) {
  const x = new Date(d);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(x.getMonth() + 1)}-${p(x.getDate())} ${p(x.getHours())}:${p(x.getMinutes())}`;
}
function statusStyle(s) {
  const c = { 进行中: '#1668dc', 已完成: '#16a34a', 未开始: '#98a6b7' }[s] || '#98a6b7';
  return { color: c, borderColor: c + '55', background: c + '14' };
}
function open(p) { cur.value = p; drawer.value = true; }
</script>

<style scoped>
.tpl { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
.tpl__card { border: 1px solid #eef2f5; border-radius: 10px; padding: 12px 14px; background: #fbfdfe; }
.tpl__head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.tpl__head b { font-size: 13.5px; color: #1f2d3d; }
.tpl__desc { margin: 0 0 10px; font-size: 12px; color: #6b7c93; line-height: 1.7; min-height: 40px; }
.tpl__kv { margin: 0; display: flex; flex-direction: column; gap: 4px; }
.tpl__kv > div { display: flex; gap: 8px; font-size: 12px; }
.tpl__kv dt { flex: none; width: 62px; color: #98a6b7; margin: 0; }
.tpl__kv dd { margin: 0; color: #45566b; }

.pt { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.pt th { text-align: left; padding: 9px 10px; background: #f7f9fb; color: #6b7c93; font-weight: 500; border-bottom: 1px solid #eef2f5; }
.pt td { padding: 9px 10px; border-bottom: 1px solid #f2f5f8; color: #45566b; }
.pt tbody tr { cursor: pointer; }
.pt tbody tr:hover { background: #f7fafd; }
.prog { display: flex; align-items: center; gap: 8px; }
.prog__bar { flex: 1; height: 7px; border-radius: 4px; background: #eef2f5; overflow: hidden; }
.prog__bar i { display: block; height: 100%; background: linear-gradient(90deg, #1668dc, #35c6de); }
.mono { font-variant-numeric: tabular-nums; }

.lut { width: 100%; border-collapse: collapse; font-size: 12px; }
.lut th { text-align: left; color: #98a6b7; font-weight: 400; padding: 6px 8px; background: #f7f9fb; }
.lut td { padding: 7px 8px; border-bottom: 1px solid #f2f5f8; color: #45566b; }
@media (max-width: 1400px) { .tpl { grid-template-columns: repeat(2, 1fr); } }
</style>
