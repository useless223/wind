<template>
  <div class="page">
    <!-- 指标行 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">确认缺陷事件</div>
          <div class="stat-tile__value">{{ stats.confirmed.toLocaleString() }}</div>
          <div class="stat-tile__sub">影像确认 {{ stats.fromImage }} · 监测告警 {{ stats.fromMonitor }}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">危急</div>
          <div class="stat-tile__value stat-tile__value--red">{{ stats.byLevel.危急 }}</div>
          <div class="stat-tile__sub">7 天内必须闭环</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">严重</div>
          <div class="stat-tile__value stat-tile__value--orange">{{ stats.byLevel.严重 }}</div>
          <div class="stat-tile__sub">30 天处理时限</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">未闭环</div>
          <div class="stat-tile__value stat-tile__value--blue">{{ stats.open }}</div>
          <div class="stat-tile__sub">已收敛重复告警 {{ stats.confirmed - stats.open - closedCount }} 项待复核</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">超期未处理</div>
          <div class="stat-tile__value stat-tile__value--red">{{ stats.overdue }}</div>
          <div class="stat-tile__sub">超处理时限，需催办</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">AI 复核通过率</div>
          <div class="stat-tile__value">{{ stats.passRate }}<em>%</em></div>
          <div class="stat-tile__sub">检出率 {{ stats.detectRate }}% · 驳回 {{ stats.rejected }}</div>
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
      <label class="filters__item"><span>部件</span>
        <select v-model="f.part">
          <option value="">全部</option>
          <option v-for="p in PARTS" :key="p" :value="p">{{ p }}</option>
        </select>
      </label>
      <label class="filters__item"><span>缺陷类型</span>
        <select v-model="f.type">
          <option value="">全部</option>
          <option v-for="t in typeOptions" :key="t" :value="t">{{ t }}</option>
        </select>
      </label>
      <label class="filters__item"><span>等级</span>
        <select v-model="f.level">
          <option value="">全部</option>
          <option v-for="l in ['危急', '严重', '一般']" :key="l" :value="l">{{ l }}</option>
        </select>
      </label>
      <label class="filters__item"><span>状态</span>
        <select v-model="f.status">
          <option value="">全部</option>
          <option v-for="s in STATUSES" :key="s" :value="s">{{ s }}</option>
        </select>
      </label>
      <label class="filters__item"><span>来源</span>
        <select v-model="f.monitor">
          <option value="">全部</option>
          <option value="image">无人机影像</option>
          <option value="monitor">在线监测</option>
        </select>
      </label>
      <label class="filters__item"><span>机位编号</span>
        <input v-model.trim="f.kw" placeholder="如 F12" style="width:120px" />
      </label>
      <button class="btn" @click="reset">重置</button>
      <span class="filters__spacer"></span>
      <span class="muted">已筛选 {{ filtered.length }} 条</span>
    </div>

    <!-- 列表 -->
    <AppCard title="缺陷事件" :extra="`数据口径：巡检影像 + 在线监测，近 30 天`">
      <DataTable
        :columns="columns"
        :rows="paged"
        :total="filtered.length"
        :page="page"
        :page-size="pageSize"
        clickable
        @update:page="page = $event"
        @row-click="open"
      >
        <template #cell-code="{ row }">
          <b class="mono">{{ row.code }}</b>
        </template>
        <template #cell-turbineCode="{ row }">
          <span class="mono">{{ row.turbineCode }}</span>
          <span class="muted" style="margin-left:6px">{{ row.farmName.replace('风电场', '') }}</span>
        </template>
        <template #cell-type="{ row }">
          {{ row.type }}
          <span v-if="row.mergedCount > 1" class="tag" style="color:#7c3aed;background:#f3eefe;border-color:#ddd0fb;margin-left:6px">
            收敛 {{ row.mergedCount }}
          </span>
        </template>
        <template #cell-level="{ row }"><LevelTag :level="row.level" /></template>
        <template #cell-foundAt="{ row }">{{ fmt(row.foundAt) }}</template>
        <template #cell-source="{ row }">
          <span class="muted">{{ row.source }}</span>
        </template>
        <template #cell-status="{ row }">
          <span class="tag" :style="statusStyle(row)">{{ row.overdue ? '超期' : row.status }}</span>
        </template>
        <template #cell-ops="{ row }">
          <span class="link" @click.stop="open(row)">详情</span>
          <span v-if="!row.orderId" class="link" style="margin-left:10px" @click.stop="open(row, true)">转工单</span>
          <span v-else class="muted" style="margin-left:10px">{{ row.orderCode }}</span>
        </template>
      </DataTable>
    </AppCard>

    <!-- 缺陷详情抽屉 -->
    <AppDrawer
      v-model="drawer" :title="current ? `${current.type} · ${current.turbineCode}` : ''"
      :subtitle="current ? `${current.code} · ${current.farmName} · 发现于 ${fmt(current.foundAt)}` : ''"
      :width="860"
    >
      <DefectDetail :defect="current" @open-order="openOrder" />

      <template #footer>
        <template v-if="current">
          <div v-if="!current.orderId" class="act">
            <template v-if="!showForm">
              <button class="btn btn--primary btn--sm" @click="showForm = true">转工单</button>
              <button class="btn btn--sm">指派处理人</button>
              <button class="btn btn--sm">标记误检</button>
            </template>
            <template v-else>
              <select v-model="draft.team" class="act__sel">
                <option v-for="t in TEAMS" :key="t" :value="t">{{ t }}</option>
              </select>
              <input v-model.trim="draft.owner" class="act__inp" placeholder="工作负责人" />
              <input v-model="draft.planEnd" type="date" class="act__inp" />
              <button class="btn btn--primary btn--sm" @click="createOrder">确认派发</button>
              <button class="btn btn--sm" @click="showForm = false">取消</button>
            </template>
          </div>
          <div v-else class="act">
            <span class="muted">已生成工单 <b class="mono">{{ current.orderCode }}</b>，可在「检修作业 · 工单列表」中查看流转。</span>
            <button class="btn btn--sm" @click="goOrders">前往工单列表</button>
          </div>
        </template>
        <span class="muted act__note">演示环境：操作仅写入前端内存数据</span>
      </template>
    </AppDrawer>

    <AppDrawer v-model="orderDrawer" :title="currentOrder ? currentOrder.code : ''" subtitle="工单详情" :width="760">
      <OrderDetail :order="currentOrder" @open-defect="backToDefect" />
    </AppDrawer>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppCard from '../../components/AppCard.vue';
