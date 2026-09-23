<template>
  <div class="rpt">
    <FlowBar current="report" />

    <!-- 顶部操作条 -->
    <div class="rpt__bar">
      <label class="rpt__pick">
        <span>报告任务</span>
        <select v-model="taskId">
          <option v-for="t in optionList" :key="t.id" :value="t.id">
            {{ t.name }} · {{ t.start }} ~ {{ t.end }}（{{ t.status }}）
          </option>
        </select>
      </label>
      <span v-if="report" class="rpt__badge">{{ report.no }}</span>
      <span v-if="report" class="rpt__badge rpt__badge--ver">{{ report.version }}</span>
      <span class="muted">可出具报告 {{ options.length }} 份 / 共 {{ taskCount }} 个巡检任务</span>
      <span class="rpt__spacer"></span>
      <button class="btn" :disabled="!report || busy" @click="printReport">打印 / 存为 PDF</button>
      <button class="btn btn--primary" :disabled="!report || busy" @click="download">
        {{ busy ? progress : '下载 Word 版本' }}
      </button>
    </div>

    <!-- 报告门槛状态条：把「能不能出报告、卡在哪、下一步去哪」讲清楚 -->
    <div class="gate" :class="gate.ok ? 'gate--ok' : 'gate--block'">
      <div class="gate__l">
        <span class="gate__badge">{{ gate.ok ? '已通过人工审核' : '不可出具' }}</span>
        <div class="gate__text">
          <b>{{ gate.title }}</b>
          <span>{{ gate.desc }}</span>
        </div>
      </div>
      <div class="gate__r">
        <span v-if="progressOf" class="gate__prog mono">
          判定进度 {{ progressOf.judged }} / {{ progressOf.total }} 处
        </span>
        <button v-if="gate.action" class="btn btn--sm" @click="goAction">{{ gate.action.label }}</button>
        <!-- 已判定 → 出具报告；已完成 → 归档：报告生命周期在报告页收口，不用再去任务页找按钮 -->
        <button
          v-if="gate.ok && nextAct && (nextAct.kind === 'report' || nextAct.kind === 'archive')"
          class="btn btn--primary btn--sm" @click="advance"
        >{{ nextAct.label }}</button>
      </div>
    </div>

    <!-- 门槛未通过：给出阻断说明与入口，不渲染任何报告正文 -->
    <AppCard v-if="!report">
      <div class="blocked">
        <div class="blocked__ico">⛔</div>
        <h3 class="blocked__title">{{ gate.title }}</h3>
        <p class="blocked__desc">{{ gate.desc }}</p>
        <div class="blocked__kpi" v-if="task">
          <div><span>任务状态</span><b>{{ statusLabel(task.status) }}</b></div>
          <div><span>执行期</span><b class="mono">{{ task.start }} ~ {{ task.end }}</b></div>
          <div><span>已执飞</span><b class="mono">{{ taskStatsOf(task).executed }} / {{ taskStatsOf(task).planned }} 台</b></div>
          <div><span>确认缺陷</span><b class="mono">{{ taskStatsOf(task).defects }} 处</b></div>
          <div><span>已判定</span><b class="mono">{{ taskStatsOf(task).defectsJudged }} 处</b></div>
          <div><span>维修工单</span><b class="mono">{{ taskStatsOf(task).orders }} 张</b></div>
        </div>
        <div class="blocked__act">
          <button v-if="gate.action" class="btn btn--primary" @click="goAction">{{ gate.action.label }}</button>
          <button class="btn" @click="pickEligible">切换到可出具报告的任务（{{ options.length }} 份）</button>
        </div>
        <p class="blocked__note">
          口径说明：巡检报告由「已判定」及之后状态的任务出具 —— 即本批缺陷全部完成人工判定后，
          系统才会开放报告生成；网页版与 Word 版共用同一份报告数据。
        </p>
      </div>
    </AppCard>

    <div v-else class="rpt__body">
      <!-- 目录导航 -->
      <aside class="rpt__nav">
        <div class="rpt__nav-h">报告目录</div>
        <a
          v-for="c in report.chapters" :key="c.no"
          class="rpt__nav-item" :class="{ on: active === c.no }"
          @click="jump(c.no)"
        >
          <b>{{ c.no }}</b><span>{{ c.title }}</span>
        </a>
        <div class="rpt__nav-sec">签署与结论</div>
        <a class="rpt__nav-item" @click="jump('sign')"><b>签</b><span>签署与声明</span></a>
        <a class="rpt__nav-item" @click="jump('conclusion')"><b>结</b><span>检测结论</span></a>
      </aside>

      <!-- 报告正文 -->
      <article ref="paper" class="rpt__paper">
        <!-- 封面 -->
        <section class="rpt__cover">
          <div class="rpt__emblem" v-html="emblem" />
          <div class="rpt__platform">风电智慧养护云平台</div>
          <h1 class="rpt__title">{{ report.title }}</h1>
          <p class="rpt__subtitle">{{ report.subtitle }}</p>
          <table class="rpt__coverinfo">
            <tbody>
              <tr><th>报告编号</th><td class="mono">{{ report.no }}</td></tr>
              <tr><th>报告版本</th><td>{{ report.version }}</td></tr>
              <tr><th>检测周期</th><td class="mono">{{ report.period }}</td></tr>
              <tr><th>委托单位</th><td>{{ report.org.client }}</td></tr>
              <tr><th>检测单位</th><td>{{ report.org.tester }}</td></tr>
              <tr><th>报告日期</th><td>{{ cnDate(report.reportDate) }}</td></tr>
            </tbody>
          </table>
          <div class="rpt__coverfoot">{{ report.org.client }}　编制</div>
        </section>

        <!-- 签署与声明 -->
        <section id="rpt-sign" class="rpt__chapter">
          <h2 class="rpt__h1">报告签署与声明</h2>
          <table class="rpt__table">
            <thead><tr><th style="width:9%">岗位</th><th style="width:12%">姓名</th><th style="width:44%">职务 / 资格</th><th style="width:17%">签字</th><th style="width:18%">日期</th></tr></thead>
            <tbody>
              <tr v-for="(s, k) in report.signers" :key="k">
                <td>{{ k }}</td><td>{{ s.name }}</td>
                <td>{{ s.role }}<div class="muted">{{ s.cert }}</div></td>
                <td class="rpt__sign">&nbsp;</td><td class="mono">{{ fmtD(report.reportDate) }}</td>
              </tr>
            </tbody>
          </table>
          <p v-for="(d, i) in declaration" :key="i">{{ d }}</p>
        </section>

        <!-- 章节 -->
        <section v-for="c in report.chapters" :id="`rpt-ch-${c.no}`" :key="c.no" class="rpt__chapter">
          <h2 class="rpt__h1">第 {{ c.no }} 章　{{ c.title }}</h2>
          <p v-if="c.intro">{{ c.intro }}</p>

          <template v-for="s in c.sections" :key="s.no">
            <h3 class="rpt__h2">{{ s.no }}　{{ s.title }}</h3>
            <p v-for="(t, i) in (s.paras || []).filter(Boolean)" :key="i">{{ t }}</p>

            <ul v-if="s.bullets && s.bullets.length" class="rpt__ul">
              <li v-for="(b, i) in s.bullets" :key="i">{{ b }}</li>
            </ul>

            <template v-if="s.table">
              <table class="rpt__table">
                <thead><tr><th v-for="(h, i) in s.table.head" :key="i">{{ h }}</th></tr></thead>
                <tbody>
                  <tr v-for="(r, ri) in s.table.rows" :key="ri">
                    <td v-for="(cellText, ci) in r" :key="ci">{{ cellText }}</td>
                  </tr>
                </tbody>
              </table>
              <div class="rpt__caption">表 {{ c.no }}-{{ tableIdx(c, s) }}　{{ s.title }}（共 {{ s.table.rows.length }} 项）</div>
            </template>
            <p v-if="s.note" class="rpt__note">{{ s.note }}</p>

            <template v-if="s.chart && chartOption(s.chart)">
              <div class="rpt__chart">
                <EChart :option="chartOption(s.chart)" />
              </div>
              <div class="rpt__caption">图 {{ c.no }}-{{ s.no.split('.')[1] }}　{{ s.title }}</div>
            </template>

            <template v-if="s.images && s.images.length">
              <div class="rpt__figs">
                <figure v-for="(im, i) in s.images" :key="i" class="rpt__fig">
                  <div class="rpt__figimg" v-html="figSvg(im)" />
                  <figcaption>{{ im.label }}　{{ im.caption }}</figcaption>
                </figure>
              </div>
            </template>
          </template>
        </section>

        <!-- 结论摘要卡（阅读辅助，非报告正文） -->
        <section id="rpt-conclusion" class="rpt__chapter rpt__summary">
          <h2 class="rpt__h1">检测结论摘要</h2>
          <div class="rpt__kpis">
            <div class="rpt__kpi"><span>确认缺陷</span><b>{{ report.stats.defects }}</b><em>处</em></div>
            <div class="rpt__kpi rpt__kpi--red"><span>危急</span><b>{{ report.stats.byLevelCount.危急 }}</b><em>处</em></div>
            <div class="rpt__kpi rpt__kpi--orange"><span>严重</span><b>{{ report.stats.byLevelCount.严重 }}</b><em>处</em></div>
            <div class="rpt__kpi rpt__kpi--blue"><span>需处理</span><b>{{ report.stats.needHandle }}</b><em>处</em></div>
            <div class="rpt__kpi"><span>维修工单</span><b>{{ report.stats.orders }}</b><em>张</em></div>
            <div class="rpt__kpi rpt__kpi--green"><span>已闭环</span><b>{{ report.stats.ordersClosed }}</b><em>张</em></div>
          </div>
          <ol class="rpt__conc">
            <li v-for="(t, i) in report.conclusion" :key="i">{{ t }}</li>
          </ol>
        </section>

        <footer class="rpt__end">— 报告正文结束 —</footer>
      </article>
    </div>

    <div v-if="toast" class="toast">{{ toast }}</div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import EChart from '../../components/EChart.vue';
