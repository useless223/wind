<template>
  <div class="page">
    <!-- 指标 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">车辆总数</div>
          <div class="stat-tile__value">{{ s.total }}<em>辆</em></div>
          <div class="stat-tile__sub">全部为运维专用车辆</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">在用 / 待命</div>
          <div class="stat-tile__value">{{ s.inUse }}<em>/ {{ s.idle }} 辆</em></div>
          <div class="stat-tile__sub">在途或作业中计为在用</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">本月出车</div>
          <div class="stat-tile__value">{{ s.monthTrips }}<em>车次</em></div>
          <div class="stat-tile__sub">累计 {{ s.monthKm }} km</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">单次平均里程</div>
          <div class="stat-tile__value">{{ s.avgKm }}<em>km</em></div>
          <div class="stat-tile__sub">场区内短途为主</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">车辆总里程</div>
          <div class="stat-tile__value">{{ (s.totalMileage / 10000).toFixed(1) }}<em>万km</em></div>
          <div class="stat-tile__sub">按里程安排保养</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">油量偏低</div>
          <div class="stat-tile__value stat-tile__value--orange">{{ s.lowFuel }}<em>辆</em></div>
          <div class="stat-tile__sub">油量低于 40%，需补充</div>
        </div>
      </div>
    </AppCard>

    <!-- 车辆台账 -->
    <AppCard title="车辆台账" extra="点击行查看出车记录">
      <DataTable :columns="columns" :rows="rows" :total="rows.length" :page="1" :page-size="10" :show-pager="false" clickable @row-click="open">
        <template #cell-plate="{ row }"><b class="mono">{{ row.plate }}</b></template>
        <template #cell-farm="{ row }">{{ row.farmName }}</template>
        <template #cell-status="{ row }">
          <span class="tag" :style="statusStyle(row.status)">{{ row.status }}</span>
        </template>
        <template #cell-fuel="{ row }">
          <div class="bar"><i :style="{ width: row.fuel + '%', background: row.fuel < 40 ? '#ff4d5e' : '#16a34a' }"></i><span>{{ row.fuel }}%</span></div>
        </template>
        <template #cell-mileage="{ row }">{{ row.mileage.toLocaleString() }}</template>
        <template #cell-last="{ row }">{{ row.last || '—' }}</template>
      </DataTable>
    </AppCard>

    <!-- 车辆详情 -->
    <AppDrawer v-model="drawer" :title="current ? `${current.plate} · ${current.driver}` : ''" :subtitle="current ? `${current.type} · ${current.farmName}` : ''" :width="880">
      <template v-if="current">
        <div class="sec-title">车辆档案</div>
        <dl class="kv kv--3">
          <div><dt>车牌号</dt><dd class="mono">{{ current.plate }}</dd></div>
          <div><dt>车辆类型</dt><dd>{{ current.type }}</dd></div>
          <div><dt>责任司机</dt><dd>{{ current.driver }}</dd></div>
          <div><dt>所属风场</dt><dd>{{ current.farmName }}</dd></div>
          <div><dt>车辆状态</dt><dd><span class="tag" :style="statusStyle(current.status)">{{ current.status }}</span></dd></div>
          <div><dt>当前任务</dt><dd>{{ current.task }}</dd></div>
          <div><dt>累计里程</dt><dd class="mono">{{ current.mileage.toLocaleString() }} km</dd></div>
          <div><dt>剩余油量</dt><dd class="mono">{{ current.fuel }}%</dd></div>
          <div><dt>本月出车</dt><dd class="mono">{{ myLogs.length }} 车次 · {{ myKm }} km</dd></div>
        </dl>

        <div class="sec-title" style="margin-top:16px">出车记录 <em>近 30 天</em></div>
        <DataTable :columns="logColumns" :rows="myLogs" :total="myLogs.length" :page="logPage" :page-size="10" empty-text="暂无出车记录" @update:page="logPage = $event">
          <template #cell-at="{ row }">{{ fmt(row.at) }}</template>
        </DataTable>
      </template>
    </AppDrawer>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import AppCard from '../../components/AppCard.vue';
import AppDrawer from '../../components/AppDrawer.vue';
import DataTable from '../../components/DataTable.vue';
import { vehicles, vehicleLogs, vehicleSummary } from '../../mock/iot.js';
import { farmById } from '../../mock/farm.js';

const s = vehicleSummary;

const rows = computed(() => vehicles.map((v) => {
  const logs = vehicleLogs.filter((l) => l.vehicleId === v.id);
  return {
    ...v,
    farmName: farmById[v.farmId]?.name || v.farmId,
    last: logs.length ? logs[0].date : null,
    trips: logs.length,
  };
}));

const columns = [
  { key: 'plate', title: '车牌号', width: 130 },
  { key: 'type', title: '车辆类型', width: 200 },
  { key: 'farm', title: '所属风场', width: 180 },
  { key: 'driver', title: '责任司机', width: 96 },
  { key: 'status', title: '状态', width: 92 },
  { key: 'task', title: '当前任务', width: 210 },
  { key: 'mileage', title: '累计里程 km', width: 120, mono: true, align: 'right' },
  { key: 'fuel', title: '剩余油量', width: 150 },
  { key: 'trips', title: '本月出车', width: 96, mono: true, align: 'right' },
  { key: 'last', title: '最近出车', width: 110, mono: true },
];
const logColumns = [
  { key: 'date', title: '日期', width: 108, mono: true },
  { key: 'at', title: '出车时间', width: 118, mono: true },
  { key: 'from', title: '起点', width: 150 },
  { key: 'to', title: '目的地', width: 170 },
  { key: 'purpose', title: '事由', width: 130 },
  { key: 'km', title: '里程 km', width: 92, mono: true, align: 'right' },
  { key: 'hours', title: '时长 h', width: 84, mono: true, align: 'right' },
];

const drawer = ref(false);
const current = ref(null);
const logPage = ref(1);
const myLogs = computed(() => (current.value ? vehicleLogs.filter((l) => l.vehicleId === current.value.id) : []));
const myKm = computed(() => myLogs.value.reduce((a, x) => a + x.km, 0).toFixed(1));

function open(row) { current.value = row; logPage.value = 1; drawer.value = true; }
function statusStyle(x) {
  const c = { 在途: '#1668dc', 在场: '#16a34a', 作业中: '#7c3aed', 休息: '#98a6b7' }[x] || '#98a6b7';
  return { color: c, borderColor: c + '55', background: c + '14' };
}
function fmt(d) {
  const x = new Date(d);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(x.getHours())}:${p(x.getMinutes())}`;
}
</script>

<style scoped>
.bar { position: relative; height: 16px; background: #f0f4f8; border-radius: 8px; overflow: hidden; }
.bar i { position: absolute; left: 0; top: 0; bottom: 0; }
.bar span { position: absolute; left: 8px; top: 0; line-height: 16px; font-size: 11px; color: #1f2d3d; }
</style>
