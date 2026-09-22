<template>
  <div class="home">
    <!-- 主列 -->
    <div class="home__main">
      <div class="card">
        <div class="card__head">
          <b>数据看板</b>
          <div class="range">
            <span v-for="t in ['近一周', '近半月', '近一月']" :key="t" class="range__tab" :class="{ on: t === '近一月' }">{{ t }}</span>
            <span class="range__date">2026.08.07 — 2026.09.05 📅</span>
          </div>
        </div>

        <div class="sec-title">巡检分析</div>
        <div class="stats">
          <div v-for="s in stats" :key="s.label" class="stat">
            <div class="stat__label">{{ s.label }}</div>
            <div class="stat__value">{{ s.value }}<em>{{ s.unit }}</em></div>
          </div>
        </div>

        <div class="charts-row">
          <div class="chart-box">
            <div class="chart-box__title">巡检架次趋势（次）</div>
            <Chart :option="trendOption" />
          </div>
          <div class="rank-box">
            <div class="chart-box__title">场站排行</div>
            <div v-for="(f, i) in farmCoverRank" :key="f.name" class="rankrow">
              <span class="rankrow__no" :class="{ hot: i < 3 }">{{ i + 1 }}</span>
              <span class="rankrow__name">{{ f.name }}</span>
              <div class="rankrow__bar"><i :style="{ width: f.cover + '%' }"></i></div>
              <span class="rankrow__val">{{ f.cover }}%</span>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="sec-title">缺陷分析</div>
        <div class="diz">
          <div class="diz__total">
            <div class="stat__label">影像总数</div>
            <div class="stat__value stat__value--blue">12,846</div>
          </div>
          <div class="diz__total">
            <div class="stat__label">事件总数</div>
            <div class="stat__value stat__value--blue">2,891</div>
          </div>
          <div class="diz__chart"><Chart :option="dizOption" /></div>
        </div>
      </div>
    </div>

    <!-- 右列 -->
    <div class="home__side">
      <div class="card">
        <div class="card__head"><b>设备实时监控</b><span class="live">● 实时</span></div>
        <div class="devs">
          <div v-for="d in devStats" :key="d.label" class="dev" :style="{ borderLeftColor: d.color }">
            <div class="dev__label">{{ d.label }}</div>
            <div class="dev__value">{{ d.value }}<em>台</em></div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card__head"><b>巡检日历</b><span class="cal-legend">📅 2026 年 9 月</span></div>
        <div class="cal">
          <span v-for="w in ['一', '二', '三', '四', '五', '六', '日']" :key="w" class="cal__week">{{ w }}</span>
          <span v-for="n in calCells" :key="n.key" class="cal__day" :class="{ out: !n.inMonth, has: n.has, today: n.today }">
            {{ n.label }}
          </span>
        </div>
        <div class="cal__sum">
          <div><span>本月巡检架次</span><b>36 次</b></div>
          <div><span>本月巡飞时长</span><b>27.5 h</b></div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import Chart from '../screen/Chart.vue';
import { farmCoverRank, defectPartRank } from '../mock/data.js';

const stats = [
  { label: '巡检架次', value: '36', unit: ' 次' },
  { label: '巡飞时长（小时）', value: '326.5', unit: '' },
  { label: '计划机位', value: '480', unit: ' 台' },
  { label: '任务机位', value: '412', unit: ' 台' },
  { label: '任务完成率', value: '85.8', unit: ' %' },
];

const devStats = [
  { label: '在线设备', value: 5, color: '#22c55e' },
  { label: '离线设备', value: 13, color: '#f59e0b' },
  { label: '今日上线', value: 3, color: '#1668dc' },
  { label: '注册设备', value: 18, color: '#7c3aed' },
];

