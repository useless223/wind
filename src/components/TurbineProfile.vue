<template>
  <div v-if="p" class="tp" :class="`tp--${theme}`">
    <!-- 机组标题条 -->
    <div class="tp__head">
      <div class="tp__id">
        <b>{{ p.turbine.code }}</b>
        <span>{{ p.turbine.farmName }} · {{ p.turbine.model }}</span>
      </div>
      <span class="tp__status" :style="statusStyle">{{ statusLabel }}</span>
      <span v-if="health" class="tp__grade" :style="{ color: gradeMeta.color, borderColor: gradeMeta.color + '66', background: gradeMeta.color + '1a' }">
        健康度 {{ health.score }} · {{ health.grade }}
      </span>
    </div>

    <!-- 实时快照 -->
    <div class="tp__grid">
      <div><b>{{ snap.wind }}</b><span>风速 m/s</span></div>
      <div><b>{{ snap.power }}</b><span>有功 MW</span></div>
      <div><b>{{ snap.rpm }}</b><span>转速 rpm</span></div>
      <div><b :class="{ warn: openDefects > 3 }">{{ openDefects }}</b><span>在办缺陷</span></div>
      <div><b>{{ snap.todayGen }}</b><span>今日发电 万kWh</span></div>
      <div><b>{{ snap.availability }}</b><span>可用率 %</span></div>
    </div>

    <!-- 24h 遥测曲线 -->
    <div class="tp__sec">近 24 小时遥测（15 分钟粒度）</div>
    <div class="tp__chart"><Chart :option="seriesOption" /></div>

    <!-- 故障 / 缺陷因子 -->
    <div v-if="health && health.factors.length" class="tp__sec">评分影响因子</div>
    <div v-if="health && health.factors.length" class="tp__factors">
      <div v-for="f in health.factors" :key="f.name" class="tp__factor">
        <span class="tp__factor-name">{{ f.name }}</span>
        <span class="tp__factor-deduct">{{ f.deduct }}</span>
        <span class="tp__factor-detail">{{ f.detail }}</span>
      </div>
    </div>

    <!-- 档案 / 遥测明细 -->
    <div class="tp__sec">机组档案</div>
    <div class="tp__kv">
      <div v-for="d in archive" :key="d.k"><span>{{ d.k }}</span><b>{{ d.v }}</b></div>
    </div>

    <div class="tp__sec">实时遥测明细</div>
    <div class="tp__kv">
      <div v-for="d in telemetry" :key="d.k"><span>{{ d.k }}</span><b>{{ d.v }}</b></div>
    </div>

    <!-- 在办缺陷 -->
    <div class="tp__sec">
      缺陷事件 <em>共 {{ p.events.length }} 项，在办 {{ openDefects }} 项</em>
    </div>
    <DataTable
      :columns="eventColumns" :rows="p.events.slice(0, 8)" :total="p.events.length"
      :page="1" :page-size="8" :show-pager="p.events.length > 8" :theme="theme" clickable
      empty-text="该机位暂无缺陷记录"
      @row-click="(r) => $emit('open-defect', r)"
    >
      <template #cell-level="{ row }"><LevelTag :level="row.level" /></template>
      <template #cell-foundAt="{ row }">{{ fmt(row.foundAt) }}</template>
      <template #cell-status="{ row }">
        <span class="tp__tag" :style="tagStyle(row)">{{ row.overdue ? '超期' : row.status }}</span>
      </template>
      <template #cell-ops="{ row }"><span class="tp__link">查看 ›</span></template>
    </DataTable>

    <!-- 关联工单 -->
    <div class="tp__sec">
      关联检修工单 <em>共 {{ p.orders.length }} 单</em>
    </div>
    <DataTable
      :columns="orderColumns" :rows="p.orders.slice(0, 6)" :total="p.orders.length"
      :page="1" :page-size="6" :show-pager="p.orders.length > 6" :theme="theme" clickable
      empty-text="该机位暂无工单"
      @row-click="(r) => $emit('open-order', r)"
    >
      <template #cell-createdAt="{ row }">{{ fmt(row.createdAt) }}</template>
      <template #cell-status="{ row }">
        <span class="tp__tag" :style="tagStyle(row)">{{ row.overdue && row.status !== '已闭环' ? '超期' : row.status }}</span>
      </template>
      <template #cell-ops="{ row }"><span class="tp__link">查看 ›</span></template>
    </DataTable>

    <!-- 巡检记录 -->
    <div class="tp__sec">
      近期巡检记录 <em>近 30 天 {{ p.sorties.length }} 架次</em>
    </div>
    <ul class="tp__sorties">
      <li v-for="s in p.sorties.slice(0, 5)" :key="s.id">
        <span class="mono">{{ fmt(s.at) }}</span>
        <span>{{ s.routeName }}</span>
        <span class="mono">{{ s.droneId }}</span>
        <span>{{ s.pilot }}</span>
        <span class="mono">{{ s.photos }} 张</span>
        <span class="mono">{{ s.minutes }} min</span>
      </li>
      <li v-if="!p.sorties.length" class="tp__empty">该机位近 30 天无巡检架次</li>
    </ul>
  </div>
  <div v-else class="tp__empty">未找到该机位档案</div>