import AppCard from '../../components/AppCard.vue';
import FlowBar from '../../components/FlowBar.vue';
import { buildInspectionReport, sortedReportTasks } from '../../mock/report.js';
import {
  INSPECTION_TASKS, taskById, taskStats, defaultReportTask, reportGate, markReported, archiveTask, taskNextAction,
} from '../../mock/inspection.js';
import { judgeProgressOfTask } from '../../mock/defect.js';
import { taskStatusLabel } from '../../mock/flow.js';
import { chartOptionOf } from '../../utils/reportCharts.js';
import { defectImageSvg, coverEmblemSvg } from '../../utils/defectArt.js';
import { exportReportDocx } from '../../utils/docxReport.js';

const route = useRoute();
const router = useRouter();

/* 写操作（出具报告/归档）后必须重算门槛与选单，所以用 tick 驱动派生值 */
const tick = ref(0);
const busy = ref(false);
const progress = ref('导出中…');
const active = ref('');
/** 页面真正的滚动容器（见文末 onScroll 段的说明），切任务回顶部时要用到 */
let scroller = null;
const toast = ref('');
let toastTimer = 0;

/** 可出具报告的任务（已判定 / 已完成 / 已归档）——必须是 computed，否则新推进的任务进不了选单 */
const options = computed(() => { tick.value; return sortedReportTasks(); });
/** 当前选中的任务：优先取 URL 参数，其次默认任务 */
const taskId = ref(route.query.task || defaultReportTask?.id || options.value[0]?.id || '');
const task = computed(() => { tick.value; return taskById[taskId.value] || null; });
/** 报告门槛：人工审核没完成就不允许出报告 */
const gate = computed(() => { tick.value; return reportGate(task.value); });
const nextAct = computed(() => { tick.value; return task.value ? taskNextAction(task.value) : null; });
const progressOf = computed(() => { tick.value; return taskId.value ? judgeProgressOfTask(taskId.value) : null; });

