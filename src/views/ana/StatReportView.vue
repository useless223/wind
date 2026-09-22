<template>
  <div class="page">
    <!-- 累计 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">累计巡检架次（近 12 月）</div>
          <div class="stat-tile__value">{{ t.sorties.toLocaleString() }}<em>架次</em></div>
          <div class="stat-tile__sub">飞行 {{ t.hours.toLocaleString() }} 小时</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">累计采集影像</div>
          <div class="stat-tile__value">{{ t.photos.toLocaleString() }}<em>张</em></div>
          <div class="stat-tile__sub">AI 检出 {{ t.detected.toLocaleString() }} 处</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">累计确认缺陷</div>
          <div class="stat-tile__value stat-tile__value--orange">{{ t.confirmed.toLocaleString() }}<em>项</em></div>
          <div class="stat-tile__sub">其中严重及以上 {{ t.severe.toLocaleString() }} 项</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">累计检修工单</div>
          <div class="stat-tile__value">{{ t.orders.toLocaleString() }}<em>单</em></div>
          <div class="stat-tile__sub">闭环 {{ t.closed.toLocaleString() }} 单 · 闭环率 {{ t.closeRate }}%</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">累计发电量</div>
          <div class="stat-tile__value stat-tile__value--green">{{ t.gen.toLocaleString() }}<em>万kWh</em></div>
          <div class="stat-tile__sub">按装机容量与利用小时折算</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">平均机位覆盖率</div>
          <div class="stat-tile__value">{{ t.coverRate }}<em>%</em></div>
          <div class="stat-tile__sub">月度覆盖率算术平均</div>
        </div>
      </div>
    </AppCard>

    <!-- 趋势 -->
    <div class="cols cols--1-2">
      <AppCard title="月度发电量与巡检强度" extra="发电量（柱）· 巡检架次（线）">
        <div class="chart-box"><Chart :option="mixOption" /></div>
      </AppCard>
      <AppCard title="月度缺陷与工单" extra="确认缺陷（柱）· 工单（线）· 闭环率（右轴）">
        <div class="chart-box"><Chart :option="defectOrderOption" /></div>
      </AppCard>
    </div>

    <!-- 报表 -->
    <AppCard title="月度统计报表" :extra="`近 12 个月 · 当月截止 ${today}`">
      <template #actions>
        <button class="btn btn--sm" @click="exportCsv">导出 CSV</button>
      </template>
      <DataTable :columns="columns" :rows="monthlyReports" :total="monthlyReports.length" :page="1" :page-size="12" :show-pager="false">
        <template #cell-label="{ row }">
          <b>{{ row.year }}-{{ String(row.month).padStart(2, '0') }}</b>
          <span class="muted" style="margin-left:6px">{{ row.label }}</span>
          <span class="tag" :style="row.isCurrent
            ? { color: '#16a34a', borderColor: '#16a34a55', background: '#16a34a14', marginLeft: '6px' }
            : { color: '#98a6b7', borderColor: '#98a6b755', background: '#98a6b714', marginLeft: '6px' }">{{ row.source }}</span>
        </template>
        <template #cell-coverRate="{ row }">
          <div class="bar bar--green"><i :style="{ width: Math.min(100, row.coverRate) + '%' }"></i><span>{{ row.coverRate }}%</span></div>
        </template>
        <template #cell-closeRate="{ row }">
          <div class="bar"><i :style="{ width: Math.min(100, row.closeRate) + '%' }"></i><span>{{ row.closeRate }}%</span></div>
        </template>
        <template #cell-sorties="{ row }">
          {{ row.sorties.toLocaleString() }}
          <span class="muted" style="font-size:11.5px;margin-left:4px">{{ row.hours }} h</span>
        </template>
        <template #cell-photos="{ row }">
          {{ row.photos.toLocaleString() }}
          <span class="muted" style="font-size:11.5px;margin-left:4px">检出 {{ row.detected.toLocaleString() }}</span>
        </template>
      </DataTable>
      <div class="sum">
        <b>合计 / 平均</b>
        <span>巡检架次 <em>{{ t.sorties.toLocaleString() }}</em></span>
        <span>采集影像 <em>{{ t.photos.toLocaleString() }}</em></span>
        <span>确认缺陷 <em>{{ t.confirmed.toLocaleString() }}</em></span>
        <span>严重及以上 <em>{{ t.severe.toLocaleString() }}</em></span>
        <span>工单 <em>{{ t.orders.toLocaleString() }}</em></span>
        <span>闭环率 <em>{{ t.closeRate }}%</em></span>
        <span>覆盖率 <em>{{ t.coverRate }}%</em></span>
        <span>发电量 <em>{{ t.gen.toLocaleString() }} 万kWh</em></span>
      </div>
    </AppCard>

    <p class="foot">
      数据说明：<b>当月</b>为该月 1 日至今由巡检架次、影像、缺陷事件与工单实时汇总；
      <b>历史月份</b>为按坝上逐月平均风速 → 可飞行窗口率 → 架次 → 影像 → 检出 → 工单的物理链路推算的仿真归档数据，
      用于演示报表形态，替换真实后端后即为生产数据。发电量按装机容量 × 设计年利用小时 × 当月天数折算。
    </p>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import AppCard from '../../components/AppCard.vue';
