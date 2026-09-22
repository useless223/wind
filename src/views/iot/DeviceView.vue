<template>
  <div class="page">
    <!-- 指标 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">设备总数</div>
          <div class="stat-tile__value">{{ device.total }}<em>台</em></div>
          <div class="stat-tile__sub">无人机 {{ drones }} · 机场 {{ docks }} · 其他 {{ device.total - drones - docks }}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">在线设备</div>
          <div class="stat-tile__value stat-tile__value--green">{{ device.online }}</div>
          <div class="stat-tile__sub">在线率 {{ device.onlineRate }}%</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">离线 / 检修</div>
          <div class="stat-tile__value stat-tile__value--orange">{{ device.offline }}<em>/ {{ device.maintain }} 台</em></div>
          <div class="stat-tile__sub">离线设备需现场核查</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">机队累计架次</div>
          <div class="stat-tile__value">{{ uav.sorties.toLocaleString() }}<em>架次</em></div>
          <div class="stat-tile__sub">累计飞行 {{ uav.hours }} h</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">机队平均健康度</div>
          <div class="stat-tile__value">{{ uav.avgHealth }}<em>%</em></div>
          <div class="stat-tile__sub">低于 85% 建议返厂检修</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">物联网卡</div>
          <div class="stat-tile__value">{{ cards.length }}<em>张</em></div>
          <div class="stat-tile__sub">本月流量超 80% 的 {{ heavyCards }} 张</div>
        </div>
      </div>
    </AppCard>

    <!-- 设备台账 -->
    <AppCard title="设备台账" extra="点击行查看设备详情与执行架次">
      <div class="filters filters--inline">
        <label class="filters__item"><span>类型</span>
          <select v-model="f.type">
            <option value="">全部</option>
            <option v-for="t in types" :key="t" :value="t">{{ t }}</option>
          </select>
        </label>
        <label class="filters__item"><span>状态</span>
          <select v-model="f.status">
            <option value="">全部</option>
            <option value="online">在线</option>
            <option value="offline">离线</option>
            <option value="maintain">检修</option>
          </select>
        </label>
        <label class="filters__item"><span>所属风场</span>
          <select v-model="f.farm">
            <option value="">全部</option>
            <option v-for="x in farms" :key="x.id" :value="x.id">{{ x.name }}</option>
          </select>
        </label>
        <span class="filters__spacer"></span>
        <span class="muted">共 {{ filtered.length }} 台</span>
      </div>
      <DataTable :columns="columns" :rows="filtered" :total="filtered.length" :page="1" :page-size="20" :show-pager="false" clickable @row-click="open">
        <template #cell-name="{ row }">
          <b>{{ row.name }}</b>
          <span class="muted" style="margin-left:6px">{{ row.model }}</span>
        </template>
        <template #cell-status="{ row }">
          <span class="tag" :style="statusStyle(row.status)">{{ statusLabel(row.status) }}</span>
        </template>
        <template #cell-health="{ row }">
          <div class="bar"><i :style="{ width: row.health + '%', background: row.health < 88 ? '#f59e0b' : '#16a34a' }"></i><span>{{ row.health }}%</span></div>
        </template>
        <template #cell-farmId="{ row }">{{ row.farmId ? farmName(row.farmId) : '—' }}</template>
      </DataTable>
    </AppCard>

    <!-- 物联网卡 -->
    <AppCard title="物联网卡管理" :extra="`共 ${cards.length} 张 · 运营商统一为中国移动`">
      <DataTable :columns="cardColumns" :rows="cards" :total="cards.length" :page="1" :page-size="12">
        <template #cell-deviceName="{ row }"><b>{{ row.deviceName }}</b></template>
        <template #cell-used="{ row }">
          <div class="bar">
            <i :style="{ width: Math.min(100, (row.usedMB / 20480) * 100) + '%', background: row.usedMB / 20480 > 0.8 ? '#ff4d5e' : '#1668dc' }"></i>
            <span>{{ (row.usedMB / 1024).toFixed(1) }} / 20 GB</span>
          </div>
        </template>
        <template #cell-status="{ row }">
          <span class="tag" :style="{ color: row.status === '正常' ? '#16a34a' : '#98a6b7', borderColor: (row.status === '正常' ? '#16a34a' : '#98a6b7') + '55', background: (row.status === '正常' ? '#16a34a' : '#98a6b7') + '14' }">{{ row.status }}</span>
        </template>
      </DataTable>
    </AppCard>

    <!-- 设备详情 -->
    <AppDrawer v-model="drawer" :title="current ? current.name : ''" :subtitle="current ? `${current.type} · ${current.model} · ${current.vendor}` : ''" :width="900">
      <template v-if="current">
        <div class="sec-title">设备档案</div>
        <dl class="kv kv--3">
          <div><dt>设备编号</dt><dd class="mono">{{ current.id }}</dd></div>
          <div><dt>设备类型</dt><dd>{{ current.type }}</dd></div>
          <div><dt>型号</dt><dd>{{ current.model }}</dd></div>
          <div><dt>厂商</dt><dd>{{ current.vendor }}</dd></div>
          <div><dt>挂载载荷</dt><dd>{{ current.payload }}</dd></div>
          <div><dt>所属风场</dt><dd>{{ current.farmId ? farmName(current.farmId) : '—' }}</dd></div>
          <div><dt>设备状态</dt><dd><span class="tag" :style="statusStyle(current.status)">{{ statusLabel(current.status) }}</span></dd></div>
          <div><dt>设备健康度</dt><dd>{{ current.health }}%</dd></div>
          <div><dt>购置时间</dt><dd>{{ current.buyAt }}</dd></div>
          <div><dt>累计飞行</dt><dd class="mono">{{ current.flightHours }} h</dd></div>
          <div><dt>累计架次</dt><dd class="mono">{{ current.flightSorties }} 架次</dd></div>
          <div><dt>抗风等级</dt><dd class="mono">{{ current.maxWind }} m/s</dd></div>
          <div><dt>最大续航</dt><dd class="mono">{{ current.endurance ? current.endurance + ' min' : '—' }}</dd></div>
          <div><dt>最近校准</dt><dd class="mono">{{ current.lastCalibration }}</dd></div>
          <div><dt>物联网卡</dt><dd class="mono">{{ current.sim }}</dd></div>
        </dl>

        <div class="sec-title" style="margin-top:16px">近期执行架次 <em>近 30 天 {{ mySorties.length }} 架次</em></div>
        <DataTable :columns="sortieColumns" :rows="mySorties.slice(0, 10)" :total="mySorties.length" :page="1" :page-size="10" :show-pager="mySorties.length > 10" empty-text="该设备近期无执行记录">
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
import { devices, deviceStats, simCards, uavSummary } from '../../mock/iot.js';
import { sorties } from '../../mock/patrol.js';
import { farms, farmById } from '../../mock/farm.js';

