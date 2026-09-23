<template>
  <div class="fb">
    <div class="fb__track">
      <button
        v-for="s in board" :key="s.key"
        class="fb__step"
        :class="{ on: s.key === curKey, past: pos(s) < pos(curKey), todo: pos(s) > pos(curKey) }"
        :title="`${s.no}. ${s.name}——${s.pending ? `待处理 ${s.pending} ${s.pendingUnit}` : '本环节已清空'}`"
        @click="jump(s)"
      >
        <!-- 序号常显：用户需要一眼看出"这是第几步"；清空与否由右侧积压徽标表达 -->
        <span class="fb__no">{{ s.no }}</span>
        <span class="fb__name">{{ s.short }}</span>
        <span v-if="s.pending" class="fb__num">{{ s.pending }}</span>
      </button>
    </div>

    <div class="fb__right">
      <button class="fb__guide" @click="guide = true">
        <i>?</i> 使用指南
      </button>
      <button v-if="next" class="btn btn--sm btn--primary fb__next" @click="goNext">
        下一步 · {{ next.name }} →
      </button>
    </div>
  </div>

  <FlowGuide v-model="guide" :current="curKey" />
</template>

<script setup>
/**
 * 巡检闭环流程条 —— 全站统一。
 *
 * 作用：让用户在任何一个巡检相关页面上，都能立刻回答三个问题：
 *   ① 我这条业务走到第几步了（当前步高亮）
 *   ② 哪一步还堆着活（每个环节的红色积压数）
 *   ③ 我下一步该点哪（右侧「下一步」按钮直达最该处理的那条）
 *
 * 数据全部来自 mock/flow.js，页面不自己算口径，避免各页说法不一致。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { flowBoard, nextBestAction, stepKeyOfTaskDetailed, FLOW_STEP_MAP } from '../mock/flow.js';
import FlowGuide from './FlowGuide.vue';

const props = defineProps({
  /** 当前步骤 key；不传则由 task 推导，再不行留空 */
  current: { type: String, default: '' },
  /** 带任务上下文的页面传入任务对象，流程条会精确到"这条任务走到哪了" */
  task: { type: Object, default: null },
  /** 这些页面（如闭环总览）自己已有更明显的下一步入口，可隐藏按钮 */
  hideNext: Boolean,
});

const route = useRoute();
const router = useRouter();

const tick = ref(0);
const guide = ref(false);

/**
 * 数据层是可变的普通对象，没有响应式信号可依赖：
 * 用户在页内点完一步（下发/执飞/判定…）后，本组件的积压数不会自己知道。
 * 这里以低频轮询兜底（页面不可见时跳过），代价可忽略，
 * 换来的是「流程条上的数字永远和列表里的数据对得上」。
 */
let timer = null;
onMounted(() => {
  timer = setInterval(() => { if (!document.hidden) tick.value++; }, 700);
});
onBeforeUnmount(() => clearInterval(timer));
watch(() => route.fullPath, () => { tick.value++; });

const board = computed(() => { tick.value; return flowBoard(); });

const curKey = computed(() => {
  void tick.value;
  if (props.current) return props.current;
  const k = stepKeyOfTaskDetailed(props.task);
  return k && FLOW_STEP_MAP[k] ? k : '';
});

const next = computed(() => { tick.value; return nextBestAction(); });

function pos(s) {
  if (!curKey.value) return FLOW_STEP_MAP.plan.no;
  return s.no - (FLOW_STEP_MAP[curKey.value]?.no || 0);
}

/** 点任意一步 → 直接落到"这一步现在最该做的那件事" */
function jump(s) {
  if (s.primary?.to) router.push(s.primary.to);
  else router.push(s.entry);
}

function goNext() {
  const a = next.value;
  if (!a) return;
  router.push(a.primary?.to || a.entry);
}
</script>

<style scoped>
.fb {
  display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
  background: #fff; border-radius: 10px;
  box-shadow: 0 1px 3px rgba(31, 45, 61, 0.05);
  padding: 7px 12px;
}
/* min-width 让空间不足时按钮区自动换到第二行，而不是把步骤条压成一条缝 */
.fb__track { display: flex; align-items: center; gap: 1px; flex: 1; min-width: 430px; overflow-x: auto; }
.fb__track::-webkit-scrollbar { height: 0; }

.fb__step {
  display: inline-flex; align-items: center; gap: 5px; flex: none;
  height: 30px; padding: 0 9px;
  border: none; background: transparent; border-radius: 15px;
  font-size: 12.5px; color: #98a6b7; cursor: pointer; white-space: nowrap;
}
.fb__step:hover { background: #f0f5fa; color: #1668dc; }
.fb__step.past { color: #45566b; }
.fb__step.on { background: #e8f1fd; color: #1668dc; font-weight: 600; }

.fb__no {
  width: 18px; height: 18px; flex: none; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center;
  background: #f0f3f7; color: #98a6b7; font-size: 10.5px; font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.fb__step.past .fb__no { background: #e2eefa; color: #1668dc; }
.fb__step.on .fb__no { background: #1668dc; color: #fff; }

.fb__num {
  min-width: 17px; height: 16px; padding: 0 5px; flex: none;
  display: inline-flex; align-items: center; justify-content: center;
  background: #ffecee; color: #ff4d5e; border-radius: 8px;
  font-size: 10.5px; font-variant-numeric: tabular-nums; line-height: 1;
}

.fb__right { display: flex; align-items: center; gap: 8px; margin-left: auto; }
.fb__guide {
  height: 28px; padding: 0 11px; flex: none;
  border: 1px solid #e8edf2; background: #fff; border-radius: 6px;
  font-size: 12px; color: #6b7c93; cursor: pointer;
  display: inline-flex; align-items: center; gap: 5px;
}
.fb__guide:hover { border-color: #1668dc; color: #1668dc; }
.fb__guide i {
  font-style: normal; width: 15px; height: 15px; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center;
  background: #eef2f5; color: #6b7c93; font-size: 10px; font-weight: 700;
}
.fb__guide:hover i { background: #e8f1fd; color: #1668dc; }
.fb__next { white-space: nowrap; }

/* 步骤名一律不隐藏：宁可让流程条横向滚动，也不能退化成一串看不懂的数字。
   （演示与评审场景下，看不到步骤名的流程条等于没有引导。） */
.fb__step { font-variant-numeric: tabular-nums; }
</style>