import DataTable from '../../components/DataTable.vue';
import Chart from '../../screen/Chart.vue';
import { monthlyReports, reportTotals as t } from '../../mock/analysis.js';
import { fmtYMD, TODAY } from '../../mock/rng.js';

const today = fmtYMD(TODAY);

const columns = [
  { key: 'label', title: '月份', width: 230 },
  { key: 'avgWind', title: '平均风速 m/s', width: 118, mono: true, align: 'right' },
  { key: 'sorties', title: '巡检架次 / 时长', width: 170 },
  { key: 'photos', title: '采集影像 / AI检出', width: 200 },
  { key: 'confirmed', title: '确认缺陷', width: 96, mono: true, align: 'right' },
  { key: 'severe', title: '严重及以上', width: 106, mono: true, align: 'right' },
  { key: 'orders', title: '工单', width: 80, mono: true, align: 'right' },
  { key: 'closed', title: '已闭环', width: 84, mono: true, align: 'right' },
  { key: 'closeRate', title: '闭环率', width: 160 },
  { key: 'coverRate', title: '机位覆盖率', width: 160 },
  { key: 'gen', title: '发电量 万kWh', width: 128, mono: true, align: 'right' },
];

const mixOption = computed(() => ({
  grid: { left: 52, right: 52, top: 30, bottom: 26 },
  tooltip: { trigger: 'axis' },
  legend: { top: 0, itemWidth: 12, itemHeight: 8, textStyle: { color: '#6b7c93', fontSize: 11 } },
  xAxis: {
    type: 'category', data: monthlyReports.map((x) => x.label),
    axisLabel: { color: '#98a6b7', fontSize: 10 }, axisLine: { lineStyle: { color: '#eef2f5' } }, axisTick: { show: false },
  },
  yAxis: [
    { type: 'value', name: '万kWh', nameTextStyle: { color: '#98a6b7', fontSize: 10 }, axisLabel: { color: '#98a6b7', fontSize: 10 }, splitLine: { lineStyle: { color: '#f2f5f8' } } },
    { type: 'value', name: '架次', nameTextStyle: { color: '#98a6b7', fontSize: 10 }, axisLabel: { color: '#98a6b7', fontSize: 10 }, splitLine: { show: false } },
  ],
  series: [
    {
      name: '发电量 万kWh', type: 'bar', data: monthlyReports.map((x) => x.gen), barWidth: '46%',
      itemStyle: { borderRadius: [3, 3, 0, 0], color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: '#35c6de' }, { offset: 1, color: 'rgba(22,104,220,0.3)' }] } },
    },
    {
      name: '巡检架次', type: 'line', smooth: true, symbol: 'circle', symbolSize: 5, yAxisIndex: 1,
      data: monthlyReports.map((x) => x.sorties), lineStyle: { color: '#f59e0b', width: 2 },
    },
  ],
}));