const device = deviceStats;
const uav = uavSummary;
const cards = simCards;
const drones = devices.filter((d) => d.type === '无人机').length;
const docks = devices.filter((d) => d.type === '自动机场').length;
const types = [...new Set(devices.map((d) => d.type))];
const heavyCards = cards.filter((c) => c.usedMB / 20480 > 0.8).length;

const f = ref({ type: '', status: '', farm: '' });
const filtered = computed(() => devices.filter((d) => (!f.value.type || d.type === f.value.type)
  && (!f.value.status || d.status === f.value.status)
  && (!f.value.farm || d.farmId === f.value.farm)));

const columns = [
  { key: 'id', title: '设备编号', width: 96, mono: true },
  { key: 'name', title: '设备名称 / 型号', width: 300 },
  { key: 'type', title: '类型', width: 104 },
  { key: 'farmId', title: '所属风场', width: 160 },
  { key: 'status', title: '状态', width: 88 },
  { key: 'health', title: '健康度', width: 150 },
  { key: 'flightSorties', title: '累计架次', width: 92, mono: true, align: 'right' },
  { key: 'flightHours', title: '累计时长 h', width: 100, mono: true, align: 'right' },
  { key: 'maxWind', title: '抗风 m/s', width: 92, mono: true, align: 'right' },
  { key: 'lastCalibration', title: '最近校准', width: 110, mono: true },
];
const cardColumns = [
  { key: 'iccid', title: 'ICCID', width: 176, mono: true },
  { key: 'phone', title: '物联卡号', width: 118, mono: true },
  { key: 'deviceName', title: '绑定设备', width: 220 },
  { key: 'carrier', title: '运营商', width: 96 },
  { key: 'plan', title: '套餐', width: 88 },
  { key: 'used', title: '本月已用', width: 190 },
  { key: 'status', title: '卡状态', width: 90 },
  { key: 'expireAt', title: '到期时间', width: 110, mono: true },
];
const sortieColumns = [
  { key: 'id', title: '架次号', width: 116, mono: true },
  { key: 'at', title: '执行时间', width: 118, mono: true },
  { key: 'farmName', title: '风场', width: 150 },
  { key: 'turbineCode', title: '机位', width: 72, mono: true },
  { key: 'routeName', title: '航线', width: 130 },
  { key: 'pilot', title: '飞手', width: 82 },
  { key: 'photos', title: '影像', width: 70, mono: true, align: 'right' },
  { key: 'minutes', title: '时长 min', width: 90, mono: true, align: 'right' },
  { key: 'status', title: '状态', width: 84 },
];

const drawer = ref(false);
const current = ref(null);
const mySorties = computed(() => (current.value ? sorties.filter((s) => s.droneId === current.value.id).sort((a, b) => b.at - a.at) : []));

function open(row) { current.value = row; drawer.value = true; }
function farmName(id) { return farmById[id]?.name || id; }
function statusLabel(s) { return { online: '在线', offline: '离线', maintain: '检修' }[s] || s; }
function statusStyle(s) {
  const c = { online: '#16a34a', offline: '#ff4d5e', maintain: '#f59e0b' }[s] || '#98a6b7';
  return { color: c, borderColor: c + '55', background: c + '14' };
}
function fmt(d) {
  const x = new Date(d);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(x.getMonth() + 1)}-${p(x.getDate())} ${p(x.getHours())}:${p(x.getMinutes())}`;
}
void farms;
</script>

<style scoped>
.filters--inline { box-shadow: none; background: #fafcfd; border: 1px solid #eef2f5; padding: 10px 12px; margin-bottom: 10px; }
.bar { position: relative; height: 16px; background: #f0f4f8; border-radius: 8px; overflow: hidden; }
.bar i { position: absolute; left: 0; top: 0; bottom: 0; }
.bar span { position: absolute; left: 8px; top: 0; line-height: 16px; font-size: 11px; color: #1f2d3d; }
</style>
