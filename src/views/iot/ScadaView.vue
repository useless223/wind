<template>
  <div class="page">
    <!-- 汇总 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">测点总数</div>
          <div class="stat-tile__value">{{ allTurbines.length * POINTS_PER_UNIT }}<em>点</em></div>
          <div class="stat-tile__sub">{{ allTurbines.length }} 台 × {{ POINTS_PER_UNIT }} 点/台</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">实时总出力</div>
          <div class="stat-tile__value stat-tile__value--blue">{{ rt.power }}<em>MW</em></div>
          <div class="stat-tile__sub">负荷率 {{ rt.loadRate }}%</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">平均风速</div>
          <div class="stat-tile__value">{{ rt.wind }}<em>m/s</em></div>
          <div class="stat-tile__sub">集群轮毂高度加权</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">年利用小时（设计）</div>
          <div class="stat-tile__value">{{ cluster.avgDesignHours }}<em>h</em></div>
          <div class="stat-tile__sub">年设计发电量 {{ cluster.designGen }} 万kWh</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">采集周期</div>
          <div class="stat-tile__value">5<em>分钟</em></div>
          <div class="stat-tile__sub">归档周期 1 分钟，实时推送</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">数据完整率</div>
          <div class="stat-tile__value stat-tile__value--green">{{ integrity }}<em>%</em></div>
          <div class="stat-tile__sub">近 7 天有效数据点占比</div>
        </div>
      </div>
    </AppCard>

    <!-- 曲线区 -->
    <div class="cols cols--1-2">
      <AppCard :title="scopeName + ' 有功功率'" :extra="`近 ${hours} 小时 · ${stepMin} 分钟粒度`">
        <template #actions>
          <select v-model.number="hours" class="mini">
            <option :value="24">近 24 小时</option>
            <option :value="48">近 48 小时</option>
            <option :value="168">近 7 天</option>
          </select>
        </template>
        <div class="chart-box chart-box--sm"><Chart :option="powerOption" /></div>
      </AppCard>

      <AppCard title="场址风速频率分布" :extra="`Weibull 拟合 · k=${weibull.k}, c=${weibull.c} m/s`">
        <div class="chart-box chart-box--sm"><Chart :option="windOption" /></div>
      </AppCard>
    </div>

    <!-- 场站实时汇总 -->
    <AppCard title="各风场实时出力" extra="集群汇总 · 5 分钟刷新">
      <DataTable :columns="farmColumns" :rows="perFarm" :total="perFarm.length" :page="1" :page-size="10" :show-pager="false">
        <template #cell-farmName="{ row }"><b>{{ row.farmName }}</b></template>
        <template #cell-loadRate="{ row }">
          <div class="bar"><i :style="{ width: Math.min(100, row.loadRate) + '%' }"></i><span>{{ row.loadRate }}%</span></div>
        </template>
        <template #cell-power="{ row }">{{ row.power }} MW</template>
      </DataTable>
    </AppCard>

    <!-- 遥测点表 -->
    <AppCard title="机组遥测点实时值" :extra="`共 ${filtered.length} 条`">
      <div class="filters filters--inline">
        <label class="filters__item"><span>风场</span>
          <select v-model="f.farm">
            <option value="ALL">全集群合计</option>
            <option v-for="x in farms" :key="x.id" :value="x.id">{{ x.name }}</option>
          </select>
        </label>
        <label class="filters__item"><span>机组状态</span>
          <select v-model="f.status">
            <option value="">全部</option>
            <option v-for="(m, k) in statusMeta" :key="k" :value="k">{{ m.label }}</option>
          </select>
        </label>
        <label class="filters__item"><span>机位</span>
          <input v-model.trim="f.kw" placeholder="如 F12" style="width:120px" />
        </label>
        <label class="filters__item">
          <input v-model="onlyAbnormal" type="checkbox" style="height:auto" />
          <span>仅看异常测点（油温 &gt; 72 ℃ 或振动 &gt; 2.8 mm/s）</span>
        </label>
        <span class="filters__spacer"></span>
        <button class="btn btn--sm" @click="exportCsv">导出 CSV（演示）</button>
      </div>
      <DataTable
        :columns="pointColumns" :rows="paged" :total="filtered.length" :page="page" :page-size="pageSize"
        @update:page="page = $event"
      >
        <template #cell-turbine="{ row }"><b class="mono">{{ row.code }}</b> <span class="muted">{{ row.short }}</span></template>
        <template #cell-status="{ row }"><span class="dot" :style="{ background: row.color }"></span>{{ row.statusLabel }}</template>
        <template #cell-temp="{ row }" class="mono">
          <span :class="{ bad: row.temp > 72 }">{{ row.temp }}</span>
        </template>
        <template #cell-vib="{ row }">
          <span :class="{ bad: row.vib > 4.5, warn: row.vib > 2.8 && row.vib <= 4.5 }">{{ row.vib }}</span>
        </template>
      </DataTable>
    </AppCard>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import AppCard from '../../components/AppCard.vue';
