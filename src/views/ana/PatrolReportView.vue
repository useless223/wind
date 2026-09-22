<template>
  <div class="page">
    <!-- 报告头 -->
    <AppCard flat>
      <div class="report-head">
        <div>
          <h2 class="report-head__title">风电场无人机智慧巡检统计报告</h2>
          <p class="report-head__sub">
            统计周期 {{ period }} · 覆盖 {{ cluster.farms }} 个风场 / {{ cluster.turbines }} 台机组 / {{ cluster.capacity }} MW
          </p>
        </div>
        <div class="report-head__meta">
          <span>生成时间 {{ generatedAt }}</span>
          <button class="btn btn--sm" @click="exportCsv">导出报表 CSV</button>
          <button class="btn btn--primary btn--sm" @click="printIt">打印 / 存为 PDF</button>
        </div>
      </div>
    </AppCard>

    <!-- 核心指标 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">巡检架次</div>
          <div class="stat-tile__value">{{ p.sorties }}<em>架次</em></div>
          <div class="stat-tile__sub">有效飞行日 {{ p.flyDays }} 天 · 单架次 {{ p.avgMinutes }} min</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">飞行总时长</div>
          <div class="stat-tile__value">{{ p.hours }}<em>h</em></div>
          <div class="stat-tile__sub">采集影像 {{ p.photos.toLocaleString() }} 张</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">机位覆盖率</div>
          <div class="stat-tile__value stat-tile__value--green">{{ p.coverRate }}<em>%</em></div>
          <div class="stat-tile__sub">{{ p.coveredTurbines }} / {{ p.totalTurbines }} 台已巡</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">AI 检出缺陷</div>
          <div class="stat-tile__value">{{ d.detected.toLocaleString() }}<em>处</em></div>
          <div class="stat-tile__sub">检出率 {{ d.detectRate }}% · 复核通过率 {{ d.passRate }}%</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">确认缺陷事件</div>
          <div class="stat-tile__value stat-tile__value--orange">{{ d.confirmed.toLocaleString() }}<em>项</em></div>
          <div class="stat-tile__sub">影像确认 {{ d.fromImage }} · 监测告警 {{ d.fromMonitor }}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">工单平均闭环</div>
          <div class="stat-tile__value">{{ avgCloseDays }}<em>天</em></div>
          <div class="stat-tile__sub">工单 {{ o.total }} 单 · 逾期 {{ o.overdue }} 单</div>
        </div>
      </div>
    </AppCard>

    <!-- 趋势 -->
    <div class="cols cols--3">
      <AppCard title="巡检架次趋势" extra="近 30 天 · 计划 vs 实际">
        <div class="chart-box chart-box--sm"><Chart :option="sortieOption" /></div>
      </AppCard>
      <AppCard title="缺陷确认趋势" extra="近 30 天 · 其中严重及以上">
        <div class="chart-box chart-box--sm"><Chart :option="defectOption" /></div>
      </AppCard>
      <AppCard title="缺陷部件与等级构成" extra="按确认事件统计">
        <div class="chart-box chart-box--sm"><Chart :option="partOption" /></div>
      </AppCard>
    </div>

    <!-- 航线效率 -->
    <AppCard title="航线作业效率" extra="各航线模板的架次、影像与飞行强度">
      <DataTable :columns="routeColumns" :rows="routeEfficiency" :total="routeEfficiency.length" :page="1" :page-size="10" :show-pager="false">
        <template #cell-name="{ row }">
          <b>{{ row.name }}</b>
          <div class="muted" style="font-size:11.5px">{{ row.scope }} · {{ row.altitude }}</div>
        </template>
        <template #cell-share="{ row }">
          <div class="bar"><i :style="{ width: row.sortieShare + '%' }"></i><span>{{ row.sortieShare }}%</span></div>
        </template>
      </DataTable>
    </AppCard>

    <!-- 风场效能 -->
    <AppCard title="各风场巡检效能" extra="覆盖率 · 缺陷密度 · 工单闭环">
      <DataTable :columns="farmColumns" :rows="farmEffectRank" :total="farmEffectRank.length" :page="1" :page-size="10" :show-pager="false">
        <template #cell-name="{ row }">
          <b>{{ row.name }}</b>
          <span class="muted" style="margin-left:6px">{{ row.capacity }} MW</span>
        </template>
        <template #cell-cover="{ row }">
          <div class="bar bar--green"><i :style="{ width: row.cover + '%' }"></i><span>{{ row.cover }}%</span></div>
        </template>
        <template #cell-closedRate="{ row }">
          <div class="bar"><i :style="{ width: row.closedRate + '%' }"></i><span>{{ row.closedRate }}%</span></div>
        </template>
        <template #cell-defectsPerTurbine="{ row }">{{ row.defectsPerTurbine }} 项/台</template>
      </DataTable>
    </AppCard>

    <p class="foot">
      说明：本报告数据由无人机巡检架次、AI 识别结果与人工复核记录自动汇总生成；
      缺陷检出率按航线经验值（叶片环绕 18%、塔筒竖扫 14%、机舱 10%）建模，工单闭环天数按创建至实际完成时间计算。
    </p>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import AppCard from '../../components/AppCard.vue';