const report = computed(() => {
  tick.value;
  /* 仅当门槛通过时才真正聚合报告正文；未通过时页面走阻断分支，
     绝不「用 0 缺陷的任务拼出一份看起来正常的报告」。 */
  if (!gate.value.ok) return null;
  return buildInspectionReport(task.value);
});
const emblem = computed(() => coverEmblemSvg(96));

/** taskStats 接收的是任务对象（不是 id），模板里用 taskStatsOf 避免与「统计口径」混淆 */
const taskStatsOf = taskStats;
/** 状态显示名：数据层「计划中」在界面统一显示为「待下发」 */
const statusLabel = taskStatusLabel;
/** 巡检任务总数：用于「可出具 N 份 / 共 M 个巡检任务」的口径展示 */
const taskCount = INSPECTION_TASKS.length;

/** 选项列表：可出具任务 + （若当前任务不可出具）把它也列出来，避免下拉框显示空白 */
const optionList = computed(() => {
  const list = options.value.slice();
  const t = task.value;
  if (t && !list.some((x) => x.id === t.id)) list.unshift(t);
  return list;
});

const declaration = [
  '1. 本报告依据 NB/T 10593-2021、NB/T 10561-2021、T/CES 315-2024 及相关国家标准、行业标准编写，检测与评定过程符合上述标准要求。',
  '2. 报告中所列缺陷位置、等级与处理建议，均基于本次采集的影像数据与人工复核结论；检测结果仅对本次检测范围与检测时段负责。',
  '3. 报告中使用「缺陷」「损伤」等表述均指检测影像中可识别的外表面异常，内部结构损伤需结合超声波相控阵检测或内窥镜检查进一步确认。',
  '4. 未经检测单位书面同意，不得部分复制本报告；报告复印件未加盖检测专用章无效。',
  '5. 本报告共含正文 10 章及附件 A（巡检记录表）、附件 B（缺陷处置工作票）、附件 C（缺陷清单）。',
];

