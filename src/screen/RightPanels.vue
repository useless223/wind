<template>
  <div class="col">
    <Panel
      title="缺陷事件排行" extra="全部类型" drillable class="p-erank"
      @drill="drill({ kind: 'event-layer', title: '缺陷事件全量明细', subtitle: '按类型排行，点击类型可继续筛选' })"
    >
      <div class="erank">
        <button v-for="(t, i) in defectTypeRank.slice(0, 6)" :key="t.name" class="erank__row" @click="drillType(t)">
          <span class="erank__name">{{ t.name }}</span>
          <div class="erank__bar"><i :style="{ width: (t.value / maxType) * 100 + '%' }"></i></div>
          <span class="erank__val">{{ t.value.toLocaleString() }}<em>处</em></span>
          <span class="erank__go">›</span>
        </button>
      </div>
    </Panel>

    <Panel title="缺陷部件构成" extra="点击下钻" class="p-part">
      <Chart :option="partOption" @chart-click="onPartClick" />
    </Panel>

    <Panel
      title="工单统计" extra="全部工单" drillable class="p-order"
      @drill="drill({ kind: 'order-layer', title: '检修工单全量明细', subtitle: '点击日期可查看当日新增工单' })"
    >
      <Chart :option="orderOption" @chart-click="onOrderClick" />
    </Panel>

    <Panel
      title="重点事件" extra="全部" drillable class="p-heavy"
      @drill="drill({ kind: 'event-layer', title: '严重及以上缺陷明细', subtitle: '危急与严重等级缺陷事件', params: { level: '严重' } })"
    >
      <div class="heavy">
        <div class="heavy__track">
          <button v-for="(e, i) in [...heavyEvents.slice(0, 9), ...heavyEvents.slice(0, 9)]" :key="i" class="heavy__row" @click="drillEvent(e)">
            <i class="heavy__dot" :class="e.levelType"></i>
            <span class="heavy__type">{{ e.type }}</span>
            <span class="heavy__level" :class="e.levelType">{{ e.level }}</span>
            <span class="heavy__time">{{ e.time }}</span>
            <span class="heavy__pos">{{ e.farm.replace('风电场', '') }} {{ e.turbine }}</span>
          </button>
        </div>
      </div>
    </Panel>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import Panel from './Panel.vue';
import Chart from './Chart.vue';
import { defectTypeRank, defectPartRank, defectLevelRank, orderTrend, heavyEvents } from '../mock/data.js';

const emit = defineEmits(['drill']);
const maxType = Math.max(...defectTypeRank.map((t) => t.value));

function drill(item) { emit('drill', { ...item, params: { ...(item.params || {}) } }); }

function drillType(t) {
  drill({
    kind: 'event-layer',
    title: `${t.name} 缺陷明细`,
    subtitle: `全集群共 ${t.value} 处，含全部机组与场站`,
    params: { type: t.name },
  });
}
function drillEvent(e) {
  drill({ kind: 'defect-detail', title: `${e.type} 详情`, subtitle: `${e.farm} ${e.turbine} · ${e.time}`, params: { eventId: e.id } });
}
function onPartClick(p) {
  drill({
    kind: 'event-layer',
    title: `${p.name} 部件缺陷明细`,
    subtitle: `占全部缺陷 ${defectPartRank.find((x) => x.name === p.name)?.pct}%`,
    params: { part: p.name },
  });
}
function onOrderClick(p) {
  const d = orderTrend[p.dataIndex];
  if (!d) return;
  drill({
    kind: 'order-layer',
    title: `${d.full} 工单明细`,
    subtitle: `当日新增 ${d.created} 单，闭环 ${d.closed} 单`,
    params: { day: d.full },
  });
}

const partOption = computed(() => ({
  tooltip: { trigger: 'item', formatter: '{b}: {c}%' },
  legend: {
    right: 8, top: 'center', orient: 'vertical',
    textStyle: { color: '#9fd8ec', fontSize: 12 },
    itemWidth: 10, itemHeight: 10,
    formatter: (n) => `${n}  ${defectPartRank.find((p) => p.name === n)?.pct}%`,
  },
  series: [{
    type: 'pie',
    radius: ['52%', '74%'],
    center: ['34%', '50%'],
    label: { show: true, position: 'center', formatter: '部件\n构成', color: '#acf1ff', fontSize: 13, lineHeight: 18 },
    itemStyle: { borderColor: '#06121f', borderWidth: 2, shadowBlur: 12, shadowColor: 'rgba(53,224,230,0.35)' },
    data: defectPartRank.map((p, i) => ({
      name: p.name,
      value: p.pct,
      itemStyle: { color: ['#35e0e6', '#2e9fb9', '#ffb020', '#8e6bd1'][i] },
    })),
  }],
}));

