<template>
  <div class="page">
    <!-- 实时指标 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">在运机组</div>
          <div class="stat-tile__value">{{ rt.running }}<em>/ {{ rt.total }} 台</em></div>
          <div class="stat-tile__sub">可用率 {{ rt.availability }}%</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">装机容量</div>
          <div class="stat-tile__value">{{ cluster.capacity }}<em>MW</em></div>
          <div class="stat-tile__sub">{{ cluster.farms }} 个风场 · {{ cluster.turbines }} 台机组</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">实时总出力</div>
          <div class="stat-tile__value stat-tile__value--blue">{{ rt.power }}<em>MW</em></div>
          <div class="stat-tile__sub">负荷率 {{ rt.loadRate }}%</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">平均风速</div>
          <div class="stat-tile__value">{{ rt.wind }}<em>m/s</em></div>
          <div class="stat-tile__sub">轮毂高度加权平均</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">今日发电量</div>
          <div class="stat-tile__value">{{ rt.todayGen }}<em>万kWh</em></div>
          <div class="stat-tile__sub">按当前出力与已过时段推算</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">采集在线率</div>
          <div class="stat-tile__value stat-tile__value--green">{{ device.onlineRate }}<em>%</em></div>
          <div class="stat-tile__sub">在线 {{ device.online }} / 离线 {{ device.offline }}</div>
        </div>
      </div>
    </AppCard>

    <!-- 筛选 -->
    <div class="filters">
      <label class="filters__item"><span>风场</span>
        <select v-model="f.farm">
          <option value="">全部</option>
          <option v-for="x in farms" :key="x.id" :value="x.id">{{ x.name }}</option>
        </select>
      </label>
      <label class="filters__item"><span>机组状态</span>
        <select v-model="f.status">
          <option value="">全部</option>
          <option v-for="(m, k) in statusMeta" :key="k" :value="k">{{ m.label }}</option>
        </select>
      </label>
      <label class="filters__item"><span>机位编号</span>
        <input v-model.trim="f.kw" placeholder="如 F12" style="width:130px" />
      </label>
      <label class="filters__item"><span>机型</span>
        <select v-model="f.model">
          <option value="">全部</option>
          <option v-for="m in models" :key="m" :value="m">{{ m }}</option>
        </select>
      </label>
      <button class="btn" @click="reset">重置</button>
      <span class="filters__spacer"></span>
      <label class="filters__item">
        <input id="auto" v-model="autoRefresh" type="checkbox" style="height:auto" />
        <span for="auto">自动刷新（5s）</span>
      </label>
      <span class="muted">数据时间 {{ lastAt }}</span>
    </div>

    <!-- 机组卡片墙 -->
    <AppCard :title="`机组实时状态（${list.length} 台）`" extra="点击卡片查看机位完整档案">
      <div class="grid">
        <button
          v-for="c in list" :key="c.id"
          class="unit" :class="`unit--${c.status}`"
          @click="open(c)"
        >
          <div class="unit__top">
            <span class="unit__code">{{ c.code }}</span>
            <span class="unit__dot" :style="{ background: c.color, boxShadow: `0 0 6px ${c.color}` }"></span>
            <span class="unit__farm">{{ c.short }}</span>
          </div>
          <div class="unit__vals">
            <span>{{ c.wind }}<i>m/s</i></span>
            <span>{{ c.power }}<i>MW</i></span>
            <span>{{ c.rpm }}<i>rpm</i></span>
          </div>
          <div class="unit__foot">
            <span class="unit__model">{{ c.model }}</span>
            <span v-if="c.defects" class="unit__badge">{{ c.defects }} 缺陷</span>
            <span v-else class="unit__ok">无在办缺陷</span>
          </div>
        </button>
        <div v-if="!list.length" class="empty-state" style="grid-column:1/-1">没有符合筛选条件的机组</div>
      </div>
    </AppCard>

    <!-- 机位档案抽屉 -->
    <AppDrawer
      v-model="drawer" :title="current ? `机位 ${current.code} · 机组档案` : ''"
      :subtitle="current ? `${current.farmName} · ${current.model} · ${current.vendor}` : ''"
      :width="1000"
    >
      <TurbineProfile
        v-if="current" :turbine-id="current.id"
        @open-defect="openDefect" @open-order="openOrder"
      />
      <template #footer>
        <button class="btn btn--sm" @click="go('/iot/turbines', current?.id)">在机组台账中查看</button>
        <button class="btn btn--sm" @click="go('/diz/events', current?.id)">该机位缺陷事件</button>
        <button class="btn btn--sm" @click="go('/biz/orders', current?.id)">该机位工单</button>
        <span class="muted" style="margin-left:auto;font-size:11.5px">遥测数据由 SCADA 采集，5 分钟粒度归档</span>
      </template>
    </AppDrawer>

    <!-- 缺陷 / 工单二级抽屉（从机位档案直接下钻） -->
    <AppDrawer v-model="defectDrawer" :title="curDefect ? `${curDefect.type} · ${curDefect.code}` : ''" subtitle="缺陷事件详情" :width="860">
      <DefectDetail :defect="curDefect" @open-order="onOpenOrderFromDefect" />
    </AppDrawer>
    <AppDrawer v-model="orderDrawer" :title="curOrder ? curOrder.code : ''" subtitle="检修工单详情" :width="760">
      <OrderDetail :order="curOrder" @open-defect="onOpenDefectFromOrder" />
    </AppDrawer>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import AppCard from '../../components/AppCard.vue';