function chartOption(kind) { return report.value ? chartOptionOf(kind, report.value) : null; }
function figSvg(im) {
  return defectImageSvg({
    part: im.part, box: im.box, level: im.level, label: im.label, caption: im.caption,
  });
}
function tableIdx(ch, sec) {
  const i = (ch.sections || []).filter((s) => s.table).indexOf(sec);
  return i + 1;
}
function p2(n) { return String(n).padStart(2, '0'); }
function fmtD(d) {
  const x = new Date(d);
  return `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}`;
}
function cnDate(d) {
  const x = new Date(d);
  return `${x.getFullYear()} 年 ${x.getMonth() + 1} 月 ${x.getDate()} 日`;
}
function jump(no) {
  const id = no === 'sign' ? 'rpt-sign' : no === 'conclusion' ? 'rpt-conclusion' : `rpt-ch-${no}`;
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  active.value = no;
}
function printReport() { window.print(); }
async function download() {
  if (!report.value) return;
  busy.value = true;
  progress.value = '准备中…';
  try {
    await exportReportDocx(report.value, { onProgress: (m) => { progress.value = m; } });
  } catch (e) {
    console.error(e);
    progress.value = '导出失败，请重试';
    setTimeout(() => { progress.value = '下载 Word 版本'; }, 2400);
  } finally {
    busy.value = false;
    if (progress.value === '已下载') setTimeout(() => { progress.value = '下载 Word 版本'; }, 1800);
  }
}
function say(m) {
  toast.value = m;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.value = ''; }, 3000);
}
/** 门槛未通过时的跳转（前往执行工作台 / 人工判定） */
function goAction() {
  const a = gate.value.action;
  if (a) router.push(a.to);
}
/** 一键切到某份「可出具报告」的任务——避免用户卡在不可出具的任务上找不到出口 */
function pickEligible() {
  const t = options.value[0];
  if (!t) {
    say('当前没有可出具报告的任务：请先在执行工作台完成执飞与缺陷上报，并在缺陷库完成人工判定');
    return;
  }
  if (t.id === taskId.value) return;
  taskId.value = t.id;
  say(`已切换到「${t.name}」（${t.status}）`);
}
/** 已判定 → 出具报告（完成编制）；已完成 → 报告归档 */
function advance() {
  const t = task.value;
  const a = nextAct.value;
  if (!t || !a) return;
  if (a.kind === 'report') {
    const no = report.value?.no || t.reportNo || `XJBG-${t.farmId}-${t.start.slice(0, 4)}${t.start.slice(5, 7)}-${t.code.slice(-2)}`;
    markReported(t, no);
    tick.value++;
    say(`报告 ${no} 已标记为已出具，任务进入「已完成」`);
  } else if (a.kind === 'archive') {
    archiveTask(t);
    tick.value++;
    say(`报告已归档，任务 ${t.code} 全流程闭环`);
  }
}
/** 从任务列表切换任务时同步 URL，保持可分享 / 可刷新 */
watch(taskId, (v) => {
  tick.value++;
  router.replace({ query: { ...route.query, task: v, event: undefined } });
  /* 切任务回到正文顶部：滚动容器是 main.content 而非 window，两者都试一次 */
  const target = (scroller && scroller !== window) ? scroller : window;
  target.scrollTo({ top: 0, behavior: 'smooth' });
  if (target !== window) window.scrollTo({ top: 0, behavior: 'smooth' });
});
watch(() => route.query.task, (v) => { if (v && v !== taskId.value) taskId.value = v; });

