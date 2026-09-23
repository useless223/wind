<template>
  <div v-if="defect" class="dd" :class="`dd--${theme}`">
    <!-- 头部标签行 -->
    <div class="dd__tags">
      <LevelTag :level="defect.level" />
      <span class="dd__status" :class="statusCls">{{ defect.status }}</span>
      <span v-if="defect.overdue" class="dd__overdue">已超期 {{ -defect.daysLeft }} 天</span>
      <span v-else-if="defect.status !== '已闭环'" class="dd__sla">剩余 {{ defect.daysLeft }} 天</span>
      <span v-if="defect.mergedInto" class="dd__merged">已并入 {{ defect.mergedInto }}</span>
      <span v-else-if="defect.mergedCount > 1" class="dd__merged">已收敛 {{ defect.mergedCount }} 条告警</span>
    </div>

    <!-- 影像证据 -->
    <div class="dd__section">
      <h4 class="dd__h4">影像证据 <em v-if="imageList.length">{{ imageList.length }} 张</em></h4>
      <div v-if="imageList.length" class="dd__viewer">
        <DefectThumb
          class="dd__main"
          :part="defect.part"
          :box="current.box || undefined"
          :label="`${defect.type} ${(current.conf != null ? current.conf : defect.aiConf) ?? ''}`"
          :level-of="defect.level"
          :caption="captionOf(current)"
        />
        <div class="dd__thumbs">
          <button
            v-for="(im, i) in imageList" :key="im.id"
            class="dd__thumb" :class="{ on: i === idx }" @click="idx = i"
          >
            <DefectThumb :part="defect.part" :box="im.box || undefined" :level-of="defect.level" />
          </button>
        </div>
      </div>
      <div v-else class="dd__noimg">
        该缺陷来自 <b>{{ defect.source }}</b>，无影像证据。处置依据为监测趋势与阈值越限记录。
      </div>
    </div>

    <!-- 基本信息 -->
    <div class="dd__section">
      <h4 class="dd__h4">基本信息</h4>
      <dl class="dd__kv">
        <div v-for="r in basicRows" :key="r.k">
          <dt>{{ r.k }}</dt><dd>{{ r.v }}</dd>
        </div>
      </dl>
    </div>

    <!-- 分级依据 -->
    <div class="dd__section">
      <h4 class="dd__h4">定级依据</h4>
      <div class="dd__crit">
        <div class="dd__crit-lv"><LevelTag :level="defect.level" /> 判定口径</div>
        <p>{{ defect.criterion }}</p>
      </div>
      <table class="dd__levels">
        <thead><tr><th>等级</th><th>判定口径</th><th>处理时限</th></tr></thead>
        <tbody>
          <tr v-for="l in rule?.levels || []" :key="l.level" :class="{ on: l.level === defect.level }">
            <td><LevelTag :level="l.level" /></td>
            <td>{{ l.criterion }}</td>
            <td class="mono">{{ l.deadline }} 天</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 处理措施 -->
    <div class="dd__section">
      <h4 class="dd__h4">标准处理措施</h4>
      <p class="dd__action">{{ defect.action }}</p>
    </div>

    <!-- 处理流 -->
    <div class="dd__section">
      <h4 class="dd__h4">处理流程</h4>
      <ol class="dd__flow">
        <li v-for="s in flow" :key="s.name" :class="{ done: s.at, cur: s.cur }">
          <span class="dd__dot"></span>
          <div>
            <b>{{ s.name }}</b>
            <em>{{ s.at ? fmtFull(s.at) : '—' }}</em>
          </div>
        </li>
      </ol>
    </div>

    <!-- 关联工单 -->
    <div class="dd__section">
      <h4 class="dd__h4">关联工单</h4>
      <div v-if="order" class="dd__order" @click="$emit('open-order', order)">
        <div>
          <b class="mono">{{ order.code }}</b>
          <span class="dd__order-cat">{{ order.category }}</span>
        </div>
        <div class="dd__order-meta">
          {{ order.team || '未派单' }}{{ order.owner ? ' · ' + order.owner : '' }} ·
          {{ order.workPermit || '无工作票' }} · 计划完工 {{ fmtDate(order.planEnd) }}
        </div>
        <span class="dd__order-go">查看工单 ›</span>
      </div>
      <p v-else class="dd__muted">尚未生成工单。可在下方「转工单」按标准措施派发。</p>
    </div>

    <slot name="footer" />
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import DefectThumb from './DefectThumb.vue';
import LevelTag from './LevelTag.vue';
import { imageById, ruleById, ruleByType } from '../mock/defect.js';
import { orderById } from '../mock/order.js';

