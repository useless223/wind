<template>
  <div class="page">
    <!-- 轨迹概览 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--5">
        <div class="stat-tile">
          <div class="stat-tile__label">可回放架次</div>
          <div class="stat-tile__value">{{ replayable.length }}<em>架次</em></div>
          <div class="stat-tile__sub">近 30 天含轨迹的机位巡检</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">航点总数</div>
          <div class="stat-tile__value">{{ track.points.length }}<em>点</em></div>
          <div class="stat-tile__sub">1 Hz 采样，{{ track.duration }} 分钟航程</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">作业高度范围</div>
          <div class="stat-tile__value">{{ minAlt }}<em>~ {{ maxAlt }} m</em></div>
          <div class="stat-tile__sub">叶根至叶尖全覆盖</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">水平作业半径</div>
          <div class="stat-tile__value">{{ radius }}<em>m</em></div>
          <div class="stat-tile__sub">满足叶轮包络外 80 m 安全距离</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">作业时段平均风速</div>
          <div class="stat-tile__value">{{ avgWind }}<em>m/s</em></div>
          <div class="stat-tile__sub">抗风上限 {{ drone.maxWind }} m/s</div>
        </div>
      </div>
    </AppCard>

    <div class="cols cols--1-2">
      <!-- 轨迹平面图 -->
      <AppCard :title="`${track.turbine.field} ${track.turbine.code} 机位飞行轨迹`" :extra="`${drone.id} · 叶片三面环绕`">
        <div class="mini-map">
          <svg viewBox="0 0 340 340" preserveAspectRatio="xMidYMid meet">
            <!-- 网格 -->
            <g stroke="#eaf0f6" stroke-width="1">
              <line v-for="i in 6" :key="'v' + i" :x1="i * 48.5" y1="0" :x2="i * 48.5" y2="340" />
              <line v-for="i in 6" :key="'h' + i" x1="0" :y1="i * 48.5" x2="340" :y2="i * 48.5" />
            </g>
            <!-- 安全距离圈 / 叶轮包络 -->
            <circle :cx="170" :cy="170" :r="rotorR" fill="none" stroke="#dbe6f0" stroke-dasharray="4 3" />
            <circle :cx="170" :cy="170" :r="sweepR" fill="rgba(22,104,220,0.05)" stroke="#1668dc" stroke-opacity="0.35" stroke-dasharray="3 3" />
            <!-- 完整轨迹 -->
            <polyline :points="fullPath" fill="none" stroke="#cfdce8" stroke-width="2" />
            <!-- 已飞轨迹 -->
            <polyline :points="donePath" fill="none" stroke="#1668dc" stroke-width="2.6" stroke-linejoin="round" />
            <!-- 航点 -->
            <circle v-for="(p, i) in svgPoints" :key="i" :cx="p.x" :cy="p.y" r="2" :fill="p.color" />
            <!-- 当前位置 -->
            <circle :cx="cur.x" :cy="cur.y" r="6" fill="none" stroke="#ff4d5e" stroke-width="1.6" />
            <circle :cx="cur.x" :cy="cur.y" r="2.6" fill="#ff4d5e" />
            <!-- 塔筒中心 -->
            <circle cx="170" cy="170" r="3.4" fill="#1f2d3d" />
          </svg>
          <div class="mini-map__legend">
            <span><i style="background:#1668dc"></i>已飞轨迹</span>
            <span><i style="background:#cfdce8"></i>未飞航点</span>
            <span><i style="background:#ff4d5e"></i>当前位置</span>
            <span>颜色越亮 → 高度越高</span>
          </div>
        </div>

        <div class="play">
          <button class="btn btn--sm" @click="togglePlay">{{ playing ? '⏸ 暂停' : '▶ 回放' }}</button>
          <input v-model.number="progress" type="range" min="0" :max="track.points.length - 1" step="1" />
          <span class="mono">{{ progress + 1 }} / {{ track.points.length }}</span>
          <span class="mono muted">{{ curPoint.t }}</span>
        </div>
      </AppCard>

      <!-- 参数与剖面 -->
      <div class="stack">
        <AppCard title="轨迹参数">
          <div class="filters filters--inline">
            <label class="filters__item"><span>风场</span>
              <select v-model="farmId">
                <option v-for="x in farmsWithSortie" :key="x.id" :value="x.id">{{ x.name }}</option>
              </select>
            </label>
            <label class="filters__item"><span>机位</span>
              <select v-model="turbineId">
                <option v-for="t in turbineOptions" :key="t.id" :value="t.id">{{ t.code }} · {{ t.model }}</option>
              </select>
            </label>
            <label class="filters__item"><span>执行设备</span>
              <select v-model="droneId">
                <option v-for="d in DRONES" :key="d.id" :value="d.id">{{ d.name }}</option>
              </select>
            </label>
          </div>
          <dl class="kv">
            <div><dt>机位坐标</dt><dd class="mono">{{ track.turbine.lng }}, {{ track.turbine.lat }}</dd></div>
            <div><dt>机组型号</dt><dd>{{ track.turbine.model }}</dd></div>
            <div><dt>执行航线</dt><dd>叶片三面环绕（叶根→叶尖）</dd></div>
            <div><dt>关联架次</dt><dd class="mono">{{ lastSortie ? lastSortie.id : '—' }}</dd></div>
            <div><dt>架次时间</dt><dd class="mono">{{ lastSortie ? fmt(lastSortie.at) : '—' }}</dd></div>
            <div><dt>采集影像</dt><dd class="mono">{{ lastSortie ? lastSortie.photos + ' 张' : '—' }}</dd></div>
          </dl>
        </AppCard>

        <AppCard title="高度剖面" extra="横轴航点序号 · 纵轴相对高度 m">
          <div class="chart-box chart-box--sm"><Chart :option="altOption" /></div>
        </AppCard>
      </div>
    </div>

    <!-- 航点明细 -->
    <AppCard title="航点明细" :extra="`共 ${track.points.length} 个航点`">
      <DataTable :columns="columns" :rows="pagedPoints" :total="track.points.length" :page="page" :page-size="12" @update:page="page = $event">
        <template #cell-i="{ row }">#{{ row.i + 1 }}</template>
        <template #cell-alt="{ row }">
          <div class="bar"><i :style="{ width: (row.alt / 130) * 100 + '%' }"></i><span>{{ row.alt }} m</span></div>
        </template>
      </DataTable>
    </AppCard>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import AppCard from '../../components/AppCard.vue';
