<template>
  <div class="page">
    <!-- 汇总 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">风场数量</div>
          <div class="stat-tile__value">{{ g.farms }}<em>个</em></div>
          <div class="stat-tile__sub">张家口坝上风电基地</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">在运机组</div>
          <div class="stat-tile__value">{{ cluster.turbines }}<em>台</em></div>
          <div class="stat-tile__sub">装机 {{ cluster.capacity }} MW</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">电子围栏面积</div>
          <div class="stat-tile__value">{{ g.fenceArea }}<em>km²</em></div>
          <div class="stat-tile__sub">{{ g.fences }} 个作业围栏</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">禁飞 / 限飞区</div>
          <div class="stat-tile__value stat-tile__value--orange">{{ g.noFlyZones }}<em>处</em></div>
          <div class="stat-tile__sub">升压站净空、村庄、候鸟通道等</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">坐标点总数</div>
          <div class="stat-tile__value">{{ g.points }}<em>个</em></div>
          <div class="stat-tile__sub">机位 {{ g.turbinePoints }} · 其他 {{ g.extraPoints }}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">集群年平均风速</div>
          <div class="stat-tile__value">{{ cluster.avgWind }}<em>m/s</em></div>
          <div class="stat-tile__sub">设计年利用小时 {{ cluster.avgDesignHours }} h</div>
        </div>
      </div>
    </AppCard>

    <!-- 风场卡片 -->
    <AppCard title="风场台账" extra="点击卡片查看风场档案与机组清单">
      <div class="farms">
        <button v-for="f in farms" :key="f.id" class="farm" @click="open(f)">
          <div class="farm__head">
            <b>{{ f.name }}</b>
            <span class="farm__county">{{ f.county }}</span>
          </div>
          <!-- 机位布点示意（按真实 rows × cols 排布） -->
          <svg class="farm__map" :viewBox="`0 0 ${f.cols * 20 + 20} ${f.rows * 20 + 20}`">
            <g v-for="t in f.turbines" :key="t.id">
              <circle
                :cx="10 + t.col * 20 + 10" :cy="10 + t.row * 20 + 10" r="4.6"
                :fill="statusMeta[t.status].color" :fill-opacity="t.status === 'run' ? 0.85 : 1"
                :stroke="t.status === 'run' ? '#cfe8f5' : statusMeta[t.status].color"
                stroke-width="1"
              />
            </g>
          </svg>
          <div class="farm__vals">
            <span><em>{{ f.count }}</em>台 · {{ f.capacity }} MW</span>
            <span>{{ f.commissioned }} 投产</span>
          </div>
          <div class="farm__models">{{ f.models.join(' / ') }}</div>
          <div class="farm__foot">
            <span>围栏 {{ fenceArea(f.id) }} km²</span>
            <span>设计 {{ f.designHours }} h</span>
            <span>Weibull k={{ f.weibull.k }} c={{ f.weibull.c }}</span>
          </div>
        </button>
      </div>
    </AppCard>

    <!-- 对比表 -->
    <AppCard title="风场参数对比" extra="经纬度与机位排布取自公开资料，机组状态为仿真数据">
      <DataTable :columns="columns" :rows="rows" :total="rows.length" :page="1" :page-size="10" :show-pager="false" clickable @row-click="open">
        <template #cell-name="{ row }"><b>{{ row.name }}</b></template>
        <template #cell-wind="{ row }">{{ row.avgWind }} m/s</template>
        <template #cell-cover="{ row }">
          <div class="bar bar--green"><i :style="{ width: row.cover + '%' }"></i><span>{{ row.cover }}%</span></div>
        </template>
        <template #cell-health="{ row }">
          <div class="bar"><i :style="{ width: row.health + '%', background: row.health >= 85 ? '#16a34a' : row.health >= 78 ? '#f59e0b' : '#ff4d5e' }"></i><span>{{ row.health }}</span></div>
        </template>
      </DataTable>
    </AppCard>

    <!-- 风场档案 -->
    <AppDrawer v-model="drawer" :title="current ? current.name : ''" :subtitle="current ? `${current.county} · ${current.count} 台机组 · ${current.capacity} MW` : ''" :width="1020">
      <template v-if="current">
        <div class="sec-title">风场档案</div>
        <dl class="kv kv--3">
          <div><dt>风场编号</dt><dd class="mono">{{ current.id }}</dd></div>
          <div><dt>行政区划</dt><dd>{{ current.county }}</dd></div>
          <div><dt>场址中心</dt><dd class="mono">{{ current.lng }}, {{ current.lat }}</dd></div>
          <div><dt>场址海拔</dt><dd class="mono">{{ current.altitude }} m</dd></div>
          <div><dt>装机容量</dt><dd class="mono">{{ current.capacity }} MW</dd></div>
          <div><dt>机组台数</dt><dd class="mono">{{ current.count }} 台</dd></div>
          <div><dt>机型</dt><dd>{{ current.models.join(' / ') }}</dd></div>
          <div><dt>投产时间</dt><dd>{{ current.commissioned }}</dd></div>
          <div><dt>机位排布</dt><dd class="mono">{{ current.rows }} 行 × {{ current.cols }} 列</dd></div>
          <div><dt>集电线路</dt><dd class="mono">{{ current.feeder }} 回</dd></div>
          <div><dt>设计年利用小时</dt><dd class="mono">{{ current.designHours }} h</dd></div>
          <div><dt>轮毂高度风速分布</dt><dd class="mono">Weibull k={{ current.weibull.k }} · c={{ current.weibull.c }} m/s</dd></div>
          <div><dt>年平均风速</dt><dd class="mono">{{ (current.weibull.c * 0.8862).toFixed(2) }} m/s</dd></div>
          <div><dt>电子围栏面积</dt><dd class="mono">{{ fenceArea(current.id) }} km²</dd></div>
          <div><dt>健康度均分</dt><dd class="mono">{{ healthOf(current.id) }} 分</dd></div>
        </dl>

        <div class="sec-title" style="margin-top:16px">电子围栏规则</div>
        <DataTable :columns="ruleColumns" :rows="fenceOf(current.id).rules" :total="5" :page="1" :page-size="8" :show-pager="false" />
        <div class="muted" style="font-size:11.5px;margin-top:8px">
          围栏版本 {{ fenceOf(current.id).version }} · 更新于 {{ fenceOf(current.id).updatedAt }} · {{ fenceOf(current.id).operator }} · 周长 {{ fenceOf(current.id).perimeter }} km
        </div>

        <div class="sec-title" style="margin-top:16px">机组清单 <em>{{ current.count }} 台</em></div>
        <DataTable :columns="turbineColumns" :rows="turbineRows" :total="turbineRows.length" :page="page" :page-size="10" @update:page="page = $event">
          <template #cell-status="{ row }">
            <span class="dot" :style="{ background: row.color }"></span>{{ row.statusLabel }}
          </template>
        </DataTable>
      </template>
      <template #footer>
        <button class="btn btn--sm" @click="goTurbines">在机组台账中查看</button>
        <button class="btn btn--sm" @click="goEvents">该风场缺陷事件</button>
        <button class="btn btn--sm" @click="goOrders">该风场工单</button>
        <button class="btn btn--sm" @click="goFence">查看电子围栏</button>
      </template>
    </AppDrawer>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import AppCard from '../../components/AppCard.vue';
