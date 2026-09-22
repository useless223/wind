<template>
  <div class="page">
    <!-- 指标 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">电子围栏</div>
          <div class="stat-tile__value">{{ g.fences }}<em>个</em></div>
          <div class="stat-tile__sub">每个风场一个作业围栏</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">围栏总面积</div>
          <div class="stat-tile__value">{{ g.fenceArea }}<em>km²</em></div>
          <div class="stat-tile__sub">按机位包围盒外扩 250 m 生成</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">禁飞 / 限飞区</div>
          <div class="stat-tile__value stat-tile__value--orange">{{ g.noFlyZones }}<em>处</em></div>
          <div class="stat-tile__sub">禁止飞入 {{ forbidCount }} 处 · 限高飞越 {{ g.noFlyZones - forbidCount }} 处</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">统一限飞高度</div>
          <div class="stat-tile__value">150<em>m</em></div>
          <div class="stat-tile__sub">轮毂 110 m + 40 m 安全余量</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">风力作业上限</div>
          <div class="stat-tile__value">12<em>m/s</em></div>
          <div class="stat-tile__sub">超限自动返航（M350 RTK）</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">围栏最近更新</div>
          <div class="stat-tile__value" style="font-size:17px">{{ g.lastSurvey }}</div>
          <div class="stat-tile__sub">坐标点已全部校验（{{ g.checked }} / {{ g.points }}）</div>
        </div>
      </div>
    </AppCard>

    <div class="cols cols--1-2">
      <!-- 围栏列表 -->
      <AppCard title="作业围栏列表" extra="点击切换">
        <div class="flist">
          <button
            v-for="f in fences" :key="f.id"
            class="fitem" :class="{ on: f.farmId === active.farmId }"
            @click="select(f.farmId)"
          >
            <div class="fitem__head">
              <b>{{ f.short }}</b>
              <span class="tag" :style="{ color: '#16a34a', borderColor: '#16a34a55', background: '#16a34a14' }">{{ f.status }}</span>
            </div>
            <div class="fitem__meta">
              <span>{{ f.areaKm2 }} km²</span>
              <span>周长 {{ f.perimeter }} km</span>
              <span>{{ f.turbineCount }} 台机位</span>
            </div>
            <div class="fitem__meta">
              <span>{{ f.version }}</span>
              <span>更新 {{ f.updatedAt }}</span>
            </div>
          </button>
        </div>
      </AppCard>

      <!-- 围栏平面图 -->
      <div class="stack">
        <AppCard :title="`${active.name}`" :extra="`场址中心 ${active.center.lng}, ${active.center.lat}`">
          <div class="map">
            <svg :viewBox="`0 0 480 360`">
              <!-- 网格 -->
              <g stroke="#eef3f8" stroke-width="1">
                <line v-for="i in 11" :key="'v' + i" :x1="i * 40" y1="0" :x2="i * 40" y2="360" />
                <line v-for="i in 8" :key="'h' + i" x1="0" :y1="i * 40" x2="480" :y2="i * 40" />
              </g>
              <!-- 禁飞区 -->
              <g v-for="z in activeZones" :key="z.id">
                <circle
                  :cx="pt(z.lng, z.lat).x" :cy="pt(z.lng, z.lat).y" :r="z.radiusM * scale"
                  fill="rgba(255,77,94,0.08)" stroke="#ff4d5e" stroke-opacity="0.5" stroke-dasharray="4 3"
                />
                <text :x="pt(z.lng, z.lat).x" :y="pt(z.lng, z.lat).y - z.radiusM * scale - 4" class="map__zone">{{ z.type }}</text>
              </g>
              <!-- 围栏多边形 -->
              <polygon :points="fencePath" fill="rgba(22,104,220,0.06)" stroke="#1668dc" stroke-width="2" />
              <polygon :points="fencePathOuter" fill="none" stroke="#1668dc" stroke-opacity="0.3" stroke-dasharray="5 4" />
              <!-- 机位 -->
              <g v-for="t in activeTurbines" :key="t.id">
                <circle :cx="pt(t.lng, t.lat).x" :cy="pt(t.lng, t.lat).y" r="3.2" :fill="statusMeta[t.status].color" />
              </g>
              <!-- 场址中心 -->
              <circle :cx="240" :cy="180" r="4" fill="none" stroke="#1f2d3d" stroke-width="1.4" />
            </svg>
            <div class="map__legend">
              <span><i style="background:#1668dc"></i>作业围栏</span>
              <span><i style="background:#ff4d5e"></i>禁飞 / 限飞区</span>
              <span><i style="background:#21E6A1"></i>运行机位</span>
              <span><i style="background:#FFB020"></i>检修机位</span>
              <span><i style="background:#FF4D5E"></i>故障机位</span>
            </div>
          </div>
        </AppCard>

        <AppCard title="围栏规则" :extra="`版本 ${active.version} · ${active.operator}`">
          <DataTable :columns="ruleColumns" :rows="active.rules" :total="active.rules.length" :page="1" :page-size="8" :show-pager="false" />
        </AppCard>
      </div>
    </div>

    <!-- 禁飞区 -->
    <AppCard title="禁飞 / 限飞区台账" :extra="`共 ${zones.length} 处 · 数据来源为空域主管部门备案`">
      <div class="filters filters--inline">
        <label class="filters__item"><span>风场</span>
          <select v-model="f.farm">
            <option value="">全部</option>
            <option v-for="x in fences" :key="x.farmId" :value="x.farmId">{{ x.name }}</option>
          </select>
        </label>
        <label class="filters__item"><span>管控等级</span>
          <select v-model="f.level">
            <option value="">全部</option>
            <option value="禁止飞入">禁止飞入</option>
            <option value="限高飞越">限高飞越</option>
            <option value="季节性禁飞">季节性禁飞</option>
          </select>
        </label>
        <span class="filters__spacer"></span>
        <span class="muted">共 {{ filteredZones.length }} 处</span>
      </div>
      <DataTable :columns="zoneColumns" :rows="filteredZones" :total="filteredZones.length" :page="1" :page-size="18" :show-pager="false">
        <template #cell-name="{ row }"><b>{{ row.name }}</b></template>
        <template #cell-level="{ row }">
          <span class="tag" :style="levelStyle(row.level)">{{ row.level }}</span>
        </template>
        <template #cell-radiusM="{ row }">{{ row.radiusM }} m</template>
      </DataTable>
    </AppCard>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import AppCard from '../../components/AppCard.vue';
