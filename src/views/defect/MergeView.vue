<template>
  <div class="page">
    <AppCard flat>
      <div class="stat-grid stat-grid--4">
        <div class="stat-tile">
          <div class="stat-tile__label">合并组</div>
          <div class="stat-tile__value">{{ mergeGroups.length }}</div>
          <div class="stat-tile__sub">同机位·同部件·同类型重复告警收敛</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">收敛告警总数</div>
          <div class="stat-tile__value stat-tile__value--blue">{{ mergedTotal }}</div>
          <div class="stat-tile__sub">收敛前 {{ mergedTotal }} 条 → 事件 {{ mergeGroups.length }} 项</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">收敛率</div>
          <div class="stat-tile__value">{{ (100 - (mergeGroups.length / mergedTotal) * 100).toFixed(1) }}<em>%</em></div>
          <div class="stat-tile__sub">重复告警压缩比例</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">单组最多重复</div>
          <div class="stat-tile__value">{{ mergeGroups[0]?.mergeCount || 0 }}<em>次</em></div>
          <div class="stat-tile__sub">{{ mergeGroups[0]?.turbineCode }} {{ mergeGroups[0]?.type }}</div>
        </div>
      </div>
    </AppCard>

    <div class="filters">
      <label class="filters__item"><span>风场</span>
        <select v-model="farm"><option value="">全部</option><option v-for="x in farms" :key="x.id" :value="x.id">{{ x.name }}</option></select>
      </label>
      <label class="filters__item"><span>部件</span>
        <select v-model="part"><option value="">全部</option><option v-for="p in PARTS" :key="p" :value="p">{{ p }}</option></select>
      </label>
      <label class="filters__item"><span>同一机位最少重复</span>
        <select v-model.number="minCount"><option :value="2">≥ 2 次</option><option :value="3">≥ 3 次</option><option :value="4">≥ 4 次</option></select>
      </label>
      <span class="filters__spacer"></span>
      <span class="muted">共 {{ filtered.length }} 组</span>
      <button class="btn">手动触发合并任务</button>
    </div>

    <AppCard title="合并结果" extra="定时任务：每日 02:00 自动收敛">
      <table class="mt">
        <thead>
          <tr>
            <th style="width:70px">合并组</th>
            <th style="width:180px">机位 / 风场</th>
            <th style="width:64px">部件</th>
            <th style="width:150px">缺陷类型</th>
            <th style="width:72px">最高等级</th>
            <th style="width:90px">重复告警</th>
            <th style="width:130px">首次发现</th>
            <th style="width:130px">最近发现</th>
            <th>收敛规则</th>
            <th style="width:70px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="g in paged" :key="g.id" @click="open(g)">
            <td class="mono">{{ g.id }}</td>
            <td><b class="mono">{{ g.turbineCode }}</b><span class="muted" style="margin-left:6px">{{ g.farmName.replace('风电场', '') }}</span></td>
            <td>{{ g.part }}</td>
            <td>{{ g.type }}</td>
            <td><LevelTag :level="g.level" /></td>
            <td><b class="mono" style="color:#7c3aed">×{{ g.mergeCount }}</b></td>
            <td class="mono">{{ fmt(g.firstFound) }}</td>
            <td class="mono">{{ fmt(g.lastFound) }}</td>
            <td class="muted">{{ g.rule }}</td>
            <td><span class="link">明细</span></td>
          </tr>
          <tr v-if="!paged.length"><td colspan="10" class="empty-state">无匹配合并组</td></tr>
        </tbody>
      </table>
      <div class="mt__pager">
        <span>共 {{ filtered.length }} 组</span>
        <div class="mt__btns">
          <button class="btn btn--sm" :disabled="page <= 1" @click="page--">‹</button>
          <span class="mono" style="padding:0 6px">{{ page }} / {{ pageCount }}</span>
          <button class="btn btn--sm" :disabled="page >= pageCount" @click="page++">›</button>
        </div>
        <span>10 组/页</span>
      </div>
    </AppCard>

    <AppDrawer v-model="drawer" :title="`合并组 ${cur?.id || ''}`" :subtitle="cur ? `${cur.turbineCode} · ${cur.type} · 收敛 ${cur.mergeCount} 条告警` : ''" :width="760">
      <div v-if="cur" class="mg">
        <div class="sec-title">收敛规则</div>
        <p class="mg__rule">{{ cur.rule }}</p>
        <div class="sec-title" style="margin-top:14px">被收敛的告警（{{ cur.eventIds.length }} 条）</div>
        <table class="lut">
          <thead><tr><th style="width:110px">事件 ID</th><th style="width:110px">发现时间</th><th style="width:70px">等级</th><th>位置</th><th style="width:90px">状态</th><th style="width:60px"></th></tr></thead>
          <tbody>
            <tr v-for="e in curEvents" :key="e.id">
              <td class="mono">{{ e.id }}</td>
              <td class="mono">{{ fmt(e.foundAt) }}</td>
              <td><LevelTag :level="e.level" /></td>
              <td class="muted">{{ e.pos }}</td>
              <td>{{ e.status }}</td>
              <td>
                <span v-if="e.id === cur.eventId" class="tag" style="color:#1668dc;border-color:#c4dcf8;background:#eaf2fd">主记录</span>
                <span v-else class="link" @click="openDefect(e)">详情</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppDrawer>

    <AppDrawer v-model="defectDrawer" :title="curDefect ? `${curDefect.type} · ${curDefect.turbineCode}` : ''" subtitle="缺陷详情" :width="860">
      <DefectDetail :defect="curDefect" />
    </AppDrawer>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import AppCard from '../../components/AppCard.vue';