</template>

<script setup>
import { computed } from 'vue';
import Chart from '../screen/Chart.vue';
import DataTable from './DataTable.vue';
import LevelTag from './LevelTag.vue';
import { turbineProfile } from '../mock/data.js';
import { turbineSeries } from '../mock/scada.js';
import { healthOf, GRADE_META } from '../mock/analysis.js';
import { statusMeta } from '../mock/farm.js';

const props = defineProps({
  turbineId: { type: String, required: true },
  theme: { type: String, default: 'light' },
});
defineEmits(['open-defect', 'open-order']);

const p = computed(() => turbineProfile(props.turbineId));
const snap = computed(() => p.value?.turbine || {});
const raw = computed(() => (p.value ? p.value.turbine : null));
const health = computed(() => (raw.value ? healthOf(raw.value) : null));
const openDefects = computed(() => (p.value ? p.value.events.filter((e) => e.status !== '已闭环').length : 0));
const statusLabel = computed(() => statusMeta[snap.value.status]?.label || '—');
const statusStyle = computed(() => {
  const c = statusMeta[snap.value.status]?.color || '#98a6b7';
  return { color: c, borderColor: c + '66', background: c + '1a' };
});
const gradeMeta = computed(() => GRADE_META[health.value?.grade] || GRADE_META.良);

const archive = computed(() => {
  const t = snap.value;
  return [
    { k: '机组编号', v: t.id },
    { k: '厂商', v: t.vendor },
    { k: '机型', v: t.model },
    { k: '额定容量', v: `${t.rated} MW` },
    { k: '叶轮直径', v: `${t.rotor} m` },
    { k: '轮毂高度', v: `${t.hub} m` },
    { k: '发电机', v: t.gen },
    { k: '集电线路', v: t.feeder },
    { k: '投产时间', v: t.commissioned },
    { k: '序列号', v: t.serial },
    { k: '经纬度', v: `${t.lng}, ${t.lat}` },
    { k: '设计年利用小时', v: `${t.designHours} h` },
  ];
});

const telemetry = computed(() => {
  const t = snap.value;
  return [
    { k: '齿轮箱油温', v: `${t.gearboxTemp} ℃` },
    { k: '轴承温度', v: `${t.bearingTemp} ℃` },
    { k: '轴承振动', v: `${t.vib} mm/s` },
    { k: '桨距角', v: `${t.pitch} °` },
    { k: '偏航角度', v: `${t.yaw} °` },
    { k: '轮毂风速', v: `${t.wind} m/s` },
    { k: '有功功率', v: `${t.power} MW` },
    { k: '机组状态', v: t.running ? '并网运行' : statusLabel.value },
  ];
});

const eventColumns = [
  { key: 'code', title: '缺陷编号', width: 140, mono: true },
  { key: 'part', title: '部件', width: 56 },
  { key: 'type', title: '缺陷类型', width: 130 },
  { key: 'level', title: '等级', width: 68 },
  { key: 'foundAt', title: '发现时间', width: 108, mono: true },
  { key: 'status', title: '状态', width: 78 },
  { key: 'ops', title: '', width: 70 },
];
const orderColumns = [
  { key: 'code', title: '工单号', width: 150, mono: true },
  { key: 'category', title: '类别', width: 88 },
  { key: 'type', title: '作业内容', width: 140 },
  { key: 'team', title: '班组', width: 110 },
  { key: 'createdAt', title: '创建', width: 106, mono: true },
  { key: 'status', title: '状态', width: 78 },
  { key: 'ops', title: '', width: 70 },
];

const seriesOption = computed(() => {
  const list = raw.value ? turbineSeries(raw.value, { hours: 24, stepMin: 15 }) : [];
  const x = list.map((d) => `${String(d.t.getHours()).padStart(2, '0')}:${String(d.t.getMinutes()).padStart(2, '0')}`);
  const dark = props.theme === 'dark';
  const axis = dark ? '#6fa9c4' : '#98a6b7';
  const line = dark ? 'rgba(53,224,230,0.12)' : '#eef2f5';
  return {
    grid: { left: 44, right: 44, top: 22, bottom: 24 },
    tooltip: { trigger: 'axis' },
    legend: {
      top: 0, right: 0, itemWidth: 12, itemHeight: 8,
      textStyle: { color: axis, fontSize: 11 }, data: ['风速 m/s', '有功 MW'],
    },
    xAxis: {
      type: 'category', data: x, boundaryGap: false,
      axisLabel: { color: axis, fontSize: 10, interval: 7 },
      axisLine: { lineStyle: { color: line } }, axisTick: { show: false },
    },
    yAxis: [
      { type: 'value', name: 'm/s', nameTextStyle: { color: axis, fontSize: 10 }, splitLine: { lineStyle: { color: line } }, axisLabel: { color: axis, fontSize: 10 } },
      { type: 'value', name: 'MW', nameTextStyle: { color: axis, fontSize: 10 }, splitLine: { show: false }, axisLabel: { color: axis, fontSize: 10 } },
    ],
    series: [
      {
        name: '风速 m/s', type: 'line', smooth: true, symbol: 'none',
        data: list.map((d) => d.wind),
        lineStyle: { color: '#35c6de', width: 1.6 },
        areaStyle: { color: 'rgba(53,198,222,0.12)' },
      },
      {
        name: '有功 MW', type: 'line', smooth: true, symbol: 'none', yAxisIndex: 1,
        data: list.map((d) => d.power),
        lineStyle: { color: '#f59e0b', width: 1.8 },
      },
    ],
  };
});

