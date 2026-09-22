<template>
  <AppDrawer
    :model-value="!!item"
    :title="title"
    :subtitle="subtitle"
    :width="1140"
    theme="dark"
    @update:model-value="!$event && $emit('close')"
  >
    <template #head>
      <button v-if="canBack" class="dl__back" @click="$emit('back')">‹ 返回上一层</button>
    </template>

    <template v-if="item">
      <!-- 机位档案（3D 点击 / 机位行下钻） -->
      <TurbineProfile
        v-if="kind === 'turbine-detail'"
        :turbine-id="params.turbineId"
        theme="dark"
        @open-defect="openDefect"
        @open-order="openOrder"
      />

      <!-- 单张影像档案 -->
      <div v-else-if="kind === 'image-detail' && img" class="imgd">
        <div class="imgd__left">
          <DefectThumb
            :part="img.aiPart" :type="img.aiType" :box="img.box" :label="img.aiType"
            :caption="`${img.turbineCode} · ${img.routeName}`"
            :badge="img.hasDefect ? (img.level || '待定级') : '无检出'"
            :level-of="img.level" :conf="img.aiConf" :dashed="!img.hasDefect"
          />
          <div class="imgd__meta">
            <span>{{ img.device }}</span>
            <span>飞行高度 {{ img.alt }} m</span>
            <span>{{ fmt(img.at) }}</span>
          </div>
        </div>
        <div class="imgd__right">
          <DataTable
            :columns="imgColumns" :rows="imgRows" :show-pager="false" row-key="k" theme="dark"
          />
          <div class="imgd__ops">
            <button v-if="img.eventId" class="dl__go" @click="openDefect({ id: img.eventId })">查看关联缺陷事件 ›</button>
            <span v-else class="dl__dim">该影像未形成缺陷事件（无检出或复核驳回）</span>
          </div>
        </div>
      </div>

      <!-- 缺陷详情 -->
      <DefectDetail v-else-if="kind === 'defect-detail'" :defect="defect" theme="dark" @open-order="openOrder" />

      <!-- 工单详情 -->
      <OrderDetail v-else-if="kind === 'order-detail'" :order="order" theme="dark" @open-defect="openDefect" />

      <!-- 列表类 -->
      <template v-else>
        <div class="dl__stats">
          <div v-for="s in stats" :key="s.label" class="dl__stat">
            <b :style="s.color ? { color: s.color } : null">{{ s.value }}</b>
            <span>{{ s.label }}</span>
          </div>
        </div>

        <div class="dl__filters">
          <span v-for="(v, k) in activeParams" :key="k" class="dl__chip">
            {{ labelOf(k) }}：{{ v }}<i @click="clearParam(k)">✕</i>
          </span>
          <span v-if="!Object.keys(activeParams).length" class="dl__hint">当前为该面板的全量明细</span>
          <span class="dl__count">共 {{ rows.length.toLocaleString() }} 条</span>
        </div>

        <DataTable
          :columns="columns" :rows="pagedRows" :total="rows.length" :page="page" :page-size="pageSize"
          theme="dark" clickable @update:page="page = $event" @row-click="onRowClick"
        >
          <template #cell-level="{ row }">
            <LevelTag v-if="row.level" :level="row.level" />
            <span v-else class="dl__dim">—</span>
          </template>
          <template #cell-status="{ row }">
            <span class="dl__tag" :style="tagStyle(row.status)">{{ row.status }}</span>
          </template>
          <template #cell-op="{ row }">
            <span class="dl__link">{{ row.opText }}</span>
          </template>
          <template #cell-aiType="{ row }">
            <span v-if="row.aiType">{{ row.aiType }}</span>
            <span v-else class="dl__dim">无检出</span>
          </template>
        </DataTable>

        <div class="dl__foot">
          <span>点击任意行可继续下钻到明细 / 详情</span>
          <span class="dl__spacer"></span>
          <button class="dl__go" @click="gotoAdmin">在管理端打开该模块 ↗</button>
        </div>
      </template>
    </template>

    <template #footer>
      <button v-if="canBack" class="dl__back" @click="$emit('back')">‹ 返回上一层</button>
      <span class="dl__crumb">{{ item?.title || '' }}</span>
      <span class="dl__spacer"></span>
      <button class="dl__go" @click="gotoAdmin">在管理端打开 ↗</button>
    </template>
  </AppDrawer>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import AppDrawer from '../components/AppDrawer.vue';