import AppDrawer from '../../components/AppDrawer.vue';
import DefectDetail from '../../components/DefectDetail.vue';
import LevelTag from '../../components/LevelTag.vue';
import { mergeGroups, PARTS, events } from '../../mock/defect.js';
import { farms } from '../../mock/farm.js';

const farm = ref('');
const part = ref('');
const minCount = ref(2);
const page = ref(1);
const pageSize = 10;
const drawer = ref(false);
const cur = ref(null);
const defectDrawer = ref(false);
const curDefect = ref(null);

const mergedTotal = computed(() => mergeGroups.reduce((s, g) => s + g.mergeCount, 0));
const filtered = computed(() => mergeGroups.filter((g) =>
  (!farm.value || g.farmId === farm.value) && (!part.value || g.part === part.value) && g.mergeCount >= minCount.value));
watch([farm, part, minCount], () => { page.value = 1; });
const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize)));
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize));
const curEvents = computed(() => (cur.value ? events.filter((e) => cur.value.eventIds.includes(e.id)) : []));

function fmt(d) {
  const x = new Date(d);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(x.getMonth() + 1)}-${p(x.getDate())} ${p(x.getHours())}:${p(x.getMinutes())}`;
}
function open(g) { cur.value = g; drawer.value = true; }
function openDefect(e) { curDefect.value = e; defectDrawer.value = true; }
</script>

<style scoped>
.mt { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.mt th { text-align: left; padding: 9px 10px; background: #f7f9fb; color: #6b7c93; font-weight: 500; border-bottom: 1px solid #eef2f5; }
.mt td { padding: 9px 10px; border-bottom: 1px solid #f2f5f8; color: #45566b; }
.mt tbody tr { cursor: pointer; }
.mt tbody tr:hover { background: #f7fafd; }
.mt__pager { display: flex; align-items: center; gap: 14px; margin-top: 12px; font-size: 12.5px; color: #6b7c93; }
.mt__btns { margin-left: auto; display: flex; align-items: center; }
.mono { font-variant-numeric: tabular-nums; }
.mg__rule { margin: 0 0 6px; font-size: 12.5px; color: #45566b; background: #f7fafc; border-radius: 8px; padding: 10px 12px; }
.lut { width: 100%; border-collapse: collapse; font-size: 12px; }
.lut th { text-align: left; color: #98a6b7; font-weight: 400; padding: 6px 8px; background: #f7f9fb; }
.lut td { padding: 7px 8px; border-bottom: 1px solid #f2f5f8; }
</style>