import AppDrawer from '../../components/AppDrawer.vue';
import DataTable from '../../components/DataTable.vue';
import DefectDetail from '../../components/DefectDetail.vue';
import OrderDetail from '../../components/OrderDetail.vue';
import LevelTag from '../../components/LevelTag.vue';
import { events, defectStats, PARTS, DEFECT_RULES, typesByPart } from '../../mock/defect.js';
import { farms } from '../../mock/farm.js';
import { orders } from '../../mock/order.js';

const route = useRoute();
const router = useRouter();

const stats = defectStats;
const STATUSES = ['待派单', '已派单', '执行中', '待验收', '已闭环'];
const TEAMS = ['检修一班', '检修二班', '巡检一班', '外委·中电检修'];

const f = ref({
  farm: route.query.farm || '',
  part: route.query.part || '',
  type: route.query.type || '',
  level: route.query.level || '',
  status: route.query.status || '',
  monitor: route.query.monitor || '',
  kw: route.query.turbine || '',
});
const page = ref(1);
const pageSize = 12;

const typeOptions = computed(() => {
  const all = DEFECT_RULES.map((r) => r.type);
  return f.value.part ? typesByPart[f.value.part] || all : all;
});

const filtered = computed(() =>
  events.filter((e) =>
    (!f.value.farm || e.farmId === f.value.farm)
    && (!f.value.part || e.part === f.value.part)
    && (!f.value.type || e.type === f.value.type)
    && (!f.value.level || e.level === f.value.level)
    && (!f.value.status || e.status === f.value.status)
    && (!f.value.monitor || (f.value.monitor === 'monitor' ? !!e.fromMonitor : !e.fromMonitor))
    && (!f.value.kw || e.turbineCode.toLowerCase().includes(f.value.kw.toLowerCase()) || e.turbineId.toLowerCase().includes(f.value.kw.toLowerCase())),
  ).sort((a, b) => b.foundAt - a.foundAt),
);