import DataTable from '../components/DataTable.vue';
import DefectDetail from '../components/DefectDetail.vue';
import OrderDetail from '../components/OrderDetail.vue';
import LevelTag from '../components/LevelTag.vue';
import DefectThumb from '../components/DefectThumb.vue';
import TurbineProfile from '../components/TurbineProfile.vue';
import { images, events, imageById } from '../mock/defect.js';
import { orders } from '../mock/order.js';
import { turbines, farms, farmById, statusMeta } from '../mock/farm.js';
import { defectCountByTurbine } from '../mock/defect.js';
import { sortiesByTurbine } from '../mock/patrol.js';

const props = defineProps({ item: Object, canBack: Boolean });
const emit = defineEmits(['push', 'back', 'close', 'goto-admin']);

const page = ref(1);
const pageSize = 14;
watch(() => props.item, () => { page.value = 1; });

const kind = computed(() => props.item?.kind || '');
const params = computed(() => props.item?.params || {});
const title = computed(() => props.item?.title || '');
const subtitle = computed(() => props.item?.subtitle || '');
const defect = computed(() => (kind.value === 'defect-detail' ? events.find((e) => e.id === params.value.eventId) : null));
const order = computed(() => (kind.value === 'order-detail' ? orders.find((o) => o.id === params.value.orderId) : null));
const img = computed(() => (kind.value === 'image-detail' ? imageById[params.value.imageId] : null));

const imgColumns = [
  { key: 'k', title: '字段', width: 130 },
  { key: 'v', title: '内容', width: 320 },
];
const imgRows = computed(() => {
  const i = img.value;
  if (!i) return [];
  return [
    { k: '影像编号', v: i.id },
    { k: '所属架次', v: i.sortieId },
    { k: '风场 / 机位', v: `${i.farmName} · ${i.turbineCode}` },
    { k: '航线 / 部件', v: `${i.routeName} · ${i.aiPart}` },
    { k: 'AI 识别结果', v: i.aiType || '未检出缺陷' },
    { k: '识别模型', v: i.model || '—' },
    { k: '置信度', v: i.aiConf != null ? i.aiConf.toFixed(3) : '—' },
    { k: '判定等级', v: i.level || '—' },
    { k: '判定依据', v: i.criterion || '—' },
    { k: '复核结果', v: i.auditStatus || '待复核' },
    { k: '复核人 / 时间', v: i.reviewedBy ? `${i.reviewedBy} · ${fmt(i.reviewedAt)}` : '—' },
    { k: '驳回原因', v: i.rejectReason || '—' },
    { k: '缺陷位置', v: i.pos || '—' },
    { k: '关联事件', v: i.eventId || '—' },
  ];
});

const PARAM_LABELS = { day: '日期', type: '缺陷类型', part: '部件', level: '等级', farmId: '风场', status: '状态', range: '时间范围' };
function labelOf(k) { return PARAM_LABELS[k] || k; }
const activeParams = computed(() => Object.fromEntries(
  Object.entries(params.value).filter(([k, v]) => v && !['eventId', 'orderId', 'imageId'].includes(k)),
));
function clearParam(k) { emit('push', { ...props.item, params: { ...params.value, [k]: '' } }); }

/* ---------------- 格式化 ---------------- */
const p2 = (n) => String(n).padStart(2, '0');
function fmt(d) {
  if (!d) return '—';
  const x = new Date(d);
  return `${p2(x.getMonth() + 1)}-${p2(x.getDate())} ${p2(x.getHours())}:${p2(x.getMinutes())}`;
}
function dayKey(d) {
  const x = new Date(d);
  return `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}`;
}

