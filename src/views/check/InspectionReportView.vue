<template>
  <div class="rpt">
    <!-- 顶部操作条 -->
    <div class="rpt__bar">
      <label class="rpt__pick">
        <span>报告任务</span>
        <select v-model="taskId">
          <option v-for="t in options" :key="t.id" :value="t.id">
            {{ t.name }} · {{ t.start }} ~ {{ t.end }}（{{ t.status }}）
          </option>
        </select>
      </label>
      <span class="rpt__badge">{{ report.no }}</span>
      <span class="muted">可出具报告 {{ options.length }} 份</span>
      <span class="rpt__spacer"></span>
      <button class="btn" :disabled="busy" @click="printReport">打印 / 存为 PDF</button>
      <button class="btn btn--primary" :disabled="busy" @click="download">
        {{ busy ? progress : '下载 Word 版本' }}
      </button>
    </div>

    <div class="rpt__body">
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
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import EChart from '../../components/EChart.vue';
import { buildInspectionReport, sortedReportTasks } from '../../mock/report.js';
import { defaultReportTask, taskById } from '../../mock/inspection.js';
import { chartOptionOf } from '../../utils/reportCharts.js';
import { defectImageSvg, coverEmblemSvg } from '../../utils/defectArt.js';
import { exportReportDocx } from '../../utils/docxReport.js';

const route = useRoute();
const router = useRouter();

const options = sortedReportTasks();
const taskId = ref(route.query.task || defaultReportTask?.id || options[0]?.id);
const busy = ref(false);
const progress = ref('导出中…');
const active = ref('');

const report = computed(() => buildInspectionReport(taskById[taskId.value] || defaultReportTask));
const emblem = computed(() => coverEmblemSvg(96));

const declaration = [
  '1. 本报告依据 NB/T 10593-2021、NB/T 10561-2021、T/CES 315-2024 及相关国家标准、行业标准编写，检测与评定过程符合上述标准要求。',
  '2. 报告中所列缺陷位置、等级与处理建议，均基于本次采集的影像数据与人工复核结论；检测结果仅对本次检测范围与检测时段负责。',
  '3. 报告中使用「缺陷」「损伤」等表述均指检测影像中可识别的外表面异常，内部结构损伤需结合超声波相控阵检测或内窥镜检查进一步确认。',
  '4. 未经检测单位书面同意，不得部分复制本报告；报告复印件未加盖检测专用章无效。',
  '5. 本报告共含正文 10 章及附件 A（巡检记录表）、附件 B（缺陷处置工作票）、附件 C（缺陷清单）。',
];

function chartOption(kind) { return chartOptionOf(kind, report.value); }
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

// 记录正文滚动位置，用于高亮当前章
function onScroll() {
  const ids = ['sign', ...report.value.chapters.map((c) => c.no), 'conclusion'];
  let cur = '';
  for (const k of ids) {
    const id = k === 'sign' ? 'rpt-sign' : k === 'conclusion' ? 'rpt-conclusion' : `rpt-ch-${k}`;
    const el = document.getElementById(id);
    if (el && el.getBoundingClientRect().top < 140) cur = k;
  }
  active.value = cur;
}

watch(taskId, (v) => { router.replace({ query: { ...route.query, task: v } }); window.scrollTo({ top: 0, behavior: 'smooth' }); });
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
.rpt__spacer { margin-left: auto; }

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
}
@media print {
  .rpt__bar, .rpt__nav { display: none !important; }
  .rpt__paper { box-shadow: none; padding: 0; }
  .rpt__chapter { break-inside: auto; }
  .rpt__h1 { break-after: avoid; }
  .rpt__table { break-inside: auto; }
  .rpt__table tr { break-inside: avoid; }
}
</style>