import AppDrawer from '../../components/AppDrawer.vue';
import DataTable from '../../components/DataTable.vue';
import { farms, clusterSummary as cluster, statusMeta } from '../../mock/farm.js';
import { gisSummary as g, fences, fenceByFarm, geoPoints } from '../../mock/gis.js';
import { farmHealthRank, farmEffectRank } from '../../mock/analysis.js';

const router = useRouter();
const fenceOf = (id) => fenceByFarm[id];
const fenceArea = (id) => fenceByFarm[id]?.areaKm2 ?? '—';
const healthOf = (id) => farmHealthRank.find((x) => x.farmId === id)?.avg ?? '—';

const rows = computed(() => farms.map((f) => {
  const eff = farmEffectRank.find((x) => x.farmId === f.id);
  return {
    ...f,
    avgWind: (f.weibull.c * 0.8862).toFixed(2),
    coords: `${f.lng}, ${f.lat}`,
    cover: eff?.cover ?? 0,
    health: farmHealthRank.find((x) => x.farmId === f.id)?.avg ?? 0,
    fence: fenceArea(f.id),
    points: geoPoints.filter((p) => p.farmId === f.id).length,
  };
}));

const columns = [
  { key: 'name', title: '风场', width: 200 },
  { key: 'id', title: '编号', width: 76, mono: true },
  { key: 'county', title: '行政区划', width: 150 },
  { key: 'count', title: '台数', width: 66, mono: true, align: 'right' },
  { key: 'capacity', title: '装机 MW', width: 96, mono: true, align: 'right' },
  { key: 'models', title: '机型', width: 240 },
  { key: 'wind', title: '年均风速', width: 100, mono: true, align: 'right' },
  { key: 'coords', title: '场址中心', width: 180, mono: true },
  { key: 'fence', title: '围栏 km²', width: 92, mono: true, align: 'right' },
  { key: 'points', title: '坐标点', width: 84, mono: true, align: 'right' },
  { key: 'cover', title: '巡检覆盖率', width: 160 },
  { key: 'health', title: '健康度均分', width: 160 },
];
const ruleColumns = [
  { key: 'name', title: '规则项', width: 160 },
  { key: 'value', title: '限值', width: 150 },
  { key: 'desc', title: '说明', width: 480 },
];
const turbineColumns = [
  { key: 'code', title: '机位', width: 74, mono: true },
  { key: 'model', title: '机型', width: 132 },
  { key: 'rated', title: '额定 MW', width: 96, mono: true, align: 'right' },
  { key: 'feeder', title: '集电线路', width: 90, mono: true },
  { key: 'status', title: '机组状态', width: 100 },
  { key: 'lng', title: '经度', width: 108, mono: true },
  { key: 'lat', title: '纬度', width: 108, mono: true },
  { key: 'commissioned', title: '投产', width: 96, mono: true },
];