/* ---------------- 行数据 ---------------- */
const rows = computed(() => {
  const p = params.value;
  const matchDay = (d) => !p.day || dayKey(d) === p.day;

  if (kind.value === 'image-layer') {
    return images
      .filter((i) => matchDay(i.at) && (!p.farmId || i.farmId === p.farmId) && (!p.part || i.aiPart === p.part))
      .sort((a, b) => b.at - a.at)
      .map((i) => ({
        ...i,
        atText: fmt(i.at),
        aiConfText: i.aiConf != null ? i.aiConf.toFixed(3) : '—',
        status: i.hasDefect ? (i.auditStatus || '待审核') : '—',
        opText: i.eventId ? '缺陷事件 ›' : '影像档案 ›',
      }));
  }

  if (kind.value === 'detect-layer') {
    return images
      .filter((i) => i.hasDefect && matchDay(i.at) && (!p.part || i.aiPart === p.part) && (!p.status || (i.auditStatus || '待审核') === p.status))
      .sort((a, b) => b.at - a.at)
      .map((i) => ({
        ...i,
        atText: fmt(i.at),
        aiConfText: i.aiConf != null ? i.aiConf.toFixed(3) : '—',
        status: i.auditStatus || '待审核',
        opText: i.eventId ? '缺陷事件 ›' : '影像档案 ›',
      }));
  }

  if (kind.value === 'event-layer') {
    return events
      .filter((e) => !e.mergedInto
        && matchDay(e.foundAt)
        && (!p.farmId || e.farmId === p.farmId)
        && (!p.turbineId || e.turbineId === p.turbineId)
        && (!p.type || e.type === p.type)
        && (!p.part || e.part === p.part)
        && (!p.level || e.level === p.level)
        && (!p.status || e.status === p.status))
      .sort((a, b) => b.foundAt - a.foundAt)
      .map((e) => ({ ...e, foundText: fmt(e.foundAt), opText: '缺陷详情 ›' }));
  }

  if (kind.value === 'cover-farm') {
    const list = p.farmId ? turbines.filter((t) => t.farmId === p.farmId) : turbines;
    return list
      .map((t) => {
        const ss = sortiesByTurbine[t.id] || [];
        const lastAt = ss.length ? new Date(Math.max(...ss.map((x) => new Date(x.at).getTime()))) : null;
        const ageDays = lastAt ? Math.floor((Date.now() - lastAt) / 86400000) : null;
        return {
          id: t.id, code: t.code, farmName: t.farmName, model: t.model,
          sorties: ss.length, photos: ss.reduce((s, x) => s + x.photos, 0),
          lastText: lastAt ? fmt(lastAt) : '—', ageDays: ageDays == null ? '—' : ageDays,
          coverState: ageDays == null ? '未巡' : ageDays <= 15 ? '已覆盖' : ageDays <= 30 ? '临近超期' : '超期未巡',
          defects: defectCountByTurbine[t.id] || 0,
          status: statusMeta[t.status].label,
          statusColor: statusMeta[t.status].color,
          opText: '机位缺陷明细 ›',
        };
      })
      .sort((a, b) => (a.ageDays === '—' ? -1 : b.ageDays === '—' ? 1 : b.ageDays - a.ageDays));
  }

  if (kind.value === 'order-layer') {
    return orders
      .filter((o) => matchDay(o.createdAt)
        && (!p.farmId || o.farmId === p.farmId)
        && (!p.status || o.status === p.status)
        && (!p.level || o.level === p.level))
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((o) => ({ ...o, createdText: fmt(o.createdAt), status: o.overdue && o.status !== '已闭环' ? '超期' : o.status, opText: '工单详情 ›' }));
  }

  if (kind.value === 'farm-detail') {
    const f = farmById[p.farmId] || farms[0];
    return f.turbines.map((t) => ({
      id: t.id, code: t.code, model: t.model, rated: `${t.rated} MW`, feeder: t.feeder,
      status: statusMeta[t.status].label, statusColor: statusMeta[t.status].color,
      sorties: (sortiesByTurbine[t.id] || []).length,
      defects: defectCountByTurbine[t.id] || 0,
      opText: '机位详情 ›',
    }));
  }
  return [];
});

const pagedRows = computed(() => rows.value.slice((page.value - 1) * pageSize, page.value * pageSize));