const defectOrderOption = computed(() => ({
  grid: { left: 48, right: 52, top: 30, bottom: 26 },
  tooltip: { trigger: 'axis' },
  legend: { top: 0, itemWidth: 12, itemHeight: 8, textStyle: { color: '#6b7c93', fontSize: 11 } },
  xAxis: {
    type: 'category', data: monthlyReports.map((x) => x.label),
    axisLabel: { color: '#98a6b7', fontSize: 10 }, axisLine: { lineStyle: { color: '#eef2f5' } }, axisTick: { show: false },
  },
  yAxis: [
    { type: 'value', axisLabel: { color: '#98a6b7', fontSize: 10 }, splitLine: { lineStyle: { color: '#f2f5f8' } } },
    { type: 'value', name: '%', min: 60, max: 100, nameTextStyle: { color: '#98a6b7', fontSize: 10 }, axisLabel: { color: '#98a6b7', fontSize: 10 }, splitLine: { show: false } },
  ],
  series: [
    {
      name: '确认缺陷', type: 'bar', stack: 'a', data: monthlyReports.map((x) => x.confirmed - x.severe), barWidth: '46%',
      itemStyle: { color: '#1668dc' },
    },
    {
      name: '严重及以上', type: 'bar', stack: 'a', data: monthlyReports.map((x) => x.severe),
      itemStyle: { color: '#ff4d5e', borderRadius: [3, 3, 0, 0] },
    },
    {
      name: '工单闭环率', type: 'line', smooth: true, symbol: 'none', yAxisIndex: 1,
      data: monthlyReports.map((x) => x.closeRate), lineStyle: { color: '#16a34a', width: 2 },
    },
  ],
}));

function exportCsv() {
  const head = ['月份', '数据来源', '平均风速m/s', '巡检架次', '飞行小时', '覆盖机位', '采集影像', 'AI检出', '确认缺陷', '严重及以上', '工单', '已闭环', '闭环率%', '机位覆盖率%', '发电量万kWh'].join(',');
  const body = monthlyReports.map((m) => [
    `${m.year}-${String(m.month).padStart(2, '0')}`, m.source, m.avgWind, m.sorties, m.hours,
    m.turbines, m.photos, m.detected, m.confirmed, m.severe, m.orders, m.closed, m.closeRate, m.coverRate, m.gen,
  ].join(',')).join('\n');
  const blob = new Blob([`\uFEFF${head}\n${body}`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `月度统计报表_${today}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
</script>

<style scoped>
.bar { position: relative; height: 16px; background: #f0f4f8; border-radius: 8px; overflow: hidden; }
.bar i { position: absolute; left: 0; top: 0; bottom: 0; background: linear-gradient(90deg, #1668dc, #35c6de); }
.bar--green i { background: linear-gradient(90deg, #16a34a, #4ade80); }
.bar span { position: absolute; left: 8px; top: 0; line-height: 16px; font-size: 11px; color: #1f2d3d; }
.sum {
  display: flex; flex-wrap: wrap; align-items: center; gap: 16px;
  margin-top: 12px; padding: 10px 12px; background: #f7fafc; border-radius: 8px;
  font-size: 12.5px; color: #6b7c93;
}
.sum b { color: #1f2d3d; }
.sum em { font-style: normal; color: #1668dc; font-variant-numeric: tabular-nums; }
.foot { font-size: 12px; color: #98a6b7; line-height: 1.8; margin: 0; }
.foot b { color: #45566b; }
</style>