import DataTable from '../../components/DataTable.vue';
import { fences, noFlyZones, gisSummary as g } from '../../mock/gis.js';
import { turbines, statusMeta } from '../../mock/farm.js';

const route = useRoute();
const M_LNG = 83300;
const M_LAT = 111000;

const forbidCount = noFlyZones.filter((z) => z.level === '禁止飞入').length;

const currentFarm = ref(route.query.farm && fences.some((x) => x.farmId === route.query.farm) ? route.query.farm : fences[0].farmId);
const active = computed(() => fences.find((x) => x.farmId === currentFarm.value) || fences[0]);
const activeZones = computed(() => noFlyZones.filter((z) => z.farmId === active.value.farmId));
const activeTurbines = computed(() => turbines.filter((t) => t.farmId === active.value.farmId));

/** 投影比例：像素 / 米（以围栏与禁飞区的最远范围适配画布） */
const scale = computed(() => {
  const maxM = Math.max(
    active.value.rxM,
    active.value.ryM,
    ...activeZones.value.map((z) => Math.hypot((z.lng - active.value.center.lng) * M_LNG, (z.lat - active.value.center.lat) * M_LAT) + z.radiusM),
  );
  return 190 / maxM;
});

function pt(lng, lat) {
  const c = active.value.center;
  return {
    x: 240 + (lng - c.lng) * M_LNG * scale.value,
    y: 180 - (lat - c.lat) * M_LAT * scale.value,
  };
}
const fencePath = computed(() => active.value.points.map((p) => { const q = pt(p.lng, p.lat); return `${q.x.toFixed(1)},${q.y.toFixed(1)}`; }).join(' '));
const fencePathOuter = computed(() => active.value.points.map((p) => {
  const c = active.value.center;
  const dx = (p.lng - c.lng) * M_LNG * 1.08;
  const dy = (p.lat - c.lat) * M_LAT * 1.08;
  return `${(240 + dx * scale.value).toFixed(1)},${(180 - dy * scale.value).toFixed(1)}`;
}).join(' '));

const ruleColumns = [
  { key: 'name', title: '规则项', width: 150 },
  { key: 'value', title: '限值', width: 140 },
  { key: 'desc', title: '说明', width: 460 },
];
const zoneColumns = [
  { key: 'name', title: '区域名称', width: 240 },
  { key: 'farmName', title: '所属风场', width: 180 },
  { key: 'type', title: '类型', width: 160 },
  { key: 'level', title: '管控等级', width: 120 },
  { key: 'radiusM', title: '半径', width: 88, mono: true, align: 'right' },
  { key: 'alt', title: '限高 m', width: 92, mono: true, align: 'right' },
  { key: 'season', title: '生效时段', width: 180 },
  { key: 'lng', title: '经度', width: 110, mono: true },
  { key: 'lat', title: '纬度', width: 110, mono: true },
  { key: 'status', title: '状态', width: 104 },
  { key: 'source', title: '数据来源', width: 150 },
];

const f = ref({ farm: '', level: '' });
const zones = noFlyZones;
const filteredZones = computed(() => zones.filter((z) => (!f.value.farm || z.farmId === f.value.farm) && (!f.value.level || z.level === f.value.level)));

function select(id) { currentFarm.value = id; }
function levelStyle(level) {
  const c = { 禁止飞入: '#ff4d5e', 限高飞越: '#f59e0b', 季节性禁飞: '#7c3aed' }[level] || '#98a6b7';
  return { color: c, borderColor: c + '55', background: c + '14' };
}
</script>

<style scoped>
.flist { display: flex; flex-direction: column; gap: 8px; }
.fitem { text-align: left; cursor: pointer; border: 1px solid #eef2f5; background: #fff; border-radius: 8px; padding: 10px 12px; transition: all 0.15s; }
.fitem:hover { border-color: #1668dc; }
.fitem.on { border-color: #1668dc; background: #f2f7fe; box-shadow: 0 2px 8px rgba(22, 104, 220, 0.1); }
.fitem__head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.fitem__head b { font-size: 13.5px; color: #1f2d3d; }
.fitem__head .tag { margin-left: auto; }
.fitem__meta { display: flex; gap: 12px; font-size: 11.5px; color: #98a6b7; }
.stack { display: flex; flex-direction: column; gap: 14px; }
.map svg { width: 100%; height: auto; max-height: 400px; }
.map__zone { font-size: 9px; fill: #ff4d5e; text-anchor: middle; }
.map__legend { display: flex; flex-wrap: wrap; gap: 14px; justify-content: center; font-size: 11.5px; color: #98a6b7; margin-top: 6px; }
.map__legend i { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 4px; vertical-align: middle; }
.filters--inline { box-shadow: none; background: #fafcfd; border: 1px solid #eef2f5; padding: 10px 12px; margin-bottom: 10px; }
</style>