/* ---------------- 统计 ---------------- */
const stats = computed(() => {
  const r = rows.value;
  if (kind.value === 'image-layer') {
    const det = r.filter((i) => i.hasDefect).length;
    return [
      { label: '影像总数', value: r.length.toLocaleString() },
      { label: '含 AI 检出', value: det, color: '#35e0e6' },
      { label: '无检出留档', value: r.length - det },
      { label: '涉及架次', value: new Set(r.map((i) => i.sortieId)).size },
      { label: '涉及机位', value: new Set(r.map((i) => i.turbineCode)).size },
      { label: '影像占比', value: `${((r.length / images.length) * 100).toFixed(1)}%` },
    ];
  }
  if (kind.value === 'detect-layer') {
    return [
      { label: 'AI 检出总数', value: r.length.toLocaleString(), color: '#35e0e6' },
      { label: '人工确认', value: r.filter((i) => i.auditStatus === '已确认').length, color: '#21E6A1' },
      { label: '人工驳回', value: r.filter((i) => i.auditStatus === '已驳回').length, color: '#FF4D5E' },
      { label: '待复核', value: r.filter((i) => !i.auditStatus).length, color: '#FFB020' },
      { label: '平均置信度', value: r.length ? (r.reduce((s, x) => s + x.aiConf, 0) / r.length).toFixed(3) : '—' },
      { label: '复核通过率', value: r.length ? `${(((r.length - r.filter((i) => i.auditStatus === '已驳回').length) / r.length) * 100).toFixed(1)}%` : '—' },
    ];
  }
  if (kind.value === 'event-layer') {
    const c = (l) => r.filter((e) => e.level === l).length;
    return [
      { label: '缺陷事件', value: r.length.toLocaleString() },
      { label: '危急', value: c('危急'), color: '#FF4D5E' },
      { label: '严重', value: c('严重'), color: '#FFB020' },
      { label: '一般', value: c('一般') },
      { label: '未闭环', value: r.filter((e) => e.status !== '已闭环').length },
      { label: '超期', value: r.filter((e) => e.overdue).length, color: '#FF4D5E' },
    ];
  }
  if (kind.value === 'cover-farm') {
    return [
      { label: '机位总数', value: r.length },
      { label: '已覆盖', value: r.filter((x) => x.coverState === '已覆盖').length, color: '#21E6A1' },
      { label: '临近超期', value: r.filter((x) => x.coverState === '临近超期').length, color: '#FFB020' },
      { label: '超期未巡', value: r.filter((x) => x.coverState === '超期未巡').length, color: '#FF4D5E' },
      { label: '覆盖机位', value: r.filter((x) => x.coverState !== '未巡').length },
      { label: '覆盖占比', value: r.length ? `${((r.filter((x) => x.coverState !== '未巡').length / r.length) * 100).toFixed(1)}%` : '—' },
    ];
  }
  if (kind.value === 'order-layer') {
    return [
      { label: '工单数', value: r.length },
      { label: '待派单', value: r.filter((o) => o.status === '待派单').length, color: '#FFB020' },
      { label: '执行中', value: r.filter((o) => o.status === '执行中').length, color: '#35e0e6' },
      { label: '已闭环', value: r.filter((o) => o.status === '已闭环').length, color: '#21E6A1' },
      { label: '超期', value: r.filter((o) => o.status === '超期').length, color: '#FF4D5E' },
      { label: '需停机', value: r.filter((o) => o.needStop).length },
    ];
  }
  if (kind.value === 'farm-detail') {
    return [
      { label: '机位总数', value: r.length },
      { label: '运行', value: r.filter((x) => x.status === '运行').length, color: '#21E6A1' },
      { label: '故障', value: r.filter((x) => x.status === '故障').length, color: '#FF4D5E' },
      { label: '检修', value: r.filter((x) => x.status === '检修').length, color: '#FFB020' },
      { label: '停机', value: r.filter((x) => x.status === '停机').length },
      { label: '在办缺陷', value: r.reduce((s, x) => s + x.defects, 0) },
    ];
  }
  return [];
});