function fmt(d) {
  const x = new Date(d);
  const p2 = (n) => String(n).padStart(2, '0');
  return `${p2(x.getMonth() + 1)}-${p2(x.getDate())} ${p2(x.getHours())}:${p2(x.getMinutes())}`;
}
function tagStyle(row) {
  const label = row.overdue ? '超期' : row.status;
  const c = {
    待派单: '#f59e0b', 已派单: '#1668dc', 执行中: '#7c3aed', 待验收: '#0d9488', 已闭环: '#98a6b7',
    超期: '#ff4d5e',
  }[label] || '#98a6b7';
  return { color: c, borderColor: c + '55', background: c + '14' };
}
</script>

<style scoped>
.tp { font-size: 12.5px; color: #45566b; }
.tp__head { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
.tp__id b { font-size: 20px; color: #1f2d3d; margin-right: 8px; }
.tp__id span { font-size: 12px; color: #98a6b7; }
.tp__status { font-size: 11.5px; padding: 2px 10px; border: 1px solid; border-radius: 10px; }
.tp__grade { margin-left: auto; font-size: 11.5px; padding: 2px 10px; border: 1px solid; border-radius: 10px; }

.tp__grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; }
.tp__grid > div { background: #f7fafc; border-radius: 8px; padding: 10px; text-align: center; }
.tp__grid b { display: block; font-size: 19px; color: #1f2d3d; font-family: 'DIN Alternate', 'Bahnschrift', sans-serif; }
.tp__grid b.warn { color: #f59e0b; }
.tp__grid span { font-size: 11px; color: #98a6b7; }

.tp__sec { font-size: 13px; font-weight: 600; color: #1f2d3d; margin: 16px 0 8px; display: flex; align-items: center; gap: 8px; }
.tp__sec::before { content: ''; width: 3px; height: 12px; border-radius: 2px; background: linear-gradient(180deg, #1668dc, #35c6de); }
.tp__sec em { font-style: normal; font-size: 11.5px; color: #98a6b7; font-weight: 400; }
.tp__chart { height: 190px; }

.tp__factors { display: flex; flex-direction: column; gap: 6px; }
.tp__factor { display: flex; align-items: center; gap: 10px; background: #f7fafc; border-radius: 6px; padding: 6px 10px; }
.tp__factor-name { width: 90px; color: #6b7c93; }
.tp__factor-deduct { width: 48px; color: #ff4d5e; font-variant-numeric: tabular-nums; }
.tp__factor-detail { color: #98a6b7; flex: 1; }

.tp__kv { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0 16px; }
.tp__kv > div { display: flex; gap: 8px; padding: 6px 0; border-bottom: 1px solid #f5f8fa; }
.tp__kv span { flex: none; width: 96px; color: #98a6b7; }
.tp__kv b { color: #1f2d3d; font-weight: 500; }

.tp__tag { display: inline-block; padding: 1px 8px; border-radius: 10px; border: 1px solid; font-size: 11.5px; }
.tp__link { color: #1668dc; }
.tp__sorties { list-style: none; margin: 0; padding: 0; }
.tp__sorties li {
  display: grid; grid-template-columns: 110px 1fr 90px 80px 74px 74px;
  gap: 8px; padding: 7px 0; border-bottom: 1px solid #f5f8fa; color: #45566b;
}
.tp__empty { color: #98a6b7; text-align: center; padding: 18px 0; grid-template-columns: 1fr !important; }

/* 深色（驾驶舱浮层） */
.tp--dark { color: #c4e6f5; }
.tp--dark .tp__id b { color: #acf1ff; }
.tp--dark .tp__id span { color: #6fa9c4; }
.tp--dark .tp__grid > div { background: rgba(53, 224, 230, 0.06); }
.tp--dark .tp__grid b { color: #acf1ff; }
.tp--dark .tp__grid span { color: #6fa9c4; }
.tp--dark .tp__sec { color: #d8f6ff; }
.tp--dark .tp__sec em { color: #6fa9c4; }
.tp--dark .tp__factor { background: rgba(53, 224, 230, 0.05); }
.tp--dark .tp__factor-name { color: #6fa9c4; }
.tp--dark .tp__factor-detail { color: #5f8ca6; }
.tp--dark .tp__kv > div { border-bottom-color: rgba(53, 224, 230, 0.12); }
.tp--dark .tp__kv span { color: #6fa9c4; }
.tp--dark .tp__kv b { color: #c4e6f5; }
.tp--dark .tp__sorties li { border-bottom-color: rgba(53, 224, 230, 0.12); color: #9fd8ec; }
.tp--dark .tp__link { color: #35e0e6; }
</style>
