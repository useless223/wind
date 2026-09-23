<template>
  <AppDrawer v-model="show" title="巡检闭环 · 使用指南" subtitle="八步闭环怎么走、每一步点哪里、卡住了怎么办" :width="640">
    <div class="gd">
      <p class="gd__lead">
        无人机巡检是一条<strong>有前后依赖的八步流水线</strong>：上一步不做完，下一步根本没有数据可操作。
        所以不知道从哪下手时，永远只需要回答一个问题 —— <em>哪一步的积压数最大且最靠前</em>，就做那一步。
        页面顶部的流程条会直接把这件事指给你。
      </p>

      <ol class="gd__steps">
        <li
          v-for="s in FLOW_STEPS" :key="s.key"
          class="gd__step" :class="{ on: s.key === current }"
        >
          <div class="gd__head">
            <span class="gd__no">{{ s.no }}</span>
            <b class="gd__name">{{ s.icon }} {{ s.name }}</b>
            <span v-if="s.key === current" class="gd__here">你在这里</span>
            <span class="gd__entry">{{ s.entry.label }}</span>
          </div>
          <p class="gd__goal">{{ s.goal }}</p>
          <p class="gd__how"><i>操作</i>{{ s.how }}</p>
        </li>
      </ol>

      <h4 class="gd__h4">卡住了？对照这张表</h4>
      <table class="gd__tbl">
        <thead><tr><th style="width:190px">症状</th><th>原因与出路</th></tr></thead>
        <tbody>
          <tr v-for="p in PITFALLS" :key="p.q">
            <td><b>{{ p.q }}</b></td>
            <td>{{ p.a }}</td>
          </tr>
        </tbody>
      </table>

      <h4 class="gd__h4">两条容易踩的规则</h4>
      <ul class="gd__rules">
        <li>
          <b>报告不能跳着出。</b>只有任务里<strong>全部缺陷都给出人工判定结论</strong>、且任务已执行过，
          报告页才会放行；否则页面只显示阻断说明和一个跳转入口 —— 这是刻意设计的审核门槛，不是坏了。
        </li>
        <li>
          <b>状态名「待下发」= 数据层的「计划中」。</b>界面为了区分「计划下发」与「任务下发」两步，把它显示成"待下发"，
          含义是"这条任务已随计划生成，还没通知到班组"。
        </li>
      </ul>
    </div>

    <template #footer>
      <span class="muted" style="font-size:12px">按流程条上的数字从小到大走，就能完整跑通一轮巡检。</span>
    </template>
  </AppDrawer>
</template>

<script setup>
import { computed } from 'vue';
import AppDrawer from './AppDrawer.vue';
import { FLOW_STEPS } from '../mock/flow.js';

const props = defineProps({
  modelValue: Boolean,
  current: { type: String, default: '' },
});
const emit = defineEmits(['update:modelValue']);

const show = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
});

/** 真实踩过的坑，不是泛泛而谈 */
const PITFALLS = [
  {
    q: '点「发起执行」没反应 / 提示风速超限',
    a: '现场风速超过作业限值 8 m/s（T/CES 315-2024 规定）时不允许起飞。到执行工作台点「等待作业窗口」，系统会推进到下一个适飞窗口，再点发起执行即可。',
  },
  {
    q: '报告页进去是空的 / 提示不能生成',
    a: '说明这条任务的人工判定还没做完。点页面上的「前往人工判定」跳过去，把剩余缺陷逐条给出结论。全部判定完成后任务会自动推进到「已判定」，报告随即放行。',
  },
  {
    q: '缺陷列表里有一条点不动',
    a: '先在带任务上下文的页面操作：从「巡检任务」打开任务详情，用「本任务缺陷明细」里的行点击跳转，会带着任务条件直达该条缺陷。',
  },
  {
    q: '刷新页面后数据回到初始状态',
    a: '演示数据是纯前端内存态，浏览器整页刷新（F5 / 地址栏回车）会重建。请用页面内的导航跳转，状态会完整保留。',
  },
  {
    q: '在某个页面做完了操作，流程条上的数字没变',
    a: '流程条会低频自动刷新（约 0.7 秒）。若仍未更新，切一次页面再回来即可强制重算。',
  },
];
</script>

<style scoped>
.gd { font-size: 13px; color: #45566b; line-height: 1.75; }
.gd__lead { margin: 0 0 14px; padding: 12px 14px; background: #f4f8fd; border-radius: 8px; border-left: 3px solid #1668dc; }
.gd__lead strong { color: #1f2d3d; }
.gd__lead em { font-style: normal; color: #1668dc; font-weight: 600; }

.gd__steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.gd__step { border: 1px solid #eef2f5; border-radius: 8px; padding: 10px 12px; background: #fcfdfe; }
.gd__step.on { border-color: #c4dcf8; background: #f7fbff; }
.gd__head { display: flex; align-items: center; gap: 8px; }
.gd__no {
  width: 20px; height: 20px; flex: none; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center;
  background: #eef2f5; color: #6b7c93; font-size: 11.5px; font-weight: 700;
}
.gd__step.on .gd__no { background: #1668dc; color: #fff; }
.gd__name { font-size: 13.5px; color: #1f2d3d; }
.gd__here {
  font-size: 10.5px; color: #1668dc; background: #e8f1fd;
  border-radius: 9px; padding: 1px 8px;
}
.gd__entry { margin-left: auto; font-size: 11.5px; color: #98a6b7; }
.gd__goal { margin: 6px 0 0; font-size: 12.5px; color: #6b7c93; }
.gd__how { margin: 5px 0 0; font-size: 12.5px; color: #45566b; }
.gd__how i {
  font-style: normal; font-size: 10.5px; color: #1668dc;
  background: #eaf2fd; border-radius: 3px; padding: 1px 5px; margin-right: 6px;
}

.gd__h4 { margin: 20px 0 8px; font-size: 13.5px; color: #1f2d3d; }
.gd__tbl { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.gd__tbl th {
  text-align: left; font-weight: 500; color: #6b7c93; font-size: 12px;
  padding: 6px 8px; border-bottom: 1px solid #eef2f5;
}
.gd__tbl td { padding: 8px; border-bottom: 1px solid #f4f7f9; vertical-align: top; line-height: 1.7; }
.gd__tbl td b { color: #1f2d3d; font-weight: 600; }

.gd__rules { margin: 0; padding-left: 18px; font-size: 12.5px; color: #45566b; }
.gd__rules li { margin-bottom: 6px; }
.gd__rules b { color: #1f2d3d; }
</style>