import DataTable from '../../components/DataTable.vue';
import Chart from '../../screen/Chart.vue';
import {
  clusterSummary as cluster, defectStats as d, orderStats as o, patrolSummary as p,
  sortieTrend, defectTrend, defectPartRank, defectLevelRank,
  routeEfficiency, farmEffectRank, avgCloseDays, analysisSummary,
} from '../../mock/analysis.js';
import { fmtMD, daysAgo, fmtYMD, fmtYMDHM } from '../../mock/rng.js';

const period = `${fmtMD(daysAgo(29))} ~ ${fmtMD(daysAgo(0))}`;
const generatedAt = fmtYMDHM(new Date());

const routeColumns = [
  { key: 'name', title: '航线 / 作业对象', width: 300 },
  { key: 'minutes', title: '单架次时长', width: 110 },
  { key: 'sorties', title: '架次', width: 76, mono: true, align: 'right' },
  { key: 'share', title: '架次占比', width: 170 },
  { key: 'photos', title: '采集影像', width: 100, mono: true, align: 'right' },
  { key: 'photoPerSortie', title: '张/架次', width: 96, mono: true, align: 'right' },
  { key: 'hours', title: '累计时长 h', width: 110, mono: true, align: 'right' },
  { key: 'avgMinutes', title: '平均时长 min', width: 120, mono: true, align: 'right' },
  { key: 'windAtFly', title: '作业风速 m/s', width: 120, mono: true, align: 'right' },
];
const farmColumns = [
  { key: 'name', title: '风场', width: 220 },
  { key: 'cover', title: '巡检覆盖率', width: 190 },
  { key: 'sorties', title: '架次', width: 76, mono: true, align: 'right' },
  { key: 'defects', title: '确认缺陷', width: 96, mono: true, align: 'right' },
  { key: 'defectsPerTurbine', title: '缺陷密度', width: 110, align: 'right' },
  { key: 'severe', title: '严重及以上', width: 110, mono: true, align: 'right' },
  { key: 'orders', title: '工单', width: 76, mono: true, align: 'right' },
  { key: 'open', title: '在办', width: 76, mono: true, align: 'right' },
  { key: 'closedRate', title: '工单闭环率', width: 180 },
];

const sortieOption = computed(() => ({
  grid: { left: 40, right: 14, top: 26, bottom: 24 },
  tooltip: { trigger: 'axis' },
  legend: { top: 0, itemWidth: 12, itemHeight: 8, textStyle: { color: '#6b7c93', fontSize: 11 } },
  xAxis: {
    type: 'category', data: sortieTrend.map((x) => x.date),
    axisLabel: { color: '#98a6b7', fontSize: 10, interval: 5 },
    axisLine: { lineStyle: { color: '#eef2f5' } }, axisTick: { show: false },
  },
  yAxis: { type: 'value', axisLabel: { color: '#98a6b7', fontSize: 10 }, splitLine: { lineStyle: { color: '#f2f5f8' } } },
  series: [
    {
      name: '实际架次', type: 'bar', data: sortieTrend.map((x) => x.actual), barWidth: '48%',
      itemStyle: { borderRadius: [2, 2, 0, 0], color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: '#35c6de' }, { offset: 1, color: 'rgba(22,104,220,0.25)' }] } },
    },
    {
      name: '计划架次', type: 'line', data: sortieTrend.map((x) => x.plan), symbol: 'none',
      lineStyle: { color: '#f59e0b', width: 1.6, type: 'dashed' },
    },
  ],
}));