// 巡检架次趋势（mock 30 天）
const trendOption = computed(() => {
  const days = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(new Date('2026-09-05').getTime() - i * 86400000);
    days.push({ d: `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, plan: 2, act: Math.max(0, Math.round(1.4 + Math.sin(i / 3.3) + Math.random())) });
  }
  return {
    grid: { left: 34, right: 10, top: 30, bottom: 22 },
    tooltip: { trigger: 'axis' },
    legend: { data: ['计划架次', '实际架次'], textStyle: { color: '#6b7c93', fontSize: 11 }, top: 0 },
    xAxis: { type: 'category', data: days.map((x) => x.d), axisLabel: { color: '#98a6b7', fontSize: 10, interval: 5 }, axisTick: { show: false }, axisLine: { lineStyle: { color: '#dfe6ee' } } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: '#eef2f5' } }, axisLabel: { color: '#98a6b7', fontSize: 10 } },
    series: [
      { name: '计划架次', type: 'line', smooth: true, symbol: 'none', data: days.map((x) => x.plan), lineStyle: { color: '#7c3aed', width: 2 } },
      {
        name: '实际架次', type: 'line', smooth: true, symbol: 'none', data: days.map((x) => x.act),
        lineStyle: { color: '#1668dc', width: 2 },
        areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(22,104,220,0.25)' }, { offset: 1, color: 'rgba(22,104,220,0.01)' }] } },
      },
    ],
  };
});

const dizOption = computed(() => ({
  tooltip: { trigger: 'item', formatter: '{b}: {c}%' },
  legend: { bottom: 0, textStyle: { color: '#6b7c93', fontSize: 11 }, itemWidth: 10, itemHeight: 10 },
  series: [{
    type: 'pie', radius: ['42%', '66%'], center: ['50%', '44%'],
    label: { show: false },
    data: defectPartRank.map((p, i) => ({ ...p, itemStyle: { color: ['#1668dc', '#35c6de', '#f59e0b', '#94a3b8'][i] } })),
  }],
}));

// 2026-09 日历（9/1 是周二）；有巡检任务的日期
const calCells = (() => {
  const cells = [];
  const firstDow = 1; // 2026-09-01 周二 → 周一列起补 1 格
  const patrolDays = [1, 2, 3, 4, 5];
  for (let i = 0; i < firstDow; i++) cells.push({ key: 'p' + i, label: 31 - firstDow + 1 + i, inMonth: false });
  for (let d = 1; d <= 30; d++) cells.push({ key: 'd' + d, label: d, inMonth: true, has: patrolDays.includes(d), today: d === 5 });
  for (let i = 1; cells.length % 7 !== 0; i++) cells.push({ key: 'n' + i, label: i, inMonth: false });
  return cells;
})();
</script>

<style scoped>
.home { display: flex; gap: 14px; align-items: flex-start; }
.home__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 14px; }
.home__side { width: 330px; flex: none; display: flex; flex-direction: column; gap: 14px; }

.card { background: #fff; border-radius: 10px; padding: 16px; box-shadow: 0 1px 3px rgba(31, 45, 61, 0.05); }
.card__head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.card__head b { font-size: 15px; color: #1f2d3d; }
.live { font-size: 11px; color: #22c55e; }
.cal-legend { font-size: 11px; color: #98a6b7; }

.range { display: flex; align-items: center; gap: 4px; }
.range__tab { font-size: 12px; color: #6b7c93; padding: 4px 10px; border-radius: 5px; cursor: pointer; }
.range__tab.on { background: #1668dc; color: #fff; }
.range__date { font-size: 12px; color: #98a6b7; margin-left: 8px; }

.sec-title { font-size: 14px; font-weight: 600; color: #1f2d3d; margin: 6px 0 10px; }

.stats { display: flex; gap: 10px; }
.stat { flex: 1; background: #f7fafc; border-radius: 8px; padding: 12px 14px; }
.stat__label { font-size: 12px; color: #6b7c93; }
.stat__value { font-size: 24px; font-weight: 700; color: #1f2d3d; font-family: 'DIN Alternate', 'Bahnschrift', sans-serif; margin-top: 4px; }
.stat__value em { font-style: normal; font-size: 12px; color: #98a6b7; font-weight: 400; }
.stat__value--blue { color: #1668dc; }

.charts-row { display: flex; gap: 14px; margin-top: 14px; }
.chart-box { flex: 1.4; height: 220px; display: flex; flex-direction: column; }
.chart-box__title { font-size: 13px; color: #45566b; margin-bottom: 6px; }
.chart-box > .chart, .chart-box :deep(.chart) { flex: 1; }
.rank-box { flex: 1; }
.rankrow { display: flex; align-items: center; gap: 8px; margin: 10px 0; }
.rankrow__no { width: 18px; height: 18px; line-height: 18px; text-align: center; font-size: 11px; color: #98a6b7; background: #f0f4f8; border-radius: 4px; }
.rankrow__no.hot { background: #1668dc; color: #fff; }
.rankrow__name { width: 96px; font-size: 12px; color: #45566b; }
.rankrow__bar { flex: 1; height: 8px; background: #eef2f5; border-radius: 4px; overflow: hidden; }
.rankrow__bar i { display: block; height: 100%; background: linear-gradient(90deg, #1668dc, #35c6de); border-radius: 4px; }
.rankrow__val { width: 36px; text-align: right; font-size: 12px; color: #1668dc; font-family: 'DIN Alternate', 'Bahnschrift', sans-serif; }

.diz { display: flex; gap: 18px; align-items: center; }
.diz__total { flex: none; width: 150px; background: #f7fafc; border-radius: 8px; padding: 16px; }
.diz__chart { flex: 1; height: 180px; }

.devs { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.dev { background: #f7fafc; border-left: 3px solid; border-radius: 6px; padding: 10px 12px; }
.dev__label { font-size: 12px; color: #6b7c93; }
.dev__value { font-size: 22px; font-weight: 700; color: #1f2d3d; font-family: 'DIN Alternate', 'Bahnschrift', sans-serif; margin-top: 4px; }
.dev__value em { font-style: normal; font-size: 12px; color: #98a6b7; font-weight: 400; }

.cal { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; }
.cal__week { text-align: center; font-size: 11px; color: #98a6b7; padding: 4px 0; }
.cal__day { text-align: center; font-size: 12px; color: #45566b; padding: 6px 0; border-radius: 5px; }
.cal__day.out { color: #c3ccd8; }
.cal__day.has { background: #e8f6ec; color: #16a34a; font-weight: 600; }
.cal__day.today { background: #1668dc; color: #fff; font-weight: 700; }
.cal__sum { display: flex; gap: 10px; margin-top: 12px; border-top: 1px dashed #eef2f5; padding-top: 12px; }
.cal__sum > div { flex: 1; }
.cal__sum span { display: block; font-size: 11px; color: #98a6b7; }
.cal__sum b { font-size: 18px; color: #1f2d3d; font-family: 'DIN Alternate', 'Bahnschrift', sans-serif; }
</style>
