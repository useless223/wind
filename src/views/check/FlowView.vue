<template>
  <div class="page">
    <FlowBar hide-next />

    <!-- 全景：闭环走到哪了 -->
    <div class="fv__hero">
      <div class="fv__hero-l">
        <h2 class="fv__h2">巡检闭环总览</h2>
        <p class="fv__desc">
          一轮无人机巡检要顺序走完八步。下面每个步骤上的数字，就是<strong>这一步现在堆着多少活</strong>；
          数字不为 0 且位置靠前的，就是当前该先动的地方。不知道该干什么时，只看「建议现在做」那一栏。
        </p>
      </div>
      <div class="fv__hero-r">
        <div class="fv__kpi">
          <b class="mono">{{ pg.archiveRate }}<em>%</em></b>
          <span>任务归档率</span>
        </div>
        <div class="fv__kpi">
          <b class="mono">{{ pg.openTasks }}</b>
          <span>在办任务</span>
        </div>
        <div class="fv__kpi">
          <b class="mono">{{ pg.openOrders }}</b>
          <span>未闭环工单</span>
        </div>
      </div>
    </div>

    <!-- 最该做的一件事 -->
    <AppCard v-if="next" class="fv__bba">
      <div class="bba">
        <div class="bba__ico">{{ next.icon }}</div>
        <div class="bba__body">
          <div class="bba__eyebrow">建议现在做 · 第 {{ next.no }} 步</div>
          <h3 class="bba__title">
            {{ next.name }}
            <em>{{ next.pending }} {{ next.pendingUnit }}</em>
          </h3>
          <p class="bba__hint">{{ next.hint }}</p>
          <p class="bba__goal">{{ next.goal }}</p>
        </div>
        <div class="bba__act">
          <button class="btn btn--primary" @click="goStep(next)">立即前往 →</button>
          <button class="link" @click="guide = true">不会操作？看指南</button>
        </div>
      </div>
    </AppCard>
    <AppCard v-else class="fv__bba">
      <div class="bba">
        <div class="bba__ico bba__ico--ok">✓</div>
        <div class="bba__body">
          <div class="bba__eyebrow">全流程已清空</div>
          <h3 class="bba__title">八步闭环当前没有任何积压</h3>
          <p class="bba__hint">要跑新一轮，从第 1 步「制定计划」新建一份巡检计划即可。</p>
        </div>
        <div class="bba__act">
          <button class="btn btn--primary" @click="router.push('/check/plans')">新建巡检计划 →</button>
        </div>
      </div>
    </AppCard>

    <!-- 八步看板 -->
    <AppCard title="八步闭环" extra="点任意一步，直接进入该环节最该处理的那一条">
      <div class="fv__grid">
        <div
          v-for="s in board" :key="s.key"
          class="fvs" :class="{ 'fvs--busy': s.pending > 0, 'fvs--clear': !s.pending }"
        >
          <div class="fvs__head">
            <span class="fvs__no">{{ s.no }}</span>
            <b class="fvs__name">{{ s.name }}</b>
            <span v-if="!s.pending" class="fvs__tick">已清空</span>
          </div>

          <div class="fvs__big">
            <b class="mono">{{ s.pending }}</b>
            <span>{{ s.pendingUnit }}</span>
          </div>

          <p class="fvs__hint">{{ s.hint }}</p>

          <div class="fvs__acts">
            <button class="btn btn--sm btn--primary" @click="goStep(s)">{{ s.primary.label }}</button>
            <span v-for="m in s.more" :key="m.label" class="link fvs__more" @click="router.push(m.to)">{{ m.label }}</span>
          </div>

          <div class="fvs__foot">
            <span>{{ s.sub || s.doneUnit }}</span>
            <span class="fvs__entry" @click="router.push(s.entry)">进入「{{ s.entry.label }}」›</span>
          </div>
        </div>
      </div>
    </AppCard>

    <!-- 全量口径 -->
    <AppCard title="全量口径" extra="与各页列表、看板同源，全部实时重算">
      <div class="fv__kpis">
        <div class="stat-tile">
          <div class="stat-tile__label">巡检计划</div>
          <div class="stat-tile__value">{{ ins.plans }}</div>
          <div class="stat-tile__sub">份，含各周期批次</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">巡检任务</div>
          <div class="stat-tile__value">{{ ins.tasks }}</div>
          <div class="stat-tile__sub">在办 {{ pg.openTasks }} · 已归档 {{ pg.archived }}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">已上报缺陷</div>
          <div class="stat-tile__value">{{ ds.confirmed }}</div>
          <div class="stat-tile__sub">待判定 {{ ds.pendingJudge }} 处</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">维修工单</div>
          <div class="stat-tile__value">{{ os.total }}</div>
          <div class="stat-tile__sub">闭环率 {{ os.closeRate }}%</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">逾期工单</div>
          <div class="stat-tile__value" :class="os.overdue ? 'stat-tile__value--red' : ''">{{ os.overdue }}</div>
          <div class="stat-tile__sub">需优先催办</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">待派工缺陷</div>
          <div class="stat-tile__value" :class="ds.pendingOrder ? 'stat-tile__value--orange' : ''">{{ ds.pendingOrder }}</div>
          <div class="stat-tile__sub">已判定为需处理</div>
        </div>
      </div>
    </AppCard>

    <FlowGuide v-model="guide" />
  </div>