/* ---------------- 列 ---------------- */
const columns = computed(() => {
  if (kind.value === 'image-layer') {
    return [
      { key: 'id', title: '影像编号', width: 128, mono: true },
      { key: 'turbineCode', title: '机位', width: 68, mono: true },
      { key: 'farmName', title: '风场', width: 128 },
      { key: 'routeName', title: '航线', width: 128 },
      { key: 'aiPart', title: '部件', width: 62 },
      { key: 'aiType', title: 'AI 识别结果', width: 150 },
      { key: 'level', title: '建议等级', width: 88 },
      { key: 'aiConfText', title: '置信度', width: 78, mono: true },
      { key: 'atText', title: '采集时间', width: 118, mono: true },
      { key: 'status', title: '复核状态', width: 96 },
      { key: 'op', title: '操作', width: 100 },
    ];
  }
  if (kind.value === 'detect-layer') {
    return [
      { key: 'id', title: '影像编号', width: 128, mono: true },
      { key: 'turbineCode', title: '机位', width: 68, mono: true },
      { key: 'aiPart', title: '部件', width: 62 },
      { key: 'aiType', title: 'AI 识别类型', width: 148 },
      { key: 'level', title: '建议等级', width: 88 },
      { key: 'aiConfText', title: '置信度', width: 78, mono: true },
      { key: 'model', title: '识别模型', width: 150 },
      { key: 'atText', title: '采集时间', width: 118, mono: true },
      { key: 'status', title: '复核结果', width: 96 },
      { key: 'rejectReason', title: '驳回原因', width: 200 },
      { key: 'op', title: '操作', width: 100 },
    ];
  }
  if (kind.value === 'event-layer') {
    return [
      { key: 'code', title: '缺陷编号', width: 150, mono: true },
      { key: 'turbineCode', title: '机位', width: 68, mono: true },
      { key: 'farmName', title: '风场', width: 128 },
      { key: 'part', title: '部件', width: 62 },
      { key: 'type', title: '缺陷类型', width: 140 },
      { key: 'level', title: '等级', width: 80 },
      { key: 'pos', title: '位置', width: 180 },
      { key: 'foundText', title: '发现时间', width: 118, mono: true },
      { key: 'status', title: '状态', width: 92 },
      { key: 'op', title: '操作', width: 100 },
    ];
  }
  if (kind.value === 'cover-farm') {
    return [
      { key: 'code', title: '机位', width: 68, mono: true },
      { key: 'farmName', title: '风场', width: 136 },
      { key: 'model', title: '机型', width: 128 },
      { key: 'sorties', title: '本月架次', width: 88, mono: true },
      { key: 'photos', title: '采集影像', width: 88, mono: true },
      { key: 'lastText', title: '最近巡检', width: 118, mono: true },
      { key: 'ageDays', title: '距今天数', width: 86, mono: true },
      { key: 'status', title: '覆盖状态', width: 100 },
      { key: 'defects', title: '在办缺陷', width: 86, mono: true },
      { key: 'op', title: '操作', width: 120 },
    ];
  }
  if (kind.value === 'order-layer') {
    return [
      { key: 'code', title: '工单号', width: 158, mono: true },
      { key: 'category', title: '类别', width: 96 },
      { key: 'turbineCode', title: '机位', width: 68, mono: true },
      { key: 'farmName', title: '风场', width: 128 },
      { key: 'type', title: '作业内容', width: 196 },
      { key: 'level', title: '等级', width: 80 },
      { key: 'team', title: '班组', width: 118 },
      { key: 'createdText', title: '创建时间', width: 118, mono: true },
      { key: 'status', title: '状态', width: 92 },
      { key: 'op', title: '操作', width: 100 },
    ];
  }
  if (kind.value === 'farm-detail') {
    return [
      { key: 'code', title: '机位', width: 68, mono: true },
      { key: 'model', title: '机型', width: 132 },
      { key: 'rated', title: '额定容量', width: 92, mono: true },
      { key: 'feeder', title: '集电线路', width: 88 },
      { key: 'status', title: '机组状态', width: 96 },
      { key: 'sorties', title: '本月巡检', width: 88, mono: true },
      { key: 'defects', title: '在办缺陷', width: 88, mono: true },
      { key: 'op', title: '操作', width: 100 },
    ];
  }
  return [];
});

/* ---------------- 行点击继续下钻 ---------------- */
function onRowClick(row) {
  if (kind.value === 'image-layer' || kind.value === 'detect-layer') {
    if (row.eventId) openDefect({ id: row.eventId });
    else emit('push', {
      kind: 'image-detail',
      title: `影像 ${row.id} · 档案`,
      subtitle: `${row.farmName} ${row.turbineCode} · ${row.routeName}`,
      params: { imageId: row.id },
    });
    return;
  }
  if (kind.value === 'event-layer' || kind.value === 'cover-farm') {
    if (row.id && String(row.id).startsWith('EV-')) { openDefect(row); return; }
    // 机位行 → 该机位缺陷明细
    emit('push', {
      kind: 'event-layer',
      title: `机位 ${row.code} · 缺陷明细`,
      subtitle: `${row.farmName} · ${row.model}`,
      params: { turbineId: row.id },
    });
    // 机位维度用 turbineId 过滤
    return;
  }
  if (kind.value === 'order-layer') { openOrder(row); return; }
  if (kind.value === 'farm-detail') {
    emit('push', {
      kind: 'event-layer',
      title: `机位 ${row.code} · 缺陷明细`,
      subtitle: `${row.model} · ${row.rated}`,
      params: { turbineId: row.id },
    });
  }
}
function openDefect(e) { emit('push', { kind: 'defect-detail', title: `${e.type || '缺陷'} 详情`, subtitle: e.code || '', params: { eventId: e.id } }); }
function openOrder(o) { emit('push', { kind: 'order-detail', title: o.code, subtitle: `${o.category} · ${o.farmName} ${o.turbineCode}`, params: { orderId: o.id } }); }

