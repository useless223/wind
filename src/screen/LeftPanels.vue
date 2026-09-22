<template>
  <div class="col">
    <Panel title="数据流转漏斗" extra="查看全部" drillable class="p-funnel" @drill="drill({ kind: 'event-layer', title: '缺陷事件全量明细', subtitle: '影像 → AI 检出 → 人工确认，完整业务流' })">
      <div class="funnel">
        <button
          v-for="(it, i) in overviewFunnel" :key="it.key"
          class="funnel__row" :style="{ width: [100, 78, 56][i] + '%' }"
          @click="drillFunnel(i)"
        >
          <span class="funnel__name">{{ it.key }}</span>
          <span class="funnel__value">{{ it.value.toLocaleString() }}</span>
          <span class="funnel__go">›</span>
        </button>
      </div>
    </Panel>

    <Panel
      title="巡检覆盖排行" extra="查看全部机位" drillable class="p-rank"
      @drill="drill({ kind: 'cover-farm', title: '机位巡检覆盖明细', subtitle: '集群全部机位 · 按最近巡检日期排序' })"
    >
      <div class="rank">
        <button v-for="(f, i) in farmCoverRank" :key="f.farmId" class="rank__row" @click="drillFarm(f)">
          <span class="rank__no" :class="{ hot: i < 3 }">{{ i + 1 }}</span>
          <span class="rank__name">{{ f.short }}</span>
          <div class="rank__bar"><i :style="{ width: f.cover + '%' }"></i></div>
          <span class="rank__val">{{ f.cover }}%</span>
          <span class="rank__go">›</span>
        </button>
      </div>
    </Panel>

    <Panel title="缺陷发展趋势" extra="近30天" class="p-trend">
      <Chart :option="trendOption" @chart-click="onTrendClick" />
    </Panel>

    <Panel
      :title="`场站巡检详情 · ${farmShort}`" extra="查看机位" drillable class="p-detail"
      @drill="drill({ kind: 'farm-detail', title: `${farmName} 机位明细`, subtitle: '机组状态 · 本月巡检 · 在办缺陷', params: { farmId } })"
    >
      <div class="detail">
        <button v-for="d in farmDetail" :key="d.label" class="detail__cell" @click="drillDetail(d)">
          <div class="detail__value">{{ d.value }}</div>
          <div class="detail__label">{{ d.label }}</div>
        </button>
      </div>
    </Panel>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import Panel from './Panel.vue';
import Chart from './Chart.vue';
import { overviewFunnel, farmCoverRank, defectTrend, farmDetailOf } from '../mock/data.js';
import { farmById } from '../mock/farm.js';

const props = defineProps({ farmId: { type: String, default: 'ZB1' } });
const emit = defineEmits(['drill']);

const farmName = computed(() => farmById[props.farmId]?.name || '');
const farmShort = computed(() => farmById[props.farmId]?.short || '');
const farmDetail = computed(() => farmDetailOf(props.farmId));

function drill(item) {
  emit('drill', { ...item, params: { ...(item.params || {}) } });
}

function drillFunnel(i) {
  if (i === 0) {
    drill({ kind: 'image-layer', title: '巡检影像明细', subtitle: '近 30 天无人机采集影像全量', params: { range: '近 30 天' } });
  } else if (i === 1) {
    drill({ kind: 'detect-layer', title: 'AI 缺陷检出台账', subtitle: '含人工复核结果与驳回原因' });
  } else {
    drill({ kind: 'event-layer', title: '确认缺陷事件明细', subtitle: '人工复核通过后形成的正式事件' });
  }
}
function drillFarm(f) {
  drill({ kind: 'cover-farm', title: `${f.name} 机位巡检明细`, subtitle: `覆盖 ${f.cover}% · ${f.done}/${f.total} 台已巡`, params: { farmId: f.farmId } });
}
function drillDetail(d) {
  const label = d.label;
  if (label.includes('缺陷')) {
    drill({ kind: 'event-layer', title: `${farmName.value} 缺陷明细`, subtitle: '该场站全部确认缺陷事件', params: { farmId: props.farmId } });
  } else if (label.includes('工单')) {
    drill({ kind: 'order-layer', title: `${farmName.value} 工单明细`, subtitle: '该场站全部检修工单', params: { farmId: props.farmId } });
  } else if (label.includes('已巡') || label.includes('机位')) {
    drill({ kind: 'farm-detail', title: `${farmName.value} 机位明细`, subtitle: '机组状态 · 本月巡检 · 在办缺陷', params: { farmId: props.farmId } });
  } else {
    drill({ kind: 'cover-farm', title: `${farmName.value} 机位巡检明细`, subtitle: '按最近巡检日期排序', params: { farmId: props.farmId } });
  }
}
function onTrendClick(p) {
  const d = defectTrend[p.dataIndex];
  if (!d) return;
  drill({
    kind: 'event-layer',
    title: `${d.full} 缺陷清单`,
    subtitle: `当日确认缺陷 ${d.count} 项，其中严重及以上 ${d.severe} 项`,
    params: { day: d.full },
  });
}

