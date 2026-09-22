<template>
  <div class="page">
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">工单总数</div>
          <div class="stat-tile__value">{{ stats.total }}</div>
          <div class="stat-tile__sub">缺陷转单 {{ defectOrders }} · 计划性作业 {{ planOrders }}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">待派单</div>
          <div class="stat-tile__value stat-tile__value--orange">{{ stats.byStatus.待派单 }}</div>
          <div class="stat-tile__sub">急需指定班组</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">执行中 / 待验收</div>
          <div class="stat-tile__value stat-tile__value--blue">{{ stats.byStatus.执行中 + stats.byStatus.待验收 }}</div>
          <div class="stat-tile__sub">现场作业与验收环节</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">已闭环</div>
          <div class="stat-tile__value stat-tile__value--green">{{ stats.byStatus.已闭环 }}</div>
          <div class="stat-tile__sub">闭环率 {{ stats.closeRate }}% · 平均 {{ stats.avgCloseDays }} 天</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">超期未闭环</div>
          <div class="stat-tile__value stat-tile__value--red">{{ stats.overdue }}</div>
          <div class="stat-tile__sub">逾期率 {{ ((stats.overdue / stats.total) * 100).toFixed(1) }}%</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">需停机作业</div>
          <div class="stat-tile__value">{{ stats.stopRequired }}</div>
          <div class="stat-tile__sub">需工作票 + 停电窗口</div>
        </div>
      </div>
    </AppCard>

    <div class="filters">
      <label class="filters__item"><span>风场</span>
        <select v-model="f.farm"><option value="">全部</option><option v-for="x in farms" :key="x.id" :value="x.id">{{ x.name }}</option></select>
      </label>
      <label class="filters__item"><span>类别</span>
        <select v-model="f.category"><option value="">全部</option><option v-for="c in categories" :key="c" :value="c">{{ c }}</option></select>
      </label>
      <label class="filters__item"><span>状态</span>
        <select v-model="f.status"><option value="">全部</option><option v-for="s in STATUSES" :key="s" :value="s">{{ s }}</option></select>
      </label>
      <label class="filters__item"><span>等级</span>
        <select v-model="f.level"><option value="">全部</option><option v-for="l in ['危急','严重','一般']" :key="l" :value="l">{{ l }}</option></select>
      </label>
      <label class="filters__item"><input v-model="f.onlyOverdue" type="checkbox" style="height:auto" /><span>仅看超期</span></label>
      <label class="filters__item"><span>机位</span><input v-model.trim="f.kw" placeholder="如 F12" style="width:110px" /></label>
      <button class="btn" @click="reset">重置</button>
      <span class="filters__spacer"></span>
      <span class="muted">已筛选 {{ filtered.length }} 单</span>
    </div>

    <AppCard title="工单列表" extra="支持缺陷一键转单、派单、验收闭环">
      <DataTable
        :columns="columns" :rows="paged" :total="filtered.length" :page="page" :page-size="pageSize"
        clickable @update:page="page = $event" @row-click="open"
      >
        <template #cell-code="{ row }"><b class="mono">{{ row.code }}</b></template>
        <template #cell-category="{ row }"><span class="tag" :style="catStyle(row.category)">{{ row.category }}</span></template>
        <template #cell-turbineCode="{ row }">
          <span class="mono">{{ row.turbineCode }}</span>
          <span class="muted" style="margin-left:6px">{{ row.farmName.replace('风电场', '') }}</span>
        </template>
        <template #cell-level="{ row }"><LevelTag :level="row.level" /></template>
        <template #cell-team="{ row }">{{ row.team || '—' }}<span v-if="row.owner" class="muted"> / {{ row.owner }}</span></template>
        <template #cell-planEnd="{ row }">
          <span :class="{ overdue: row.overdue }">{{ fmt(row.planEnd) }}</span>
        </template>
        <template #cell-status="{ row }"><span class="tag" :style="statusStyle(row)">{{ row.overdue ? '超期' : row.status }}</span></template>
        <template #cell-ops="{ row }">
          <span class="link" @click.stop="open(row)">详情</span>
          <span v-if="row.status === '待派单'" class="link" style="margin-left:10px" @click.stop="assign(row)">派单</span>
          <span v-else-if="row.status === '待验收'" class="link" style="margin-left:10px" @click.stop="closeOrder(row)">验收闭环</span>
          <span v-else-if="row.overdue" class="link link--danger" style="margin-left:10px" @click.stop="remind(row)">催办</span>
        </template>
      </DataTable>
    </AppCard>

    <AppDrawer v-model="drawer" :title="cur ? cur.code : ''" :subtitle="cur ? `${cur.category} · ${cur.farmName} ${cur.turbineCode} · ${cur.type}` : ''" :width="820">
      <OrderDetail :order="cur" @open-defect="openDefect" />
      <template #footer>
        <template v-if="cur">
          <button v-if="cur.status === '待派单'" class="btn btn--primary btn--sm" @click="assign(cur)">派单</button>
          <button v-if="cur.status === '执行中'" class="btn btn--primary btn--sm" @click="toCheck(cur)">提交验收</button>
          <button v-if="cur.status === '待验收'" class="btn btn--primary btn--sm" @click="closeOrder(cur)">验收通过并闭环</button>
          <button class="btn btn--sm" @click="remind(cur)">催办</button>
          <button class="btn btn--sm">打印工作票</button>
        </template>
        <span class="muted" style="margin-left:auto;font-size:11.5px">演示环境：操作仅写入前端内存数据</span>
      </template>
    </AppDrawer>

    <AppDrawer v-model="defectDrawer" :title="curDefect ? `${curDefect.type} · ${curDefect.turbineCode}` : ''" subtitle="来源缺陷" :width="860">
      <DefectDetail :defect="curDefect" />
    </AppDrawer>

    <div v-if="toast" class="toast">{{ toast }}</div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import AppCard from '../../components/AppCard.vue';