function tagStyle(label) {
  const c = {
    待派单: '#FFB020', 已派单: '#35E0E6', 执行中: '#ACF1FF', 待验收: '#21E6A1', 已闭环: '#7f93a6',
    已确认: '#21E6A1', 已驳回: '#FF4D5E', 待审核: '#FFB020', 超期: '#FF4D5E',
    已覆盖: '#21E6A1', 临近超期: '#FFB020', 超期未巡: '#FF4D5E', 未巡: '#7f93a6',
    运行: '#21E6A1', 故障: '#FF4D5E', 检修: '#FFB020', 停机: '#7f93a6',
  }[label] || '#7f93a6';
  return { color: c, borderColor: c + '66', background: c + '1A' };
}

/* ---------------- 管理端深链 ---------------- */
const ADMIN_ROUTE = {
  'event-layer': '/diz/events',
  'image-layer': '/diz/images',
  'image-detail': '/diz/images',
  'detect-layer': '/diz/audit',
  'order-layer': '/biz/orders',
  'cover-farm': '/check/tasks',
  'farm-detail': '/gis/farms',
  'turbine-detail': '/iot/turbines',
  'defect-detail': '/diz/events',
  'order-detail': '/biz/orders',
};
function gotoAdmin() {
  const p = params.value;
  const q = Object.fromEntries(Object.entries({
    turbine: p.turbineId, type: p.type, part: p.part, level: p.level, farm: p.farmId, event: p.eventId, order: p.orderId,
  }).filter(([, v]) => v));
  emit('goto-admin', { path: ADMIN_ROUTE[kind.value] || '/diz/events', query: q });
}
</script>

<style scoped>
.dl__back {
  height: 26px; padding: 0 12px; font-size: 12px;
  background: rgba(10, 34, 56, 0.7); color: #35e0e6;
  border: 1px solid rgba(53, 224, 230, 0.4); border-radius: 4px; cursor: pointer;
}
.dl__back:hover { background: rgba(53, 224, 230, 0.15); }
.dl__stats { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; margin-bottom: 12px; }
.dl__stat {
  background: linear-gradient(180deg, rgba(53, 224, 230, 0.1), rgba(53, 224, 230, 0.02));
  border-left: 2px solid #2e9fb9; padding: 8px 10px;
}
.dl__stat b { display: block; font-size: 20px; color: #acf1ff; font-family: 'DIN Alternate', 'Bahnschrift', sans-serif; }
.dl__stat span { font-size: 11px; color: #6fa9c4; letter-spacing: 1px; }
.dl__filters { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
.dl__chip {
  font-size: 11.5px; color: #9fd8ec; border: 1px solid rgba(53, 224, 230, 0.3);
  background: rgba(10, 34, 56, 0.6); border-radius: 3px; padding: 2px 8px;
}
.dl__chip i { font-style: normal; margin-left: 6px; cursor: pointer; color: #ff6b77; }
.dl__hint { font-size: 11.5px; color: #5f8ca6; }
.dl__count { margin-left: auto; font-size: 12px; color: #6fa9c4; }
.dl__tag { display: inline-block; padding: 1px 8px; border-radius: 10px; border: 1px solid; font-size: 11.5px; }
.dl__link { color: #35e0e6; }
.dl__dim { color: #5f8ca6; }
.dl__foot { display: flex; align-items: center; gap: 12px; margin-top: 14px; font-size: 11.5px; color: #5f8ca6; }
.dl__spacer { flex: 1; }
.dl__go {
  height: 28px; padding: 0 14px; font-size: 12px; cursor: pointer;
  color: #35e0e6; background: rgba(53, 224, 230, 0.1);
  border: 1px solid rgba(53, 224, 230, 0.4); border-radius: 4px;
}
.dl__go:hover { background: rgba(53, 224, 230, 0.2); }
.dl__crumb { font-size: 11.5px; color: #6fa9c4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* 单张影像档案 */
.imgd { display: grid; grid-template-columns: 420px 1fr; gap: 18px; }
.imgd__left > :deep(.thumb) { border: 1px solid rgba(53, 224, 230, 0.25); }
.imgd__meta {
  display: flex; gap: 14px; margin-top: 10px; padding: 8px 10px;
  background: rgba(10, 34, 56, 0.6); border-left: 2px solid #2e9fb9;
  font-size: 11.5px; color: #9fd8ec;
}
.imgd__right { min-width: 0; }
.imgd__ops { display: flex; align-items: center; gap: 12px; margin-top: 14px; }
</style>