const trendOption = computed(() => ({
  grid: { left: 40, right: 12, top: 14, bottom: 22 },
  tooltip: { trigger: 'axis' },
  xAxis: {
    type: 'category',
    data: defectTrend.map((d) => d.date),
    axisLine: { lineStyle: { color: 'rgba(111,169,196,0.4)' } },
    axisLabel: { color: '#6fa9c4', fontSize: 10, interval: 5 },
    axisTick: { show: false },
  },
  yAxis: {
    type: 'value',
    splitLine: { lineStyle: { color: 'rgba(53,224,230,0.08)' } },
    axisLabel: { color: '#6fa9c4', fontSize: 10 },
  },
  series: [{
    type: 'line',
    smooth: true,
    symbol: 'none',
    data: defectTrend.map((d) => d.count),
    lineStyle: { color: '#35e0e6', width: 2, shadowColor: 'rgba(53,224,230,0.8)', shadowBlur: 10 },
    areaStyle: {
      color: {
        type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
        colorStops: [
          { offset: 0, color: 'rgba(53,224,230,0.45)' },
          { offset: 1, color: 'rgba(53,224,230,0.02)' },
        ],
      },
    },
  }],
}));
</script>

<style scoped>
.col { display: flex; flex-direction: column; gap: 12px; height: 100%; min-height: 0; }
.p-funnel { flex: 0 0 21%; }
.p-rank { flex: 0 0 24%; }
.p-trend { flex: 1; }
.p-detail { flex: 0 0 16%; }

.funnel { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: space-evenly; }
.funnel__row {
  height: 28%;
  display: flex; align-items: center; justify-content: center; gap: 10px;
  background: linear-gradient(90deg, rgba(30,98,141,0.15), rgba(53,224,230,0.35), rgba(30,98,141,0.15));
  clip-path: polygon(8% 0, 92% 0, 100% 100%, 0 100%);
  border: none; border-bottom: 1px solid rgba(172,241,255,0.3);
  cursor: pointer; transition: all 0.2s; position: relative;
}
.funnel__row:hover { background: linear-gradient(90deg, rgba(30,98,141,0.3), rgba(53,224,230,0.6), rgba(30,98,141,0.3)); }
.funnel__name { font-size: 12px; color: #9fd8ec; letter-spacing: 2px; }
.funnel__value { font-size: 20px; font-weight: 700; color: #acf1ff; font-family: 'DIN Alternate', 'Bahnschrift', sans-serif; text-shadow: 0 0 10px rgba(53,224,230,0.7); }
.funnel__go { position: absolute; right: 12px; color: #35e0e6; font-size: 14px; opacity: 0; transition: opacity 0.2s; }
.funnel__row:hover .funnel__go { opacity: 1; }

.rank { display: flex; flex-direction: column; justify-content: space-evenly; height: 100%; }
.rank__row {
  display: flex; align-items: center; gap: 8px; background: none; border: none;
  padding: 2px 4px; cursor: pointer; border-radius: 3px; transition: background 0.2s;
}
.rank__row:hover { background: rgba(53,224,230,0.1); }
.rank__no {
  width: 18px; height: 18px; line-height: 18px; text-align: center;
  font-size: 11px; color: #6fa9c4; background: rgba(53,224,230,0.1);
}
.rank__no.hot { color: #02131c; background: linear-gradient(180deg, #acf1ff, #35e0e6); font-weight: 700; }
.rank__name { width: 96px; font-size: 12px; color: #c4e6f5; white-space: nowrap; overflow: hidden; text-align: left; }
.rank__bar { flex: 1; height: 8px; background: rgba(53,224,230,0.08); }
.rank__bar i { display: block; height: 100%; background: linear-gradient(90deg, #1e628d, #35e0e6); box-shadow: 0 0 8px rgba(53,224,230,0.6); }
.rank__val { width: 38px; text-align: right; font-size: 12px; color: #acf1ff; font-family: 'DIN Alternate', 'Bahnschrift', sans-serif; }
.rank__go { width: 10px; color: #35e0e6; font-size: 13px; opacity: 0; transition: opacity 0.2s; }
.rank__row:hover .rank__go { opacity: 1; }

.detail { display: grid; grid-template-columns: 1fr 1fr 1fr; height: 100%; }
.detail__cell {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  background: none; border: none; cursor: pointer; border-radius: 4px; transition: background 0.2s;
}
.detail__cell:hover { background: rgba(53,224,230,0.08); }
.detail__value { font-size: 18px; font-weight: 700; color: #acf1ff; font-family: 'DIN Alternate', 'Bahnschrift', sans-serif; text-shadow: 0 0 10px rgba(53,224,230,0.5); }
.detail__label { font-size: 11px; color: #6fa9c4; letter-spacing: 1px; text-align: center; }
</style>
