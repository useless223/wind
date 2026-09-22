<template>
  <div v-if="order" class="od" :class="`od--${theme}`">
    <div class="od__tags">
      <span class="od__cat">{{ order.category }}</span>
      <LevelTag :level="order.level" />
      <span class="od__status" :class="statusCls">{{ order.status }}</span>
      <span v-if="order.overdue" class="od__overdue">已超期 {{ Math.round((new Date() - new Date(order.planEnd)) / 86400000) }} 天</span>
      <span v-if="order.needStop" class="od__stop">需停机作业</span>
    </div>

    <div class="od__section">
      <h4 class="od__h4">工单信息</h4>
      <dl class="od__kv">
        <div v-for="r in rows" :key="r.k"><dt>{{ r.k }}</dt><dd>{{ r.v }}</dd></div>
      </dl>
    </div>

    <div class="od__section">
      <h4 class="od__h4">时间节点</h4>
      <div class="od__times">
        <div v-for="t in times" :key="t.label" class="od__time" :class="{ warn: t.warn }">
          <span>{{ t.label }}</span>
          <b>{{ fmt(t.at) }}</b>
        </div>
      </div>
    </div>

    <div class="od__section">
      <h4 class="od__h4">安全措施与资源</h4>
      <div class="od__grid">
        <div class="od__cell"><span>工作票号</span><b class="mono">{{ order.workPermit || '未签发' }}</b></div>
        <div class="od__cell"><span>停电窗口</span><b>{{ order.powerOffWindow }}</b></div>
        <div class="od__cell"><span>主要备件</span><b>{{ order.spares }}</b></div>
        <div class="od__cell"><span>预计费用</span><b class="mono">¥ {{ order.cost.toLocaleString() }}</b></div>
      </div>
    </div>

    <div class="od__section">
      <h4 class="od__h4">作业工序</h4>
      <ol class="od__steps">
        <li v-for="(s, i) in order.steps" :key="s.name" :class="{ done: s.done, cur: !s.done && (i === 0 || order.steps[i - 1].done) }">
          <span class="od__no">{{ i + 1 }}</span>
          <div>
            <b>{{ s.name }}</b>
            <em>{{ s.role }}{{ s.at ? ' · ' + fmt(s.at) : '' }}</em>
          </div>
        </li>
      </ol>
    </div>

    <div v-if="defect" class="od__section">
      <h4 class="od__h4">来源缺陷</h4>
      <div class="od__defect" @click="$emit('open-defect', defect)">
        <div class="od__defect-main">
          <LevelTag :level="defect.level" />
          <b>{{ defect.type }}</b>
          <span>{{ defect.turbineCode }} · {{ defect.pos }}</span>
        </div>
        <span class="od__defect-go">查看缺陷详情 ›</span>
      </div>
    </div>

    <div v-if="order.remindCount" class="od__section">
      <h4 class="od__h4">催办记录</h4>
      <div class="od__remind">
        已催办 <b>{{ order.remindCount }}</b> 次，最近一次 {{ fmt(order.lastRemindAt) }}，
        通知对象：{{ order.team || '未派单班组' }}{{ order.owner ? ' / ' + order.owner : '' }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import LevelTag from './LevelTag.vue';
import { events } from '../mock/defect.js';

const props = defineProps({ order: Object, theme: { type: String, default: 'light' } });
defineEmits(['open-defect']);

function p(n) { return String(n).padStart(2, '0'); }
function fmt(d) {
  if (!d) return '—';
  const x = new Date(d);
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())} ${p(x.getHours())}:${p(x.getMinutes())}`;
}

const defect = computed(() => (props.order?.eventId ? events.find((e) => e.id === props.order.eventId) : null));

const statusCls = computed(() => ({
  待派单: 's-wait', 已派单: 's-assigned', 执行中: 's-doing', 待验收: 's-check', 已闭环: 's-closed',
}[props.order?.status] || 's-wait'));

const rows = computed(() => {
  const o = props.order;
  if (!o) return [];
  return [
    { k: '工单号', v: o.code },
    { k: '工单类别', v: o.category },
    { k: '风场 / 机位', v: `${o.farmName} ${o.turbineCode}` },
    { k: '机型', v: o.model },
    { k: '部件', v: o.part },
    { k: '作业内容', v: o.type },
    { k: '缺陷位置', v: o.pos },
    { k: '关联缺陷', v: o.eventCode || '无（计划性作业）' },
    { k: '执行班组', v: o.team || '待派单' },
    { k: '工作负责人', v: o.owner || '待指派' },
    { k: '报修人', v: o.reporter },
    { k: '当前状态', v: o.status },
  ];
});

const times = computed(() => {
  const o = props.order;
  if (!o) return [];
  return [
    { label: '创建时间', at: o.createdAt },
    { label: '计划开工', at: o.planStart },
    { label: '计划完工', at: o.planEnd, warn: o.overdue },
    { label: '实际开工', at: o.actualStart },
    { label: '实际完工', at: o.actualEnd },
  ];
});
</script>

<style scoped>
.od { display: flex; flex-direction: column; gap: 16px; }
.od__tags { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.od__cat { font-size: 11.5px; color: #1668dc; background: #eaf2fd; border: 1px solid #c4dcf8; padding: 1px 8px; border-radius: 10px; }
.od__status, .od__overdue, .od__stop { font-size: 11.5px; padding: 1px 8px; border-radius: 10px; border: 1px solid; }
.s-wait { color: #c67c00; background: #fdf5e6; border-color: #f6ddb0; }
.s-assigned { color: #1668dc; background: #eaf2fd; border-color: #c4dcf8; }
.s-doing { color: #7c3aed; background: #f3eefe; border-color: #ddd0fb; }
.s-check { color: #0d9488; background: #e6faf7; border-color: #b7ece6; }
.s-closed { color: #5b6b80; background: #f2f5f8; border-color: #dfe6ee; }
.od__overdue { color: #d92b3d; background: #fdeef0; border-color: #f8c3c9; }
.od__stop { color: #b45309; background: #fff7ed; border-color: #fed7aa; }

.od__section { border-top: 1px dashed #eef2f5; padding-top: 12px; }
.od__section:first-of-type { border-top: none; padding-top: 0; }
.od__h4 { margin: 0 0 10px; font-size: 13px; font-weight: 600; color: #1f2d3d; }

.od__kv { display: grid; grid-template-columns: 1fr 1fr; gap: 0 18px; margin: 0; }
.od__kv > div { display: flex; gap: 8px; padding: 6px 0; border-bottom: 1px solid #f5f8fa; font-size: 12.5px; }
.od__kv dt { flex: none; width: 84px; color: #98a6b7; margin: 0; }
.od__kv dd { margin: 0; color: #1f2d3d; }

.od__times { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.od__time { background: #f7fafc; border-radius: 8px; padding: 8px 10px; }
.od__time span { display: block; font-size: 11.5px; color: #98a6b7; }
.od__time b { font-size: 12.5px; color: #1f2d3d; font-variant-numeric: tabular-nums; }
.od__time.warn { background: #fdeef0; }
.od__time.warn b { color: #d92b3d; }

.od__grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
.od__cell { background: #f7fafc; border-radius: 8px; padding: 8px 10px; }
.od__cell span { display: block; font-size: 11.5px; color: #98a6b7; }
.od__cell b { font-size: 12.5px; color: #1f2d3d; }
.mono { font-variant-numeric: tabular-nums; }

.od__steps { list-style: none; margin: 0; padding: 0; }
.od__steps li { display: flex; gap: 10px; align-items: flex-start; padding: 5px 0; position: relative; }
.od__steps li::before { content: ''; position: absolute; left: 9px; top: 18px; bottom: -6px; width: 1px; background: #eef2f5; }
.od__steps li:last-child::before { display: none; }
.od__no {
  flex: none; width: 19px; height: 19px; line-height: 19px; text-align: center;
  border-radius: 50%; background: #eef2f5; color: #98a6b7; font-size: 11px;
}
.od__steps li.done .od__no { background: #1668dc; color: #fff; }
.od__steps li.cur .od__no { background: #f59e0b; color: #fff; box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.18); }
.od__steps b { display: block; font-size: 12.5px; font-weight: 500; color: #45566b; }
.od__steps li.cur b { color: #1f2d3d; font-weight: 600; }
.od__steps em { font-style: normal; font-size: 11.5px; color: #98a6b7; }

.od__defect {
  border: 1px solid #e6ecf2; border-radius: 8px; padding: 10px 12px;
  display: flex; align-items: center; gap: 10px; cursor: pointer;
}
.od__defect:hover { border-color: #1668dc; background: #f9fbfe; }
.od__defect-main { display: flex; align-items: center; gap: 8px; min-width: 0; }
.od__defect-main b { font-size: 13px; color: #1f2d3d; }
.od__defect-main span:last-child { font-size: 12px; color: #6b7c93; }
.od__defect-go { margin-left: auto; font-size: 12px; color: #1668dc; }

.od__remind { font-size: 12.5px; color: #6b7c93; line-height: 1.8; background: #fff7ed; border-radius: 8px; padding: 10px 12px; }
.od__remind b { color: #b45309; }

/* 深色 */
.od--dark .od__section { border-top-color: rgba(53, 224, 230, 0.14); }
.od--dark .od__h4 { color: #d8f6ff; }
.od--dark .od__kv > div { border-bottom-color: rgba(53, 224, 230, 0.1); }
.od--dark .od__kv dt { color: #6fa9c4; }
.od--dark .od__kv dd { color: #c4e6f5; }
.od--dark .od__time, .od--dark .od__cell { background: rgba(53, 224, 230, 0.06); }
.od--dark .od__time span, .od--dark .od__cell span { color: #6fa9c4; }
.od--dark .od__time b, .od--dark .od__cell b { color: #acf1ff; }
.od--dark .od__time.warn { background: rgba(255, 77, 94, 0.12); }
.od--dark .od__steps li::before { background: rgba(53, 224, 230, 0.14); }
.od--dark .od__no { background: rgba(53, 224, 230, 0.12); color: #6fa9c4; }
.od--dark .od__steps li.done .od__no { background: #2e9fb9; color: #04121d; }
.od--dark .od__steps b { color: #9fd8ec; }
.od--dark .od__steps li.cur b { color: #eafcff; }
.od--dark .od__steps em { color: #5f8ca6; }
.od--dark .od__defect { border-color: rgba(53, 224, 230, 0.25); }
.od--dark .od__defect:hover { background: rgba(53, 224, 230, 0.06); }
.od--dark .od__defect-main b { color: #acf1ff; }
.od--dark .od__defect-main span:last-child { color: #7fb5cd; }
.od--dark .od__defect-go { color: #35e0e6; }
.od--dark .od__remind { background: rgba(255, 176, 32, 0.1); color: #d8c39a; }
</style>