import DataTable from '../../components/DataTable.vue';
import Chart from '../../screen/Chart.vue';
import { allTurbines, farms, farmById, statusMeta, clusterSummary } from '../../mock/data.js';
import { farmPowerSeries, windHistogram, clusterRealtime, turbineSnapshot } from '../../mock/scada.js';

const cluster = clusterSummary;
const hours = ref(24);
const stepMin = computed(() => (hours.value > 48 ? 30 : 15));
const f = ref({ farm: 'ALL', status: '', kw: '' });
const onlyAbnormal = ref(false);

const POINTS_PER_UNIT = 10;

/** 当前曲线口径：ZB1~CB1 为单场，ALL 为集群合计 */
const scopeName = computed(() => (f.value.farm === 'ALL' ? '集群合计' : farmById[f.value.farm].name));
const weibull = computed(() => (f.value.farm === 'ALL'
  ? { k: 2.0, c: 8.1 }
  : farmById[f.value.farm].weibull));

/** 单场功率曲线 / 全集群按时间点求和 */
const powerSeries = computed(() => {
  if (f.value.farm !== 'ALL') return farmPowerSeries(f.value.farm, { hours: hours.value, stepMin: stepMin.value });
  const all = farms.map((x) => farmPowerSeries(x.id, { hours: hours.value, stepMin: stepMin.value }));
  return all[0].map((row, i) => ({
    t: row.t,
    wind: row.wind,
    power: Number(all.reduce((s, list) => s + list[i].power, 0).toFixed(1)),
    loadRate: 0,
  }));
});

const powerOption = computed(() => {
  const list = powerSeries.value;
  const x = list.map((d) => {
    const p = (n) => String(n).padStart(2, '0');
    return hours.value > 48 ? `${p(d.t.getMonth() + 1)}-${p(d.t.getDate())} ${p(d.t.getHours())}` : `${p(d.t.getHours())}:${p(d.t.getMinutes())}`;
  });
  return {
    grid: { left: 52, right: 52, top: 26, bottom: 30 },
    tooltip: { trigger: 'axis' },
    legend: { top: 0, itemWidth: 12, itemHeight: 8, textStyle: { color: '#6b7c93', fontSize: 11 } },
    xAxis: {
      type: 'category', data: x, boundaryGap: false,
      axisLabel: { color: '#98a6b7', fontSize: 10, interval: Math.ceil(x.length / 12) },
      axisLine: { lineStyle: { color: '#eef2f5' } }, axisTick: { show: false },
    },
    yAxis: [
      { type: 'value', name: 'MW', nameTextStyle: { color: '#98a6b7', fontSize: 10 }, axisLabel: { color: '#98a6b7', fontSize: 10 }, splitLine: { lineStyle: { color: '#f2f5f8' } } },
      { type: 'value', name: 'm/s', nameTextStyle: { color: '#98a6b7', fontSize: 10 }, axisLabel: { color: '#98a6b7', fontSize: 10 }, splitLine: { show: false } },
    ],
    series: [
      {
        name: '有功功率 MW', type: 'line', smooth: true, symbol: 'none',
        data: list.map((d) => d.power), lineStyle: { color: '#1668dc', width: 1.8 },
        areaStyle: {
          color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(22,104,220,0.28)' }, { offset: 1, color: 'rgba(22,104,220,0.02)' }] },
        },
      },
      {
        name: '风速 m/s', type: 'line', smooth: true, symbol: 'none', yAxisIndex: 1,
        data: list.map((d) => d.wind), lineStyle: { color: '#f59e0b', width: 1.5, type: 'dashed' },
      },
    ],
  };
});

const windOption = computed(() => {
  const bins = f.value.farm === 'ALL'
    ? windHistogram('ZB1').map((b, i) => ({ ...b, hours: Math.round(farms.reduce((s, x) => s + windHistogram(x.id)[i].hours, 0)) }))
    : windHistogram(f.value.farm);
  return {
    grid: { left: 46, right: 14, top: 22, bottom: 28 },
    tooltip: { trigger: 'axis', formatter: (p) => `${p[0].axisValue} m/s<br/>年等效小时数 ${p[0].data} h` },
    xAxis: {
      type: 'category', data: bins.map((b) => b.bin),
      axisLabel: { color: '#98a6b7', fontSize: 10 }, axisLine: { lineStyle: { color: '#eef2f5' } }, axisTick: { show: false },
      name: 'm/s', nameTextStyle: { color: '#98a6b7', fontSize: 10 },
    },
    yAxis: { type: 'value', axisLabel: { color: '#98a6b7', fontSize: 10 }, splitLine: { lineStyle: { color: '#f2f5f8' } } },
    series: [{
      type: 'bar', data: bins.map((b) => b.hours), barWidth: '62%',
      itemStyle: {
        borderRadius: [2, 2, 0, 0],
        color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: '#35c6de' }, { offset: 1, color: 'rgba(22,104,220,0.25)' }] },
      },
    }],
  };
});