import DataTable from '../../components/DataTable.vue';
import Chart from '../../screen/Chart.vue';
import { flightTrack } from '../../mock/iot.js';
import { sorties, DRONES } from '../../mock/patrol.js';
import { farms, turbines, turbineById, farmById } from '../../mock/farm.js';

void turbineById;

/** 有架次记录的机位（可按轨迹回放的机位） */
const replayable = computed(() => {
  const seen = new Set();
  return sorties.filter((s) => s.turbineId && !seen.has(s.turbineId) && seen.add(s.turbineId))
    .sort((a, b) => b.at - a.at);
});
const farmIds = [...new Set(replayable.value.map((s) => s.farmId))];
const farmsWithSortie = computed(() => farms.filter((x) => farmIds.includes(x.id)));

const farmId = ref(farmIds[0]);
const turbineId = ref(replayable.value.find((s) => s.farmId === farmIds[0])?.turbineId);
const droneId = ref('UAV-01');

const turbineOptions = computed(() => turbines.filter((t) => t.farmId === farmId.value
  && replayable.value.some((s) => s.turbineId === t.id)));

watch(farmId, () => {
  const first = turbineOptions.value[0];
  if (first && !turbineOptions.value.some((t) => t.id === turbineId.value)) turbineId.value = first.id;
});
watch(turbineId, () => { progress.value = 0; });

const track = computed(() => {
  const raw = flightTrack(turbineId.value, droneId.value);
  return {
    ...raw,
    turbine: { ...raw.turbine, field: farmById[raw.turbine.farmId]?.short || '', code: raw.turbine.code },
  };
});
const drone = computed(() => DRONES.find((d) => d.id === droneId.value) || DRONES[0]);
const lastSortie = computed(() => replayable.value.find((s) => s.turbineId === turbineId.value) || null);

const minAlt = computed(() => Math.min(...track.value.points.map((p) => p.alt)).toFixed(0));
const maxAlt = computed(() => Math.max(...track.value.points.map((p) => p.alt)).toFixed(0));
const radius = computed(() => {
  const t = track.value.turbine;
  const max = Math.max(...track.value.points.map((p) => Math.hypot((p.lng - t.lng) * 83300, (p.lat - t.lat) * 111000)));
  return max.toFixed(0);
});
const avgWind = computed(() => (track.value.points.reduce((s, p) => s + p.wind, 0) / track.value.points.length).toFixed(1));