/* 目录高亮：定位当前章节。
   ⚠️ 本应用的页面滚动发生在布局容器 main.content 上（它自身 overflow:auto），
   不是 window —— 早期版本把监听挂在 window 上，事件永远不触发，
   表现为「目录高亮一直不亮」。因此这里先向上找到真正可滚动的祖先容器。 */
const paper = ref(null);

function resolveScroller() {
  let el = paper.value ? paper.value.parentElement : null;
  while (el && el !== document.body) {
    const s = getComputedStyle(el);
    if (/auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 20) return el;
    el = el.parentElement;
  }
  return window;
}

function onScroll() {
  if (!report.value) return;
  const ids = ['sign', ...report.value.chapters.map((c) => c.no), 'conclusion'];
  let cur = '';
  for (const k of ids) {
    const id = k === 'sign' ? 'rpt-sign' : k === 'conclusion' ? 'rpt-conclusion' : `rpt-ch-${k}`;
    const el = document.getElementById(id);
    if (el && el.getBoundingClientRect().top < 160) cur = k;
  }
  active.value = cur;
}

function bindScroll() {
  unbindScroll();
  scroller = resolveScroller();
  scroller.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}
function unbindScroll() {
  if (scroller) scroller.removeEventListener('scroll', onScroll);
  scroller = null;
}

onMounted(() => {
  bindScroll();
  /* 报告是异步渲染出来的（先过门槛再聚合正文），节点出现后要重新绑定 */
  nextTick(() => bindScroll());
});
/* 切换任务 / 门槛重算后正文被重建，滚动容器与章节节点都可能变化 */
watch(report, () => nextTick(() => bindScroll()));
onBeforeUnmount(() => unbindScroll());
</script>