watch(f, () => { page.value = 1; }, { deep: true });
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize));
const closedCount = computed(() => events.filter((e) => e.status === '已闭环').length);

const columns = [
  { key: 'code', title: '缺陷编号', width: 150 },
  { key: 'turbineCode', title: '机位 / 风场', width: 190 },
  { key: 'part', title: '部件', width: 64 },
  { key: 'type', title: '缺陷类型', width: 160 },
  { key: 'level', title: '等级', width: 72 },
  { key: 'pos', title: '位置', width: 170 },
  { key: 'foundAt', title: '发现时间', width: 130 },
  { key: 'source', title: '来源', width: 150 },
  { key: 'status', title: '状态', width: 84 },
  { key: 'ops', title: '操作', width: 150 },
];

const drawer = ref(false);
const orderDrawer = ref(false);
const current = ref(null);
const currentOrder = ref(null);
const showForm = ref(false);
const draft = ref({ team: TEAMS[0], owner: '', planEnd: '' });

function fmt(d) {
  const x = new Date(d);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(x.getMonth() + 1)}-${p(x.getDate())} ${p(x.getHours())}:${p(x.getMinutes())}`;
}
function statusStyle(row) {
  const c = row.overdue ? '#ff4d5e' : { 待派单: '#f59e0b', 已派单: '#1668dc', 执行中: '#7c3aed', 待验收: '#0d9488', 已闭环: '#98a6b7' }[row.status] || '#98a6b7';
  return { color: c, borderColor: c + '55', background: c + '14' };
}
function open(row, withForm = false) {
  current.value = row;
  showForm.value = withForm;
  if (withForm) {
    const d = new Date();
    d.setDate(d.getDate() + (['危急', '严重', '一般'].indexOf(row.level) === 0 ? 3 : 10));
    draft.value = { team: TEAMS[0], owner: '', planEnd: d.toISOString().slice(0, 10) };
  }
  drawer.value = true;
}
function openOrder(o) {
  currentOrder.value = o;
  orderDrawer.value = true;
}
function backToDefect(d) {
  orderDrawer.value = false;
  open(d);
}
function createOrder() {
  const ev = current.value;
  const seq = orders.length + 1;
  const now = new Date();
  const order = {
    id: `WD-N${String(seq).padStart(3, '0')}`,
    code: `WO-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}-${String(seq).padStart(4, '0')}`,
    category: ev.level === '危急' ? '故障抢修' : '缺陷处理',
    eventId: ev.id, eventCode: ev.code,
    turbineId: ev.turbineId, turbineCode: ev.turbineCode,
    farmId: ev.farmId, farmName: ev.farmName, model: ev.model,
    part: ev.part, type: ev.type, level: ev.level, pos: ev.pos, action: ev.action,
    status: '已派单', overdue: false,
    team: draft.value.team, owner: draft.value.owner || '待指派', reporter: 'admin',
    createdAt: now,
    planStart: now,
    planEnd: new Date(draft.value.planEnd || now),
    actualStart: null, actualEnd: null,
    needStop: true,
    workPermit: `WPK-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}-${String(seq).padStart(4, '0')}`,
    powerOffWindow: '待运行值班确认',
    spares: '按标准措施领用', cost: 0,
    remindCount: 0, lastRemindAt: null, images: ev.images.slice(0, 3),
    steps: [],
  };
  orders.push(order);
  ev.orderId = order.id;
  ev.orderCode = order.code;
  ev.orderStatus = '已派单';
  ev.status = '已派单';
  ev.assignee = draft.value.team;
  showForm.value = false;
  current.value = { ...ev };
}
function goOrders() {
  drawer.value = false;
  router.push('/biz/orders');
}
function reset() {
  f.value = { farm: '', part: '', type: '', level: '', status: '', monitor: '', kw: '' };
  router.replace({ query: {} });
}
</script>

<style scoped>
.act { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.act__sel, .act__inp {
  height: 30px; border: 1px solid #dce3ec; border-radius: 6px; padding: 0 8px;
  font-size: 12.5px; color: #1f2d3d; background: #fff;
}
.act__inp { width: 150px; }
.act__note { margin-left: auto; font-size: 11.5px; }
</style>