/* 平面图：经纬度 → SVG 坐标 */
const SIZE = 340;
const half = computed(() => {
  const t = track.value.turbine;
  const maxM = Math.max(...track.value.points.map((p) => Math.hypot((p.lng - t.lng) * 83300, (p.lat - t.lat) * 111000)));
  return Math.max(maxM * 1.22, 70);
});
const svgPoints = computed(() => {
  const t = track.value.turbine;
  const scale = (SIZE / 2 - 16) / half.value;
  return track.value.points.map((p) => {
    const dx = (p.lng - t.lng) * 83300;
    const dy = (p.lat - t.lat) * 111000;
    const k = p.alt / 126;
    return {
      x: 170 + dx * scale,
      y: 170 - dy * scale,
      color: `hsl(${200 - k * 175}, 78%, ${34 + k * 26}%)`,
    };
  });
});
const fullPath = computed(() => svgPoints.value.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
const donePath = computed(() => fullPath.value.split(' ').slice(0, progress.value + 1).join(' '));
const cur = computed(() => svgPoints.value[progress.value] || svgPoints.value[0]);
const curPoint = computed(() => track.value.points[progress.value] || track.value.points[0]);
const rotorR = computed(() => (((track.value.turbine.rotor / 2) * (SIZE / 2 - 16)) / half.value).toFixed(1));
const sweepR = computed(() => (((track.value.turbine.rotor / 2 + 80) * (SIZE / 2 - 16)) / half.value).toFixed(1));

const progress = ref(0);
const playing = ref(false);
let timer = 0;
function togglePlay() {
  playing.value = !playing.value;
  if (playing.value) {
    if (progress.value >= track.value.points.length - 1) progress.value = 0;
    timer = setInterval(() => {
      if (progress.value >= track.value.points.length - 1) { stopPlay(); return; }
      progress.value++;
    }, 90);
  } else stopPlay();
}
function stopPlay() { playing.value = false; clearInterval(timer); }
onBeforeUnmount(() => clearInterval(timer));

const columns = [
  { key: 'i', title: '航点', width: 84, mono: true },
  { key: 't', title: '采样时间', width: 130, mono: true },
  { key: 'lng', title: '经度', width: 120, mono: true },
  { key: 'lat', title: '纬度', width: 120, mono: true },
  { key: 'alt', title: '相对高度', width: 200 },
  { key: 'wind', title: '风速 m/s', width: 100, mono: true, align: 'right' },
];
const page = ref(1);
const pagedPoints = computed(() => track.value.points.slice((page.value - 1) * 12, page.value * 12));

const altOption = computed(() => {
  const list = track.value.points;
  return {
    grid: { left: 40, right: 12, top: 12, bottom: 24 },
    tooltip: { trigger: 'axis', formatter: (p) => `航点 #${Number(p[0].axisValue) + 1}<br/>相对高度 ${p[0].data} m` },
    xAxis: {
      type: 'category', data: list.map((p) => p.i), boundaryGap: false,
      axisLabel: { color: '#98a6b7', fontSize: 10, interval: 14 },
      axisLine: { lineStyle: { color: '#eef2f5' } }, axisTick: { show: false },
    },
    yAxis: { type: 'value', axisLabel: { color: '#98a6b7', fontSize: 10 }, splitLine: { lineStyle: { color: '#f2f5f8' } } },
    series: [{
      type: 'line', smooth: true, symbol: 'none', data: list.map((p) => p.alt),
      lineStyle: { color: '#1668dc', width: 2 },
      areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(22,104,220,0.3)' }, { offset: 1, color: 'rgba(22,104,220,0.02)' }] } },
    }],
  };
});

function fmt(d) {
  const x = new Date(d);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(x.getMonth() + 1)}-${p(x.getDate())} ${p(x.getHours())}:${p(x.getMinutes())}`;
}
</script>

<style scoped>
.stack { display: flex; flex-direction: column; gap: 14px; flex: 2; min-width: 0; }
.mini-map { position: relative; }
.mini-map svg { width: 100%; max-width: 380px; height: auto; display: block; margin: 0 auto; }
.mini-map__legend {
  display: flex; flex-wrap: wrap; gap: 12px; justify-content: center;
  font-size: 11.5px; color: #98a6b7; margin-top: 6px;
}
.mini-map__legend i { display: inline-block; width: 12px; height: 3px; margin-right: 4px; vertical-align: middle; }
.play { display: flex; align-items: center; gap: 10px; margin-top: 10px; }
.play input[type='range'] { flex: 1; }
.filters--inline { box-shadow: none; background: #fafcfd; border: 1px solid #eef2f5; padding: 10px 12px; margin-bottom: 10px; }
.bar { position: relative; height: 16px; background: #f0f4f8; border-radius: 8px; overflow: hidden; }
.bar i { position: absolute; left: 0; top: 0; bottom: 0; background: linear-gradient(90deg, #1668dc, #35c6de); }
.bar span { position: absolute; left: 8px; top: 0; line-height: 16px; font-size: 11px; color: #1f2d3d; }
</style>