const drawer = ref(false);
const current = ref(null);
const page = ref(1);
const turbineRows = computed(() => (current.value ? current.value.turbines.map((t) => ({
  id: t.id, code: t.code, model: t.model, rated: t.rated, feeder: t.feeder,
  statusLabel: statusMeta[t.status].label, color: statusMeta[t.status].color,
  lng: t.lng, lat: t.lat, commissioned: t.commissioned,
})) : []));

function open(row) { current.value = row; page.value = 1; drawer.value = true; }
function goTurbines() { router.push({ path: '/iot/turbines', query: { farm: current.value.id } }); }
function goEvents() { router.push({ path: '/diz/events', query: { farm: current.value.id } }); }
function goOrders() { router.push({ path: '/biz/orders', query: { farm: current.value.id } }); }
function goFence() { router.push({ path: '/gis/fence', query: { farm: current.value.id } }); }
void fences;
</script>

<style scoped>
.farms { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.farm {
  text-align: left; cursor: pointer; border: 1px solid #eef2f5; border-radius: 10px;
  padding: 12px 14px; background: #fff; transition: all 0.18s;
}
.farm:hover { border-color: #1668dc; box-shadow: 0 4px 14px rgba(22, 104, 220, 0.1); }
.farm__head { display: flex; align-items: baseline; gap: 8px; }
.farm__head b { font-size: 15px; color: #1f2d3d; }
.farm__county { font-size: 11.5px; color: #98a6b7; }
.farm__map { width: 100%; max-height: 120px; margin: 8px 0; }
.farm__vals { display: flex; gap: 12px; font-size: 12.5px; color: #45566b; }
.farm__vals em { font-style: normal; font-size: 16px; color: #1668dc; font-weight: 600; font-family: 'DIN Alternate', 'Bahnschrift', sans-serif; }
.farm__models { font-size: 11.5px; color: #98a6b7; margin-top: 4px; }
.farm__foot { display: flex; flex-wrap: wrap; gap: 10px; font-size: 11px; color: #98a6b7; margin-top: 6px; border-top: 1px dashed #eef2f5; padding-top: 6px; }
.bar { position: relative; height: 16px; background: #f0f4f8; border-radius: 8px; overflow: hidden; }
.bar i { position: absolute; left: 0; top: 0; bottom: 0; }
.bar--green i { background: linear-gradient(90deg, #16a34a, #4ade80); }
.bar span { position: absolute; left: 8px; top: 0; line-height: 16px; font-size: 11px; color: #1f2d3d; }
.dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; margin-right: 6px; }
</style>