const defectOption = computed(() => ({
  grid: { left: 40, right: 14, top: 26, bottom: 24 },
  tooltip: { trigger: 'axis' },
  legend: { top: 0, itemWidth: 12, itemHeight: 8, textStyle: { color: '#6b7c93', fontSize: 11 } },
  xAxis: {
    type: 'category', data: defectTrend.map((x) => x.date),
    axisLabel: { color: '#98a6b7', fontSize: 10, interval: 5 },
    axisLine: { lineStyle: { color: '#eef2f5' } }, axisTick: { show: false },
  },
  yAxis: { type: 'value', axisLabel: { color: '#98a6b7', fontSize: 10 }, splitLine: { lineStyle: { color: '#f2f5f8' } } },
  series: [
    {
      name: '确认缺陷', type: 'line', smooth: true, symbol: 'none', data: defectTrend.map((x) => x.count),
      lineStyle: { color: '#1668dc', width: 2 },
      areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(22,104,220,0.28)' }, { offset: 1, color: 'rgba(22,104,220,0.02)' }] } },
    },
    {
      name: '严重及以上', type: 'line', smooth: true, symbol: 'none', data: defectTrend.map((x) => x.severe),
      lineStyle: { color: '#ff4d5e', width: 1.6 },
    },
  ],
}));

const partOption = computed(() => ({
  tooltip: { trigger: 'item' },
  legend: { bottom: 0, itemWidth: 10, itemHeight: 8, textStyle: { color: '#6b7c93', fontSize: 11 } },
  series: [
    {
      type: 'pie', radius: ['42%', '64%'], center: ['50%', '44%'],
      label: { show: true, formatter: '{b}\n{c} 项', color: '#45566b', fontSize: 11, lineHeight: 15 },
      itemStyle: { borderColor: '#fff', borderWidth: 2 },
      data: defectPartRank.map((x, i) => ({ name: x.name, value: x.value, itemStyle: { color: ['#1668dc', '#35c6de', '#f59e0b', '#7c3aed'][i] } })),
    },
  ],
}));

function printIt() { window.print(); }
function exportCsv() {
  const head = ['风场', '装机台数', '装机容量MW', '巡检覆盖率%', '架次', '确认缺陷', '缺陷密度', '严重及以上', '工单', '在办', '工单闭环率%'].join(',');
  const body = farmEffectRank.map((r) => [r.name, r.count, r.capacity, r.cover, r.sorties, r.defects, r.defectsPerTurbine, r.severe, r.orders, r.open, r.closedRate].join(',')).join('\n');
  const blob = new Blob([`\uFEFF${head}\n${body}`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `巡检统计报告_${fmtYMD(new Date())}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

void defectLevelRank;
void analysisSummary;
</script>

<style scoped>
.report-head { display: flex; align-items: flex-start; gap: 16px; padding: 4px 0 6px; }
.report-head__title { margin: 0; font-size: 20px; color: #1f2d3d; }
.report-head__sub { margin: 6px 0 0; font-size: 12.5px; color: #98a6b7; }
.report-head__meta { margin-left: auto; display: flex; align-items: center; gap: 10px; font-size: 12px; color: #98a6b7; }
.bar { position: relative; height: 16px; background: #f0f4f8; border-radius: 8px; overflow: hidden; }
.bar i { position: absolute; left: 0; top: 0; bottom: 0; background: linear-gradient(90deg, #1668dc, #35c6de); }
.bar--green i { background: linear-gradient(90deg, #16a34a, #4ade80); }
.bar span { position: absolute; left: 8px; top: 0; line-height: 16px; font-size: 11px; color: #1f2d3d; }
.foot { font-size: 12px; color: #98a6b7; line-height: 1.7; margin: 0; }
</style>