const props = defineProps({
  defect: Object,
  theme: { type: String, default: 'light' },
});
defineEmits(['open-order']);

const idx = ref(0);
watch(() => props.defect, () => { idx.value = 0; });

const imageList = computed(() =>
  (props.defect?.images || []).map((id) => imageById[id]).filter(Boolean),
);
const current = computed(() => imageList.value[idx.value] || {});
const rule = computed(() => ruleById[props.defect?.ruleId] || ruleByType[props.defect?.type]);
const order = computed(() => (props.defect?.orderId ? orderById[props.defect.orderId] : null));

function p(n) { return String(n).padStart(2, '0'); }
/** 影像图注：字段缺失时逐项降级，绝不把 undefined 直接渲染到界面上 */
function captionOf(im) {
  if (!im || !im.id) return '影像证据';
  const bits = [
    im.device || '无人机采集',
    im.at ? fmtFull(im.at) : '',
    im.alt != null ? `高度 ${im.alt} m` : '',
  ].filter(Boolean);
  return bits.join(' · ');
}
function fmtFull(d) {
  if (!d) return '—';
  const x = new Date(d);
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())} ${p(x.getHours())}:${p(x.getMinutes())}`;
}
function fmtDate(d) {
  if (!d) return '—';
  const x = new Date(d);
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
}

const basicRows = computed(() => {
  const d = props.defect;
  if (!d) return [];
  return [
    { k: '缺陷编号', v: d.code },
    { k: '事件 ID', v: d.id },
    { k: '风场', v: d.farmName },
    { k: '机位', v: `${d.turbineCode}（${d.model}）` },
    { k: '部件 / 位置', v: `${d.part} · ${d.pos}` },
    { k: '缺陷类型', v: d.type },
    { k: '发现方式', v: d.source },
    { k: '发现时间', v: fmtFull(d.foundAt) },
    { k: '识别模型', v: d.aiModel || '—' },
    { k: 'AI 置信度', v: d.aiConf != null ? d.aiConf.toFixed(3) : '—' },
    { k: '处理时限', v: `${fmtDate(d.deadlineAt)}（${rule.value?.levels.find((l) => l.level === d.level)?.deadline ?? '—'} 天）` },
    { k: '责任班组', v: d.assignee || '未派单' },
    { k: '当前状态', v: d.status },
    { k: '闭环时间', v: d.closedAt ? fmtFull(d.closedAt) : '—' },
  ];
});

const statusCls = computed(() => ({
  待派单: 's-wait', 已派单: 's-assigned', 执行中: 's-doing', 待验收: 's-check', 已闭环: 's-closed', 已驳回: 's-reject',
}[props.defect?.status] || 's-wait'));

const flow = computed(() => {
  const d = props.defect;
  if (!d) return [];
  const o = order.value;
  const base = [
    { name: 'AI 识别 / 监测告警', at: d.foundAt },
    { name: '人工复核确认', at: d.images?.length ? new Date(new Date(d.foundAt).getTime() + 30 * 60000) : d.foundAt },
    { name: '生成缺陷事件', at: d.foundAt },
    { name: '派发工单', at: o?.createdAt || null },
    { name: '现场处置', at: o?.actualStart || null },
    { name: '验收与闭环', at: d.closedAt || null },
  ];
  const firstPending = base.findIndex((x) => !x.at);
  return base.map((x, i) => ({ ...x, cur: i === firstPending }));
});
</script>

<style scoped>
.dd { display: flex; flex-direction: column; gap: 16px; }
.dd__tags { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dd__status { font-size: 11.5px; padding: 1px 8px; border-radius: 10px; border: 1px solid; }
.s-wait { color: #c67c00; background: #fdf5e6; border-color: #f6ddb0; }
.s-assigned { color: #1668dc; background: #eaf2fd; border-color: #c4dcf8; }
.s-doing { color: #7c3aed; background: #f3eefe; border-color: #ddd0fb; }
.s-check { color: #0d9488; background: #e6faf7; border-color: #b7ece6; }
.s-closed { color: #5b6b80; background: #f2f5f8; border-color: #dfe6ee; }
.s-reject { color: #d92b3d; background: #fdeef0; border-color: #f8c3c9; }
.dd__overdue { font-size: 11.5px; color: #d92b3d; background: #fdeef0; border: 1px solid #f8c3c9; padding: 1px 8px; border-radius: 10px; }
.dd__sla { font-size: 11.5px; color: #5b6b80; }
.dd__merged { font-size: 11.5px; color: #7c3aed; background: #f3eefe; border: 1px solid #ddd0fb; padding: 1px 8px; border-radius: 10px; }

.dd__section { border-top: 1px dashed #eef2f5; padding-top: 12px; }
.dd__section:first-of-type { border-top: none; padding-top: 0; }
.dd__h4 { margin: 0 0 10px; font-size: 13px; font-weight: 600; color: #1f2d3d; }
.dd__h4 em { font-style: normal; font-size: 11.5px; color: #98a6b7; font-weight: 400; margin-left: 6px; }

.dd__viewer { display: flex; flex-direction: column; gap: 8px; }
.dd__main { border-radius: 8px; border: 1px solid #eef2f5; }
.dd__thumbs { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px; }
.dd__thumb {
  flex: none; width: 92px; padding: 0; border: 1px solid #e6ecf2; border-radius: 6px;
  overflow: hidden; cursor: pointer; background: none;
}
.dd__thumb.on { border-color: #1668dc; box-shadow: 0 0 0 2px rgba(22, 104, 220, 0.15); }
.dd__noimg {
  padding: 18px; background: #f7fafc; border-radius: 8px;
  font-size: 12.5px; color: #6b7c93; line-height: 1.7;
}

.dd__kv { display: grid; grid-template-columns: 1fr 1fr; gap: 0 18px; margin: 0; }
.dd__kv > div { display: flex; gap: 8px; padding: 6px 0; border-bottom: 1px solid #f5f8fa; font-size: 12.5px; }
.dd__kv dt { flex: none; width: 84px; color: #98a6b7; margin: 0; }
.dd__kv dd { margin: 0; color: #1f2d3d; word-break: break-all; }

.dd__crit { background: #f7fafc; border-radius: 8px; padding: 10px 12px; margin-bottom: 10px; }
.dd__crit-lv { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #6b7c93; margin-bottom: 4px; }
.dd__crit p { margin: 0; font-size: 12.5px; color: #1f2d3d; line-height: 1.6; }
.dd__levels { width: 100%; border-collapse: collapse; font-size: 12px; }
.dd__levels th { text-align: left; color: #98a6b7; font-weight: 400; padding: 6px 8px; background: #f7f9fb; }
.dd__levels td { padding: 6px 8px; border-bottom: 1px solid #f2f5f8; color: #45566b; }
.dd__levels tr.on td { background: #fdfaf2; color: #1f2d3d; }
.dd__levels .mono { font-variant-numeric: tabular-nums; }

.dd__action { margin: 0; font-size: 12.5px; color: #45566b; line-height: 1.7; }
.dd__muted { margin: 0; font-size: 12.5px; color: #98a6b7; }

.dd__flow { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.dd__flow li { display: flex; gap: 10px; align-items: flex-start; padding: 5px 0; position: relative; }
.dd__flow li::before {
  content: ''; position: absolute; left: 4px; top: 16px; bottom: -6px; width: 1px; background: #eef2f5;
}
.dd__flow li:last-child::before { display: none; }
.dd__dot { flex: none; width: 9px; height: 9px; margin-top: 4px; border-radius: 50%; background: #dfe6ee; }
.dd__flow li.done .dd__dot { background: #1668dc; }
.dd__flow li.cur .dd__dot { background: #f59e0b; box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.18); }
.dd__flow b { display: block; font-size: 12.5px; font-weight: 500; color: #45566b; }
.dd__flow li.cur b { color: #1f2d3d; font-weight: 600; }
.dd__flow em { font-style: normal; font-size: 11.5px; color: #98a6b7; }

.dd__order {
  border: 1px solid #e6ecf2; border-radius: 8px; padding: 10px 12px;
  display: flex; flex-direction: column; gap: 4px; cursor: pointer; position: relative;
}
.dd__order:hover { border-color: #1668dc; background: #f9fbfe; }
.dd__order b { font-size: 13px; color: #1f2d3d; }
.dd__order-cat { margin-left: 8px; font-size: 11.5px; color: #1668dc; background: #eaf2fd; padding: 1px 6px; border-radius: 4px; }
.dd__order-meta { font-size: 12px; color: #6b7c93; }
.dd__order-go { position: absolute; right: 12px; top: 10px; font-size: 12px; color: #1668dc; }

/* 深色 */
.dd--dark .dd__section { border-top-color: rgba(53, 224, 230, 0.14); }
.dd--dark .dd__h4 { color: #d8f6ff; }
.dd--dark .dd__h4 em { color: #6fa9c4; }
.dd--dark .dd__main { border-color: rgba(53, 224, 230, 0.25); }
.dd--dark .dd__thumb { border-color: rgba(53, 224, 230, 0.22); }
.dd--dark .dd__thumb.on { border-color: #35e0e6; box-shadow: 0 0 0 2px rgba(53, 224, 230, 0.22); }
.dd--dark .dd__kv > div { border-bottom-color: rgba(53, 224, 230, 0.1); }
.dd--dark .dd__kv dt { color: #6fa9c4; }
.dd--dark .dd__kv dd { color: #c4e6f5; }
.dd--dark .dd__crit { background: rgba(53, 224, 230, 0.06); }
.dd--dark .dd__crit p { color: #c4e6f5; }
.dd--dark .dd__levels th { background: rgba(53, 224, 230, 0.07); color: #6fa9c4; }
.dd--dark .dd__levels td { color: #9fd8ec; border-bottom-color: rgba(53, 224, 230, 0.1); }
.dd--dark .dd__levels tr.on td { background: rgba(255, 176, 32, 0.08); color: #eafcff; }
.dd--dark .dd__action { color: #c4e6f5; }
.dd--dark .dd__muted { color: #6fa9c4; }
.dd--dark .dd__noimg { background: rgba(53, 224, 230, 0.06); color: #9fd8ec; }
.dd--dark .dd__flow li::before { background: rgba(53, 224, 230, 0.14); }
.dd--dark .dd__flow .dd__dot { background: #35586e; }
.dd--dark .dd__flow li.done .dd__dot { background: #35e0e6; }
.dd--dark .dd__flow b { color: #9fd8ec; }
.dd--dark .dd__flow li.cur b { color: #eafcff; }
.dd--dark .dd__flow em { color: #5f8ca6; }
.dd--dark .dd__order { border-color: rgba(53, 224, 230, 0.25); }
.dd--dark .dd__order:hover { background: rgba(53, 224, 230, 0.06); }
.dd--dark .dd__order b { color: #acf1ff; }
.dd--dark .dd__order-meta { color: #7fb5cd; }
.dd--dark .dd__sla { color: #6fa9c4; }
</style>