</template>

<script setup>
/**
 * 巡检闭环总览 —— 巡检管理模块的首页。
 *
 * 设计出发点：原来一条闭环被拆在三个菜单组、十几个页面里，
 * 用户必须自己记住"哪一步在哪个页面"，没有任何地方回答"我现在该做什么"。
 * 这一页把八步的顺序、积压、出口放在同一个视野里，并把"最该做的一件事"提到最上面，
 * 目标是不看文档也能把一轮巡检走完。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import AppCard from '../../components/AppCard.vue';
import FlowBar from '../../components/FlowBar.vue';
import FlowGuide from '../../components/FlowGuide.vue';
import { flowBoard, nextBestAction, flowProgress } from '../../mock/flow.js';
import { inspectionSummary } from '../../mock/inspection.js';
import { defectStats } from '../../mock/defect.js';
import { orderStats } from '../../mock/order.js';

const router = useRouter();
const guide = ref(false);

/* 数据层是可变普通对象，没有响应式信号；低频轮询兜底，保证页内操作后数字自更新 */
const tick = ref(0);
let timer = null;
onMounted(() => { timer = setInterval(() => { if (!document.hidden) tick.value++; }, 700); });
onBeforeUnmount(() => clearInterval(timer));

const board = computed(() => { tick.value; return flowBoard(); });
const next = computed(() => { tick.value; return nextBestAction(); });
const pg = computed(() => { tick.value; return flowProgress(); });
const ins = computed(() => { tick.value; return inspectionSummary; });
const ds = computed(() => { tick.value; return defectStats; });
const os = computed(() => { tick.value; return orderStats; });

function goStep(s) {
  router.push(s.primary?.to || s.entry);
}
</script>