import AppDrawer from '../../components/AppDrawer.vue';
import DefectDetail from '../../components/DefectDetail.vue';
import OrderDetail from '../../components/OrderDetail.vue';
import TurbineProfile from '../../components/TurbineProfile.vue';
import { allTurbines, farms, statusMeta, deviceStats, clusterSummary } from '../../mock/data.js';
import { defectCountByTurbine } from '../../mock/defect.js';
import { turbineSnapshot } from '../../mock/scada.js';

const router = useRouter();
const cluster = clusterSummary;
const device = deviceStats;
const models = [...new Set(allTurbines.map((t) => t.model))];

const f = ref({ farm: '', status: '', kw: '', model: '' });
const autoRefresh = ref(true);
const tick = ref(0);
const lastAt = ref('');

const snapshots = computed(() => {
  void tick.value;
  return allTurbines.map((t) => ({ t, s: turbineSnapshot(t, { bucketSec: 5 }) }));
});

const list = computed(() => snapshots.value
  .filter(({ t }) => (!f.value.farm || t.farmId === f.value.farm)
    && (!f.value.status || t.status === f.value.status)
    && (!f.value.model || t.model === f.value.model)
    && (!f.value.kw || t.code.toLowerCase().includes(f.value.kw.toLowerCase())))
  .map(({ t, s }) => ({
    id: t.id,
    code: t.code,
    farmName: t.farmName,
    short: farms.find((x) => x.id === t.farmId)?.short || '',
    model: t.model,
    vendor: t.vendor,
    status: t.status,
    color: statusMeta[t.status].color,
    wind: s.wind, power: s.power, rpm: s.rpm,
    defects: defectCountByTurbine[t.id] || 0,
  })));

const rt = computed(() => {
  const list2 = snapshots.value;
  const total = list2.length;
  const running = list2.filter((x) => x.t.status === 'run').length;
  const power = list2.reduce((a, x) => a + x.s.power, 0);
  const wind = list2.reduce((a, x) => a + x.s.wind, 0) / total;
  const gen = list2.reduce((a, x) => a + x.s.todayGen, 0);
  return {
    total,
    running,
    power: power.toFixed(1),
    wind: wind.toFixed(2),
    availability: ((running / total) * 100).toFixed(2),
    loadRate: ((power / cluster.capacity) * 100).toFixed(1),
    todayGen: gen.toFixed(1),
  };
});

const drawer = ref(false);
const defectDrawer = ref(false);
const orderDrawer = ref(false);
const current = ref(null);
const curDefect = ref(null);
const curOrder = ref(null);

function open(c) { current.value = c; drawer.value = true; }
function openDefect(row) { curDefect.value = row; defectDrawer.value = true; }
function openOrder(row) { curOrder.value = row; orderDrawer.value = true; }
function onOpenOrderFromDefect(o) { defectDrawer.value = false; curOrder.value = o; orderDrawer.value = true; }
function onOpenDefectFromOrder(d) { orderDrawer.value = false; curDefect.value = d; defectDrawer.value = true; }
function go(path, turbine) { router.push({ path, query: turbine ? { turbine } : {} }); }
function reset() { f.value = { farm: '', status: '', kw: '', model: '' }; }

let timer = 0;
function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  lastAt.value = `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  tick.value++;
}

onMounted(() => {
  stamp();
  timer = setInterval(() => { if (autoRefresh.value) stamp(); }, 5000);
});
onBeforeUnmount(() => clearInterval(timer));
</script>

<style scoped>
.grid { display: grid; grid-template-columns: repeat(8, 1fr); gap: 10px; }
@media (max-width: 1500px) { .grid { grid-template-columns: repeat(6, 1fr); } }

.unit {
  text-align: left; cursor: pointer; border-radius: 8px; padding: 9px 10px;
  background: #f7fafc; border: 1px solid #edf2f7; transition: all 0.18s;
}
.unit:hover { border-color: #1668dc; box-shadow: 0 3px 10px rgba(22, 104, 220, 0.12); transform: translateY(-1px); }
.unit--fault { background: #fff5f6; border-color: #ffd9dd; }
.unit--maintain { background: #fffaf0; border-color: #ffe8c2; }
.unit--stop { background: #f7f8fa; }

.unit__top { display: flex; align-items: center; gap: 6px; }
.unit__code { font-size: 14px; font-weight: 600; color: #1f2d3d; font-variant-numeric: tabular-nums; }
.unit__dot { width: 6px; height: 6px; border-radius: 50%; }
.unit__farm { margin-left: auto; font-size: 10.5px; color: #98a6b7; }

.unit__vals { display: flex; justify-content: space-between; margin: 7px 0 6px; }
.unit__vals span { font-size: 13px; color: #1668dc; font-variant-numeric: tabular-nums; }
.unit__vals i { font-style: normal; font-size: 9.5px; color: #98a6b7; margin-left: 1px; }

.unit__foot { display: flex; align-items: center; gap: 6px; border-top: 1px dashed #e8eef4; padding-top: 5px; }
.unit__model { font-size: 10.5px; color: #98a6b7; }
.unit__badge { margin-left: auto; font-size: 10.5px; color: #f59e0b; }
.unit__ok { margin-left: auto; font-size: 10.5px; color: #16a34a; }
</style>