const orderOption = computed(() => ({
  grid: { left: 32, right: 10, top: 14, bottom: 22 },
  tooltip: { trigger: 'axis' },
  xAxis: {
    type: 'category',
    data: orderTrend.map((d) => d.date),
    axisLabel: { color: '#6fa9c4', fontSize: 10, interval: 5 },
    axisLine: { lineStyle: { color: 'rgba(111,169,196,0.4)' } },
    axisTick: { show: false },
  },
  yAxis: {
    type: 'value',
    splitLine: { lineStyle: { color: 'rgba(53,224,230,0.08)' } },
    axisLabel: { color: '#6fa9c4', fontSize: 10 },
  },
  series: [{
    type: 'bar',
    data: orderTrend.map((d) => d.created),
    barWidth: '45%',
    itemStyle: {
      borderRadius: [2, 2, 0, 0],
      color: {
        type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
        colorStops: [
          { offset: 0, color: '#acf1ff' },
          { offset: 1, color: 'rgba(30,98,141,0.3)' },
        ],
      },
      shadowColor: 'rgba(53,224,230,0.5)', shadowBlur: 8,
    },
  }],
}));
void defectLevelRank;
</script>

<style scoped>
.col { display: flex; flex-direction: column; gap: 12px; height: 100%; min-height: 0; }
.p-erank { flex: 0 0 26%; }
.p-part { flex: 0 0 24%; }
.p-order { flex: 1; }
.p-heavy { flex: 0 0 24%; }

.erank { display: flex; flex-direction: column; justify-content: space-evenly; height: 100%; }
.erank__row {
  display: flex; align-items: center; gap: 8px; background: none; border: none;
  padding: 2px 4px; cursor: pointer; border-radius: 3px; transition: background 0.2s;
}
.erank__row:hover { background: rgba(53,224,230,0.1); }
.erank__name { width: 96px; font-size: 12px; color: #c4e6f5; text-align: left; white-space: nowrap; overflow: hidden; }
.erank__bar { flex: 1; height: 8px; background: rgba(53,224,230,0.08); }
.erank__bar i { display: block; height: 100%; background: linear-gradient(90deg, #1e628d, #35e0e6); box-shadow: 0 0 8px rgba(53,224,230,0.6); }
.erank__val { width: 64px; text-align: right; font-size: 13px; color: #acf1ff; font-family: 'DIN Alternate', 'Bahnschrift', sans-serif; }
.erank__val em { font-style: normal; font-size: 10px; color: #6fa9c4; margin-left: 2px; }
.erank__go { width: 10px; color: #35e0e6; font-size: 13px; opacity: 0; transition: opacity 0.2s; }
.erank__row:hover .erank__go { opacity: 1; }

.heavy { height: 100%; overflow: hidden; position: relative; }
.heavy__track { animation: scrollY 18s linear infinite; }
.heavy:hover .heavy__track { animation-play-state: paused; }
@keyframes scrollY { from { transform: translateY(0); } to { transform: translateY(-50%); } }
.heavy__row {
  display: flex; align-items: center; gap: 6px; height: 30px; width: 100%;
  font-size: 12px; border: none; background: none; cursor: pointer;
  border-bottom: 1px dashed rgba(53,224,230,0.12); text-align: left;
}
.heavy__row:hover { background: rgba(53,224,230,0.08); }
.heavy__dot { width: 6px; height: 6px; border-radius: 50%; flex: none; }
.heavy__dot.danger { background: #ff4d5e; box-shadow: 0 0 6px #ff4d5e; }
.heavy__dot.warn { background: #ffb020; box-shadow: 0 0 6px #ffb020; }
.heavy__dot.info { background: #35e0e6; box-shadow: 0 0 6px #35e0e6; }
.heavy__type { color: #d8f6ff; width: 76px; }
.heavy__level { width: 34px; text-align: center; font-size: 10px; padding: 1px 0; }
.heavy__level.danger { color: #ff4d5e; background: rgba(255,77,94,0.15); border: 1px solid rgba(255,77,94,0.4); }
.heavy__level.warn { color: #ffb020; background: rgba(255,176,32,0.12); border: 1px solid rgba(255,176,32,0.4); }
.heavy__level.info { color: #35e0e6; background: rgba(53,224,230,0.1); border: 1px solid rgba(53,224,230,0.35); }
.heavy__time { color: #6fa9c4; width: 70px; }
.heavy__pos { color: #9fd8ec; flex: 1; text-align: right; white-space: nowrap; overflow: hidden; }
</style>