<style scoped>
/* ---------- 全景 ---------- */
.fv__hero {
  display: flex; align-items: center; gap: 20px; flex-wrap: wrap;
  background: linear-gradient(120deg, #f4f9ff 0%, #ffffff 62%);
  border: 1px solid #e6effa; border-radius: 10px;
  padding: 16px 18px;
}
.fv__hero-l { flex: 1; min-width: 300px; }
.fv__h2 { margin: 0 0 6px; font-size: 18px; color: #1f2d3d; letter-spacing: 0.5px; }
.fv__desc { margin: 0; font-size: 12.5px; color: #6b7c93; line-height: 1.85; max-width: 760px; }
.fv__desc strong { color: #1668dc; }

.fv__hero-r { display: flex; gap: 10px; }
.fv__kpi {
  min-width: 92px; text-align: center;
  background: #fff; border: 1px solid #e8edf2; border-radius: 8px;
  padding: 8px 12px;
}
.fv__kpi b { display: block; font-size: 21px; color: #1668dc; line-height: 1.2; }
.fv__kpi b em { font-style: normal; font-size: 12px; margin-left: 1px; }
.fv__kpi span { font-size: 11.5px; color: #98a6b7; }

/* ---------- 最该做的一件事 ---------- */
.bba { display: flex; align-items: center; gap: 16px; padding: 4px 2px; }
.bba__ico {
  width: 50px; height: 50px; flex: none; border-radius: 12px;
  display: flex; align-items: center; justify-content: center;
  font-size: 24px; background: #eaf2fd;
}
.bba__ico--ok { background: #e9f8ef; }
.bba__body { flex: 1; min-width: 0; }
.bba__eyebrow {
  font-size: 11.5px; color: #1668dc; letter-spacing: 0.5px;
  display: inline-flex; align-items: center; gap: 6px;
}
.bba__eyebrow::before { content: ''; width: 14px; height: 2px; background: #1668dc; border-radius: 1px; }
.bba__title { margin: 4px 0 5px; font-size: 17px; color: #1f2d3d; display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.bba__title em {
  font-style: normal; font-size: 12.5px; font-weight: 400;
  background: #fff1f2; color: #ff4d5e; border-radius: 10px; padding: 2px 10px;
}
.bba__hint { margin: 0; font-size: 12.5px; color: #45566b; line-height: 1.75; }
.bba__goal { margin: 3px 0 0; font-size: 12px; color: #98a6b7; }
.bba__act { flex: none; display: flex; flex-direction: column; align-items: center; gap: 7px; }
/* 这里是 <button class="link">：必须清掉原生按钮的边框与底色，否则会渲染成一个"带框的链接" */
.bba__act .link {
  font-size: 12px; border: none; background: none; padding: 0;
  color: #1668dc; cursor: pointer;
}
.bba__act .link:hover { text-decoration: underline; }

/* ---------- 八步看板 ---------- */
.fv__grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
@media (max-width: 1600px) { .fv__grid { grid-template-columns: repeat(3, 1fr); } }
@media (max-width: 1180px) { .fv__grid { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: 860px) { .fv__grid { grid-template-columns: 1fr; } }

.fvs {
  border: 1px solid #eef2f5; border-radius: 9px;
  padding: 11px 13px 9px; background: #fcfdfe;
  display: flex; flex-direction: column; gap: 7px;
  transition: border-color 0.15s;
}
.fvs--busy { border-color: #dfeaf7; background: #fff; }
.fvs--busy:hover { border-color: #b9d4f2; }
.fvs--clear { opacity: 0.72; }

.fvs__head { display: flex; align-items: center; gap: 7px; }
.fvs__no {
  width: 20px; height: 20px; flex: none; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center;
  background: #eef2f5; color: #6b7c93; font-size: 11px; font-weight: 700;
}
.fvs--busy .fvs__no { background: #1668dc; color: #fff; }
.fvs__name { font-size: 13.5px; color: #1f2d3d; }
.fvs__tick {
  margin-left: auto; font-size: 11px; color: #16a34a;
  background: #e9f8ef; border-radius: 9px; padding: 1px 8px;
}

.fvs__big { display: flex; align-items: baseline; gap: 6px; }
.fvs__big b { font-size: 25px; line-height: 1.1; color: #98a6b7; }
.fvs--busy .fvs__big b { color: #ff4d5e; }
.fvs__big span { font-size: 12px; color: #6b7c93; }

.fvs__hint { margin: 0; font-size: 12px; color: #6b7c93; line-height: 1.7; min-height: 40px; }

.fvs__acts { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.fvs__acts .btn { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fvs__more { font-size: 11.5px; }

.fvs__foot {
  margin-top: auto; padding-top: 7px; border-top: 1px dashed #eef2f5;
  display: flex; align-items: center; gap: 8px;
  font-size: 11.5px; color: #98a6b7;
}
.fvs__entry { margin-left: auto; color: #1668dc; cursor: pointer; white-space: nowrap; }
.fvs__entry:hover { text-decoration: underline; }

/* ---------- 全量口径 ---------- */
.fv__kpis { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; }
@media (max-width: 1400px) { .fv__kpis { grid-template-columns: repeat(3, 1fr); } }
@media (max-width: 760px) { .fv__kpis { grid-template-columns: repeat(2, 1fr); } }
</style>