<style scoped>
.rpt { display: flex; flex-direction: column; gap: 12px; }
.rpt__bar {
  display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
  background: #fff; border-radius: 10px; padding: 12px 16px; box-shadow: 0 1px 3px rgba(31, 45, 61, 0.05);
  position: sticky; top: 0; z-index: 20;
}
.rpt__pick { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: #6b7c93; }
.rpt__pick select { height: 32px; border: 1px solid #dce3ec; border-radius: 6px; padding: 0 10px; font-size: 12.5px; color: #1f2d3d; background: #fff; max-width: 420px; }
.rpt__badge { font-size: 11.5px; color: #1668dc; background: #eaf2fd; border: 1px solid #c4dcf8; border-radius: 10px; padding: 2px 10px; font-variant-numeric: tabular-nums; }
.rpt__badge--ver { color: #6b7c93; background: #f4f7fa; border-color: #e2e9f1; }
.rpt__spacer { margin-left: auto; }

/* ---------- 报告门槛状态条：先人工审核，再出报告 ---------- */
.gate {
  display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
  border-radius: 10px; padding: 12px 16px; border: 1px solid;
}
.gate--ok { background: #f2fbf5; border-color: #cdeadb; }
.gate--block { background: #fff9f0; border-color: #fbe3bf; }
.gate__l { display: flex; align-items: center; gap: 12px; min-width: 0; }
.gate__badge {
  flex: none; font-size: 11.5px; border-radius: 10px; padding: 3px 10px; white-space: nowrap;
}
.gate--ok .gate__badge { color: #16a34a; background: #e6f7ec; border: 1px solid #c4e8d3; }
.gate--block .gate__badge { color: #d4820a; background: #fdf2e0; border: 1px solid #f6d9a8; }
.gate__text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.gate__text b { font-size: 13px; color: #1f2d3d; }
.gate--ok .gate__text b { color: #12703a; }
.gate--block .gate__text b { color: #95590a; }
.gate__text span { font-size: 12px; color: #6b7c93; line-height: 1.6; }
.gate__r { display: flex; align-items: center; gap: 10px; margin-left: auto; flex-wrap: wrap; }
.gate__prog { font-size: 12px; color: #45566b; background: #fff; border: 1px solid #e6edf4; border-radius: 6px; padding: 3px 9px; }

/* ---------- 门槛未通过：阻断说明（不渲染任何报告正文） ---------- */
.blocked { text-align: center; padding: 30px 24px 24px; }
.blocked__ico { font-size: 34px; line-height: 1; margin-bottom: 12px; }
.blocked__title { font-size: 17px; color: #1f2d3d; margin: 0 0 10px; font-weight: 600; }
.blocked__desc { font-size: 13px; color: #6b7c93; margin: 0 auto 22px; max-width: 720px; line-height: 1.85; }
.blocked__kpi { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; margin: 0 auto 22px; max-width: 860px; }
.blocked__kpi > div { background: #f8fafc; border: 1px solid #e9eff5; border-radius: 8px; padding: 10px 8px; }
.blocked__kpi span { display: block; font-size: 11.5px; color: #6b7c93; margin-bottom: 4px; }
.blocked__kpi b { font-size: 14px; color: #1f2d3d; }
.blocked__act { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; margin-bottom: 20px; }
.blocked__note { font-size: 12px; color: #98a6b7; max-width: 720px; margin: 0 auto; line-height: 1.85; text-align: left; }

.toast {
  position: fixed; left: 50%; bottom: 36px; transform: translateX(-50%);
  background: rgba(31, 45, 61, 0.94); color: #fff; font-size: 13px;
  padding: 10px 18px; border-radius: 8px; z-index: 1000; box-shadow: 0 6px 20px rgba(15, 28, 45, 0.25);
}

.rpt__body { display: flex; gap: 14px; align-items: flex-start; }
.rpt__nav {
  width: 208px; flex: none; background: #fff; border-radius: 10px; padding: 12px 8px;
  box-shadow: 0 1px 3px rgba(31, 45, 61, 0.05); position: sticky; top: 62px;
  max-height: calc(100vh - 100px); overflow-y: auto;
}
.rpt__nav-h { font-size: 12px; color: #98a6b7; padding: 4px 10px 8px; }
.rpt__nav-sec { font-size: 12px; color: #98a6b7; padding: 12px 10px 6px; border-top: 1px solid #f2f5f8; margin-top: 8px; }
.rpt__nav-item { display: flex; gap: 8px; align-items: baseline; padding: 7px 10px; border-radius: 6px; font-size: 12.5px; color: #45566b; cursor: pointer; line-height: 1.5; }
.rpt__nav-item:hover { background: #f4f8fc; }
.rpt__nav-item.on { background: #e8f1fd; color: #1668dc; font-weight: 600; }
.rpt__nav-item b { flex: none; font-size: 11px; color: #98a6b7; font-variant-numeric: tabular-nums; }
.rpt__nav-item.on b { color: #1668dc; }

/* ---------- 纸张 ---------- */
.rpt__paper {
  flex: 1; min-width: 0; background: #fff; border-radius: 10px;
  padding: 46px 56px 64px; box-shadow: 0 1px 4px rgba(31, 45, 61, 0.07);
  font-family: 'Songti SC', 'SimSun', 'Times New Roman', serif;
  font-size: 14px; line-height: 1.95; color: #1f2d3d;
}
.mono { font-family: 'SF Mono', Menlo, Consolas, monospace; font-size: 12.5px; }
.muted { color: #98a6b7; font-size: 12.5px; font-family: -apple-system, sans-serif; }

/* 封面 */
.rpt__cover { text-align: center; padding: 34px 0 60px; border-bottom: 3px double #d6e0ea; margin-bottom: 42px; }
.rpt__emblem { width: 84px; height: 84px; margin: 0 auto 12px; }
.rpt__emblem :deep(svg) { width: 100%; height: 100%; display: block; }
.rpt__platform { font-family: -apple-system, sans-serif; font-size: 13px; color: #6b7c93; letter-spacing: 2px; margin-bottom: 40px; }
.rpt__title { font-size: 30px; font-weight: 700; color: #1f2d3d; margin: 0 0 16px; letter-spacing: 1px; line-height: 1.5; font-family: 'Heiti SC', 'SimHei', sans-serif; }
.rpt__subtitle { font-size: 14.5px; color: #45566b; margin: 0 0 44px; letter-spacing: 0.5px; }
.rpt__coverinfo { margin: 0 auto; border-collapse: collapse; font-size: 13.5px; }
.rpt__coverinfo th { text-align: right; padding: 7px 16px 7px 0; font-weight: 400; color: #6b7c93; white-space: nowrap; font-family: -apple-system, sans-serif; font-size: 12.5px; }
.rpt__coverinfo td { text-align: left; padding: 7px 0; border-bottom: 1px solid #f2f5f8; color: #1f2d3d; min-width: 260px; }
.rpt__coverfoot { margin-top: 52px; font-size: 13px; color: #98a6b7; font-family: -apple-system, sans-serif; }

/* 章节 */
.rpt__chapter { margin-bottom: 40px; }
.rpt__h1 {
  font-size: 20px; font-weight: 700; color: #1f3a5f; margin: 34px 0 18px;
  padding-bottom: 8px; border-bottom: 2px solid #e3ebf3; font-family: 'Heiti SC', 'SimHei', sans-serif;
}
.rpt__h2 { font-size: 16px; font-weight: 700; color: #1f3a5f; margin: 24px 0 10px; font-family: 'Heiti SC', 'SimHei', sans-serif; }
.rpt__paper p { margin: 0 0 10px; text-indent: 2em; text-align: justify; }
.rpt__ul { margin: 4px 0 12px; padding-left: 2.4em; }
.rpt__ul li { margin-bottom: 5px; text-align: justify; }
.rpt__ul li::marker { color: #1668dc; }

/* 表格 */
.rpt__table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin: 6px 0 0; font-family: -apple-system, 'PingFang SC', sans-serif; }
.rpt__table th {
  background: #1f3a5f; color: #fff; font-weight: 500; text-align: left;
  padding: 8px 10px; border: 1px solid #1f3a5f; white-space: nowrap;
}
.rpt__table td { padding: 7px 10px; border: 1px solid #dbe4ee; color: #1f2d3d; vertical-align: top; line-height: 1.7; }
.rpt__table tbody tr:nth-child(even) { background: #f7fafd; }
.rpt__sign { background: #fbfdff; }
.rpt__caption { text-align: center; font-size: 12px; color: #6b7c93; margin: 8px 0 18px; font-family: -apple-system, sans-serif; }
.rpt__note { font-size: 12.5px; color: #98a6b7; text-indent: 0 !important; margin-top: 6px !important; }

/* 图表 */
.rpt__chart { height: 320px; margin: 12px auto 0; max-width: 760px; }

/* 缺陷影像 */
.rpt__figs { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; margin: 12px 0 18px; }
.rpt__fig { margin: 0; border: 1px solid #e6ecf2; border-radius: 8px; overflow: hidden; background: #fff; }
.rpt__figimg :deep(svg) { display: block; width: 100%; height: auto; }
.rpt__fig figcaption { font-size: 11.5px; color: #6b7c93; padding: 7px 10px; background: #f7fafc; font-family: -apple-system, sans-serif; line-height: 1.6; }

/* 结论摘要 */
.rpt__summary { background: #f8fbfe; border: 1px solid #e3ebf3; border-radius: 10px; padding: 20px 24px 16px; }
.rpt__kpis { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; margin: 6px 0 18px; }
.rpt__kpi { background: #fff; border-radius: 8px; padding: 10px 12px; border: 1px solid #e9eff5; }
.rpt__kpi span { font-size: 11.5px; color: #6b7c93; font-family: -apple-system, sans-serif; }
.rpt__kpi b { display: block; font-size: 22px; font-weight: 700; color: #1f2d3d; margin-top: 2px; font-family: 'DIN Alternate', -apple-system, sans-serif; }
.rpt__kpi em { font-style: normal; font-size: 11.5px; color: #98a6b7; margin-left: 3px; }
.rpt__kpi--red b { color: #ff4d5e; }
.rpt__kpi--orange b { color: #f59e0b; }
.rpt__kpi--blue b { color: #1668dc; }
.rpt__kpi--green b { color: #16a34a; }
.rpt__conc { margin: 0; padding-left: 2.2em; }
.rpt__conc li { margin-bottom: 7px; text-align: justify; }
.rpt__conc li::marker { color: #1668dc; font-weight: 600; }

.rpt__end { text-align: center; color: #b6c2cf; font-size: 12.5px; letter-spacing: 3px; margin-top: 40px; font-family: -apple-system, sans-serif; }

@media (max-width: 1200px) {
  .rpt__nav { display: none; }
  .rpt__figs { grid-template-columns: 1fr; }
  .rpt__kpis { grid-template-columns: repeat(3, 1fr); }
  .blocked__kpi { grid-template-columns: repeat(3, 1fr); }
}
@media (max-width: 900px) {
  .blocked__kpi { grid-template-columns: repeat(2, 1fr); }
  .gate__r { margin-left: 0; }
}
@media print {
  .rpt__bar, .rpt__nav, .gate, .toast { display: none !important; }
  .rpt__paper { box-shadow: none; padding: 0; }
  .rpt__chapter { break-inside: auto; }
  .rpt__h1 { break-after: avoid; }
  .rpt__table { break-inside: auto; }
  .rpt__table tr { break-inside: avoid; }
}
</style>