/* 集群实时 */
const rt = computed(() => {
  const list = allTurbines.map((t) => ({ t, s: turbineSnapshot(t) }));
  const total = list.length;
  const power = list.reduce((a, x) => a + x.s.power, 0);
  return {
    total,
    power: power.toFixed(1),
    wind: (list.reduce((a, x) => a + x.s.wind, 0) / total).toFixed(2),
    loadRate: ((power / cluster.capacity) * 100).toFixed(1),
  };
});

const perFarm = computed(() => clusterRealtime().perFarm
  .map((x) => ({ ...x, farmName: x.farmName }))
  .sort((a, b) => b.power - a.power));

const integrity = 99.2;

const farmColumns = [
  { key: 'farmName', title: '风场', width: 190 },
  { key: 'count', title: '装机台数', width: 96, mono: true, align: 'right' },
  { key: 'capacity', title: '装机容量 MW', width: 120, mono: true, align: 'right' },
  { key: 'running', title: '在运台数', width: 96, mono: true, align: 'right' },
  { key: 'power', title: '实时出力', width: 110, align: 'right' },
  { key: 'loadRate', title: '负荷率', width: 200 },
];

/* 遥测点表 */
const pointColumns = [
  { key: 'code', title: '机位', width: 120 },
  { key: 'model', title: '机型', width: 130 },
  { key: 'status', title: '机组状态', width: 100 },
  { key: 'wind', title: '风速 m/s', width: 96, mono: true, align: 'right' },
  { key: 'power', title: '有功 MW', width: 96, mono: true, align: 'right' },
  { key: 'rpm', title: '转速 rpm', width: 96, mono: true, align: 'right' },
  { key: 'pitch', title: '桨距角 °', width: 92, mono: true, align: 'right' },
  { key: 'yaw', title: '偏航 °', width: 84, mono: true, align: 'right' },
  { key: 'temp', title: '油温 ℃', width: 88, mono: true, align: 'right' },
  { key: 'vib', title: '振动 mm/s', width: 100, mono: true, align: 'right' },
  { key: 'availability', title: '可用率 %', width: 96, mono: true, align: 'right' },
  { key: 'todayGen', title: '今日发电 万kWh', width: 130, mono: true, align: 'right' },
];

const rows = computed(() => allTurbines
  .filter((t) => (!f.value.farm || f.value.farm === 'ALL' || t.farmId === f.value.farm)
    && (!f.value.status || t.status === f.value.status)
    && (!f.value.kw || t.code.toLowerCase().includes(f.value.kw.toLowerCase())))
  .map((t) => {
    const s = turbineSnapshot(t);
    return {
      id: t.id, code: t.code, short: farmById[t.farmId].short, model: t.model,
      status: t.status, statusLabel: statusMeta[t.status].label, color: statusMeta[t.status].color,
      wind: s.wind, power: s.power, rpm: s.rpm, pitch: s.pitch, yaw: s.yaw,
      temp: s.gearboxTemp, vib: s.vib, availability: s.availability, todayGen: s.todayGen,
    };
  }));

const filtered = computed(() => {
  let list = rows.value;
  if (onlyAbnormal.value) list = list.filter((r) => r.temp > 72 || r.vib > 2.8);
  return list;
});

const page = ref(1);
const pageSize = 12;
watch(f, () => { page.value = 1; }, { deep: true });
watch(onlyAbnormal, () => { page.value = 1; });
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize));

function exportCsv() {
  const head = pointColumns.map((c) => c.title).join(',');
  const body = filtered.value.slice(0, 500).map((r) => pointColumns.map((c) => r[c.key]).join(',')).join('\n');
  const blob = new Blob([`\uFEFF${head}\n${body}`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `SCADA遥测_${f.value.farm}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
</script>

<style scoped>
.mini { height: 26px; border: 1px solid #dce3ec; border-radius: 6px; font-size: 12px; color: #45566b; padding: 0 6px; }
.filters--inline { box-shadow: none; background: #fafcfd; border: 1px solid #eef2f5; padding: 10px 12px; margin-bottom: 10px; }
.bar { position: relative; height: 16px; background: #f0f4f8; border-radius: 8px; overflow: hidden; }
.bar i { position: absolute; left: 0; top: 0; bottom: 0; background: linear-gradient(90deg, #1668dc, #35c6de); }
.bar span { position: absolute; left: 8px; top: 0; line-height: 16px; font-size: 11px; color: #fff; }
.dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; margin-right: 6px; }
.bad { color: #ff4d5e; }
.warn { color: #f59e0b; }
</style>