import AppDrawer from '../../components/AppDrawer.vue';
import DataTable from '../../components/DataTable.vue';
import OrderDetail from '../../components/OrderDetail.vue';
import DefectDetail from '../../components/DefectDetail.vue';
import LevelTag from '../../components/LevelTag.vue';
import { orders, orderStats } from '../../mock/order.js';
import { events } from '../../mock/defect.js';
import { farms } from '../../mock/farm.js';

const stats = orderStats;
const STATUSES = ['待派单', '已派单', '执行中', '待验收', '已闭环'];
const categories = [...new Set(orders.map((o) => o.category))];

const f = ref({ farm: '', category: '', status: '', level: '', onlyOverdue: false, kw: '' });
const page = ref(1);
const pageSize = 12;
const drawer = ref(false);
const cur = ref(null);
const defectDrawer = ref(false);
const curDefect = ref(null);
const toast = ref('');
let toastTimer = 0;

const defectOrders = computed(() => orders.filter((o) => o.eventId).length);
const planOrders = computed(() => orders.filter((o) => !o.eventId).length);

const filtered = computed(() => orders.filter((o) =>
  (!f.value.farm || o.farmId === f.value.farm)
  && (!f.value.category || o.category === f.value.category)
  && (!f.value.status || o.status === f.value.status)
  && (!f.value.level || o.level === f.value.level)
  && (!f.value.onlyOverdue || o.overdue)
  && (!f.value.kw || o.turbineCode.toLowerCase().includes(f.value.kw.toLowerCase())),
).sort((a, b) => (b.overdue - a.overdue) || (b.createdAt - a.createdAt)));

watch(f, () => { page.value = 1; }, { deep: true });
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize));

const columns = [
  { key: 'code', title: '工单号', width: 160 },
  { key: 'category', title: '类别', width: 92 },
  { key: 'turbineCode', title: '机位 / 风场', width: 190 },
  { key: 'part', title: '部件', width: 64 },
  { key: 'type', title: '作业内容', width: 200 },
  { key: 'level', title: '等级', width: 72 },
  { key: 'team', title: '执行班组', width: 140 },
  { key: 'planEnd', title: '计划完工', width: 116 },
  { key: 'status', title: '状态', width: 84 },
  { key: 'ops', title: '操作', width: 160 },
];

function fmt(d) {
  const x = new Date(d);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(x.getMonth() + 1)}-${p(x.getDate())} ${p(x.getHours())}:${p(x.getMinutes())}`;
}
function catStyle(c) {
  const map = { 故障抢修: '#ff4d5e', 缺陷处理: '#1668dc', 定期维护: '#0d9488', 技改: '#7c3aed' };
  const col = map[c] || '#98a6b7';
  return { color: col, borderColor: col + '55', background: col + '14' };
}
function statusStyle(row) {
  const c = row.overdue ? '#ff4d5e' : { 待派单: '#f59e0b', 已派单: '#1668dc', 执行中: '#7c3aed', 待验收: '#0d9488', 已闭环: '#98a6b7' }[row.status] || '#98a6b7';
  return { color: c, borderColor: c + '55', background: c + '14' };
}
function say(msg) {
  toast.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.value = ''; }, 2600);
}
function sync() { if (cur.value) cur.value = { ...cur.value }; }

function open(o) { cur.value = o; drawer.value = true; }
function openDefect(e) { curDefect.value = e; defectDrawer.value = true; }
function assign(o) {
  o.team = o.team || '检修一班';
  o.owner = o.owner || '王磊';
  o.status = '已派单';
  o.workPermit = o.workPermit || `WPK-${TODAY().getFullYear()}${String(TODAY().getMonth() + 1).padStart(2, '0')}-${o.id.slice(-4)}`;
  if (o.eventId) { const e = events.find((x) => x.id === o.eventId); if (e) { e.status = '已派单'; e.assignee = o.team; } }
  sync();
  say(`工单 ${o.code} 已派发至 ${o.team} / ${o.owner}`);
}
function toCheck(o) {
  o.status = '待验收';
  if (o.eventId) { const e = events.find((x) => x.id === o.eventId); if (e) e.status = '待验收'; }
  sync();
  say(`工单 ${o.code} 已提交验收`);
}
function closeOrder(o) {
  o.status = '已闭环';
  o.overdue = false;
  o.actualEnd = new Date();
  const e = o.eventId ? events.find((x) => x.id === o.eventId) : null;
  if (e) { e.status = '已闭环'; e.closedAt = new Date(); e.overdue = false; }
  sync();
  say(`工单 ${o.code} 验收通过，已闭环`);
}
function remind(o) {
  o.remindCount = (o.remindCount || 0) + 1;
  o.lastRemindAt = new Date();
  sync();
  say(`已向 ${o.team || '待派单班组'} 发送催办通知（第 ${o.remindCount} 次）`);
}
function TODAY() { return new Date(); }
function reset() { f.value = { farm: '', category: '', status: '', level: '', onlyOverdue: false, kw: '' }; }
</script>

<style scoped>
.overdue { color: #ff4d5e; font-weight: 600; }
.toast {
  position: fixed; left: 50%; bottom: 36px; transform: translateX(-50%);
  background: rgba(31, 45, 61, 0.94); color: #fff; font-size: 13px;
  padding: 10px 18px; border-radius: 8px; z-index: 1000; box-shadow: 0 6px 20px rgba(15, 28, 45, 0.25);
}
</style>
