<template>
  <div class="page">
    <FlowBar :current="flowStep" />

    <!-- 指标 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">巡检任务</div>
          <div class="stat-tile__value">{{ all.length }}</div>
          <div class="stat-tile__sub">对应 {{ plans.length }} 个巡检计划</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">执行中</div>
          <div class="stat-tile__value stat-tile__value--blue">{{ sum.byStatus.执行中 || 0 }}</div>
          <div class="stat-tile__sub">待执行 {{ sum.byStatus.待执行 || 0 }} · 计划中 {{ sum.byStatus.计划中 || 0 }}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">待人工判定</div>
          <div class="stat-tile__value stat-tile__value--orange">{{ sum.byStatus.待判定 || 0 }}</div>
          <div class="stat-tile__sub">缺陷已上报，等待结论</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">已判定</div>
          <div class="stat-tile__value">{{ sum.byStatus.已判定 || 0 }}</div>
          <div class="stat-tile__sub">可出具巡检报告</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">已完成 / 已归档</div>
          <div class="stat-tile__value stat-tile__value--green">{{ (sum.byStatus.已完成 || 0) + (sum.byStatus.已归档 || 0) }}</div>
          <div class="stat-tile__sub">报告已出具 {{ sum.reported }} 份</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">未判定缺陷</div>
          <div class="stat-tile__value stat-tile__value--red">{{ sum.pendingJudge }}</div>
          <div class="stat-tile__sub">需处理未派单 {{ sum.needHandle }}</div>
        </div>
      </div>
    </AppCard>

    <!-- 这里原来还有一组「待办引导」四卡片（下一步动作 / 报告 / 判定 / 派工）。
         它和页面顶部的闭环流程条职责完全重叠，两处都在喊"你该点这里"，
         反而让用户不知道该信哪个。统一收敛到流程条，本页只留"指标 + 列表"。 -->

    <!-- 筛选 -->
    <div class="filters">
      <label class="filters__item"><span>风场</span>
        <select v-model="f.farm"><option value="">全部</option><option v-for="x in farms" :key="x.id" :value="x.id">{{ x.name }}</option></select>
      </label>
      <label class="filters__item"><span>状态</span>
        <select v-model="f.status"><option value="">全部</option><option v-for="s in TASK_STATUS" :key="s" :value="s">{{ statusLabel(s) }}</option></select>
      </label>
      <label class="filters__item"><span>航线</span>
        <select v-model="f.route"><option value="">全部</option><option v-for="r in ROUTE_TEMPLATES" :key="r.id" :value="r.id">{{ r.name }}</option></select>
      </label>
      <label class="filters__item"><span>班组</span>
        <select v-model="f.team"><option value="">全部</option><option v-for="t in teams" :key="t" :value="t">{{ t }}</option></select>
      </label>
      <button class="btn" @click="reset">重置</button>
      <span class="filters__spacer"></span>
      <span class="muted">已筛选 {{ filtered.length }} 个任务</span>
    </div>

    <!-- 任务表 -->
    <AppCard title="巡检任务" extra="任务下挂飞行架次，架次采集影像经 AI 识别后按任务上报缺陷">
      <table class="tt">
        <thead>
          <tr>
            <th style="width:96px">任务号</th>
            <th style="width:216px">任务名称</th>
            <th style="width:132px">风场</th>
            <th style="width:104px">航线</th>
            <th style="width:126px">班组 / 设备</th>
            <th style="width:170px">执行期</th>
            <th style="width:96px">机位进度</th>
            <th style="width:62px">架次</th>
            <th style="width:66px">缺陷</th>
            <th style="width:86px">状态</th>
            <th style="width:180px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="t in paged" :key="t.id" @click="open(t)">
            <td class="mono">{{ t.code }}</td>
            <td>
              <b>{{ t.name }}</b>
              <span v-if="t.priority === '重点'" class="tag" style="color:#7c3aed;border-color:#ddd0fb;background:#f3eefe;margin-left:6px">重点</span>
            </td>
            <td>{{ t.farmName }}</td>
            <td>{{ t.routeName }}</td>
            <td>{{ t.team }}<div class="muted" style="font-size:11.5px">{{ t.droneId }}</div></td>
            <td class="mono muted">{{ t.start }} ~ {{ t.end }}</td>
            <td>
              <div class="prog">
                <div class="prog__bar"><i :style="{ width: st(t).progress + '%' }"></i></div>
                <span class="mono">{{ st(t).executed }}/{{ st(t).planned }}</span>
              </div>
            </td>
            <td class="mono">{{ st(t).sorties }}</td>
            <td class="mono">
              <span v-if="st(t).defects" :class="{ hot: st(t).byLevel.危急 }">{{ st(t).defects }}</span>
              <span v-else class="muted">0</span>
              <div v-if="st(t).defects" class="muted" style="font-size:11px;font-weight:400">
                已判定 {{ st(t).defectsJudged }}
              </div>
            </td>
            <td><span class="tag" :style="styleOf(t.status)">{{ statusLabel(t.status) }}</span></td>
            <td @click.stop>
              <span
                v-if="act(t).label" class="link"
                :class="{ 'link--off': act(t).disabled }"
                :title="act(t).disabled ? act(t).disabledReason : act(t).desc"
                @click="perform(t)"
              >{{ act(t).label }}</span>
              <span v-else class="muted">已闭环</span>
              <span class="link" style="margin-left:10px" @click="open(t)">详情</span>
            </td>
          </tr>
          <tr v-if="!filtered.length"><td colspan="11" class="empty-state">无匹配任务</td></tr>
        </tbody>
      </table>
      <div class="pager">
        <span class="muted">共 {{ filtered.length }} 条 · 每页 {{ pageSize }}</span>
        <button class="btn btn--sm" :disabled="page === 1" @click="page--">上一页</button>
        <span class="mono">{{ page }} / {{ maxPage }}</span>
        <button class="btn btn--sm" :disabled="page >= maxPage" @click="page++">下一页</button>
      </div>
    </AppCard>

    <!-- 详情抽屉 -->
    <AppDrawer
      v-model="drawer" :title="cur?.name || ''"
      :subtitle="cur ? `${cur.code} · ${cur.planName} · ${cur.routeName}` : ''" :width="900"
    >
      <template v-if="cur">
        <StatusFlow class="dt__flow" :steps="TASK_STATUS" :status="cur.status" />

        <!-- 下一步引导：把「这个任务现在该干什么、卡在哪」直接写在详情顶部 -->
        <div class="nx" :class="{ 'nx--done': act(cur).kind === 'done', 'nx--block': act(cur).disabled }">
          <div class="nx__main">
            <span class="nx__step">下一步</span>
            <b>{{ act(cur).disabled ? '暂不可继续' : (act(cur).label || '全流程已闭环') }}</b>
            <span class="nx__desc">{{ act(cur).disabled ? act(cur).disabledReason : act(cur).desc }}</span>
          </div>
          <button
            v-if="act(cur).label" class="btn btn--primary btn--sm"
            :disabled="act(cur).disabled" @click="perform(cur)"
          >{{ act(cur).label }}</button>
        </div>

        <div class="stat-grid stat-grid--5" style="margin:14px 0">
          <div class="stat-tile"><div class="stat-tile__label">计划机位</div><div class="stat-tile__value">{{ st(cur).planned }}<em>台</em></div></div>
          <div class="stat-tile"><div class="stat-tile__label">已执飞</div><div class="stat-tile__value stat-tile__value--blue">{{ st(cur).executed }}<em>台</em></div></div>
          <div class="stat-tile"><div class="stat-tile__label">确认缺陷</div><div class="stat-tile__value stat-tile__value--orange">{{ st(cur).defects }}<em>处</em></div></div>
            <div class="stat-tile">
              <div class="stat-tile__label">判定进度</div>
              <div class="stat-tile__value">{{ jp(cur).total ? jp(cur).judged : '—' }}<em> / {{ jp(cur).total }}</em></div>
              <div class="stat-tile__sub">{{ judgeHint(cur) }}</div>
            </div>
          <div class="stat-tile"><div class="stat-tile__label">维修工单</div><div class="stat-tile__value">{{ st(cur).orders }}<em>张</em></div></div>
        </div>

        <div class="sec-title">任务信息</div>
        <dl class="kv kv--3">
          <div><dt>任务号</dt><dd class="mono">{{ cur.code }}</dd></div>
          <div><dt>所属计划</dt><dd>{{ cur.planName }}</dd></div>
          <div><dt>计划编号</dt><dd class="mono">{{ cur.planCode || '—' }}</dd></div>
          <div><dt>风场</dt><dd>{{ cur.farmName }}</dd></div>
          <div><dt>航线模板</dt><dd>{{ cur.routeName }}（{{ cur.routeId }}）</dd></div>
          <div><dt>识别模型</dt><dd class="mono">{{ cur.routeModel }}</dd></div>
          <div><dt>执行班组</dt><dd>{{ cur.team }}</dd></div>
          <div><dt>执飞设备</dt><dd>{{ cur.droneId }} · {{ cur.droneModel }}</dd></div>
          <div><dt>飞手</dt><dd>{{ cur.pilot }}</dd></div>
          <div><dt>执行期</dt><dd class="mono">{{ cur.start }} ~ {{ cur.end }}</dd></div>
          <div><dt>报告编号</dt><dd class="mono">{{ cur.reportNo || '未出具' }}</dd></div>
          <div><dt>当前状态</dt><dd>{{ statusLabel(cur.status) }}</dd></div>
        </dl>

        <div class="sec-title" style="margin-top:16px">检测环境</div>
        <dl class="kv kv--3">
          <div><dt>作业日期</dt><dd class="mono">{{ cur.conditions.date }}</dd></div>
          <div><dt>天气</dt><dd>{{ cur.conditions.weather }}</dd></div>
          <div><dt>气温</dt><dd class="mono">{{ cur.conditions.temp }} ℃</dd></div>
          <div><dt>风速 / 阵风</dt><dd class="mono">{{ cur.conditions.wind }} / {{ cur.conditions.gust }} m/s</dd></div>
          <div><dt>能见度</dt><dd class="mono">{{ cur.conditions.visibility }} km</dd></div>
          <div><dt>云底高</dt><dd class="mono">{{ cur.conditions.cloudBase }} m</dd></div>
        </dl>

        <div class="sec-title" style="margin-top:16px">
          缺陷汇总 <em>{{ st(cur).defects }} 处 · 已判定 {{ st(cur).defectsJudged }} 处 · 点击等级可查看明细</em>
        </div>
        <table class="lut lut--click">
          <thead><tr>
            <th style="width:96px">等级</th><th style="width:70px">数量</th>
            <th style="width:96px">需处理</th><th style="width:96px">已派单</th><th>说明</th>
          </tr></thead>
          <tbody>
            <tr v-for="lv in ['危急','严重','一般']" :key="lv" :class="{ 'lut--off': !st(cur).byLevel[lv] }" @click="st(cur).byLevel[lv] && gotoLevel(cur, lv)">
              <td><LevelTag :level="lv" /></td>
              <td class="mono">{{ st(cur).byLevel[lv] }}</td>
              <td class="mono">{{ judgeCount(cur, lv) }}</td>
              <td class="mono">{{ orderCount(cur, lv) }}</td>
              <td class="muted">{{ LEVEL_DESC[lv] }}</td>
            </tr>
            <tr v-if="!st(cur).defects"><td colspan="5" class="empty-state">本任务尚未上报缺陷</td></tr>
          </tbody>
        </table>

        <div class="sec-title" style="margin-top:16px">本任务缺陷明细 <em>{{ defectsOf(cur).length }} 处 · 点击行查看缺陷详情 / 执行判定</em></div>
        <table class="lut lut--click">
          <thead><tr>
            <th style="width:150px">缺陷编号</th><th style="width:64px">机位</th><th style="width:110px">类型</th>
            <th style="width:64px">等级</th><th style="width:86px">判定</th><th style="width:80px">状态</th>
          </tr></thead>
          <tbody>
            <tr v-for="e in defectsOf(cur)" :key="e.id" @click="gotoEvent(cur, e)">
              <td class="mono">{{ e.code }}</td>
              <td class="mono">{{ e.turbineCode }}</td>
              <td>{{ e.type }}</td>
              <td><LevelTag :level="e.level" /></td>
              <td>
                <span v-if="e.judge" class="tag" :style="judgeStyle(e.judge.result)">{{ e.judge.result }}</span>
                <span v-else class="tag" style="color:#f59e0b;border-color:#f6ddb0;background:#fdf5e6">待判定</span>
              </td>
              <td>
                <span class="tag" :style="defectStatusStyle(e)">{{ e.status }}</span>
                <span v-if="e.orderCode" class="muted mono" style="margin-left:6px;font-size:11px">{{ e.orderCode }}</span>
              </td>
            </tr>
            <tr v-if="!defectsOf(cur).length"><td colspan="6" class="empty-state">本任务尚未上报缺陷</td></tr>
          </tbody>
        </table>

        <div class="sec-title" style="margin-top:16px">执飞架次 <em>最近 12 条</em></div>
        <table class="lut">
          <thead><tr><th style="width:112px">架次号</th><th style="width:64px">机位</th><th style="width:116px">起飞时间</th><th style="width:74px">时长</th><th style="width:74px">风速</th><th style="width:64px">影像</th><th>飞手</th></tr></thead>
          <tbody>
            <tr v-for="s in sortiesOf(cur).slice(0, 12)" :key="s.id">
              <td class="mono">{{ s.id }}</td>
              <td class="mono">{{ s.turbineCode }}</td>
              <td class="mono">{{ fmt(s.at) }}</td>
              <td class="mono">{{ s.minutes }} min</td>
              <td class="mono">{{ s.windAtFly }} m/s</td>
              <td class="mono">{{ s.photos }}</td>
              <td>{{ s.pilot }}</td>
            </tr>
            <tr v-if="!sortiesOf(cur).length"><td colspan="7" class="empty-state">暂无执飞架次</td></tr>
          </tbody>
        </table>
      </template>

      <template #footer>
        <template v-if="cur">
          <button
            v-if="act(cur).label" class="btn btn--primary btn--sm"
            :disabled="act(cur).disabled" @click="perform(cur)"
          >{{ act(cur).label }}</button>
          <button v-if="['执行中','待判定'].includes(cur.status)" class="btn btn--sm" @click="gotoExec(cur)">进入执行工作台</button>
          <button v-if="['已判定','已完成','已归档'].includes(cur.status)" class="btn btn--sm" @click="gotoReport(cur)">查看巡检报告</button>
          <span class="muted" style="margin-left:auto;font-size:11.5px">演示环境：操作仅写入前端内存数据</span>
        </template>
      </template>
    </AppDrawer>

    <div v-if="toast" class="toast">{{ toast }}</div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppCard from '../../components/AppCard.vue';
import AppDrawer from '../../components/AppDrawer.vue';
import FlowBar from '../../components/FlowBar.vue';
import StatusFlow from '../../components/StatusFlow.vue';
import LevelTag from '../../components/LevelTag.vue';
import {
  INSPECTION_TASKS, INSPECTION_PLANS, TASK_STATUS, taskStats, taskSorties, taskDefects,
  statusStyle, archiveTask, inspectionSummary, ROUTE_TEMPLATES, TEAMS,
  dispatchTask, taskNextAction,
} from '../../mock/inspection.js';
import { judgeProgressOfTask } from '../../mock/defect.js';
import { taskStatusLabel, STATUS_STEP } from '../../mock/flow.js';
import { farms } from '../../mock/farm.js';

const route = useRoute();
const router = useRouter();

const all = INSPECTION_TASKS;
const plans = INSPECTION_PLANS;
const sum = inspectionSummary;
const teams = [...new Set(all.map((t) => t.team))];
const LEVEL_DESC = {
  危急: '须立即停机，72 h 内出具专项维修方案',
  严重: '30 天内完成修复，纳入月度检修计划',
  一般: '纳入批次集中消缺，90 天处理时限',
};

/* 支持从计划页/执行台带筛选参数跳进来（如 /check/tasks?farm=ZB1&status=待判定） */
const f = ref({
  farm: route.query.farm || '',
  status: route.query.status || '',
  route: route.query.route || '',
  team: route.query.team || '',
});
const page = ref(1);
const pageSize = 15;

const toast = ref('');
let toastTimer = 0;

/* tick：所有派生值（表格、抽屉、统计）的统一失效信号。
   数据层 inspection.js 里的任务对象是可变普通对象、不是 Vue 响应式对象，
   所以任何写操作（下发 / 发起执行 / 提交复核 / 归档…）之后必须 tick++，
   否则 computed 会一直返回缓存值 —— 表现为「操作成功但列表里状态没变」。 */
const tick = ref(0);

const filtered = computed(() => {
  tick.value;
  return all.filter((t) =>
    (!f.value.farm || t.farmId === f.value.farm)
    && (!f.value.status || t.status === f.value.status)
    && (!f.value.route || t.routeId === f.value.route)
    && (!f.value.team || t.team === f.value.team),
  ).slice().sort((a, b) => new Date(b.start) - new Date(a.start));
});

const maxPage = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize)));
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize));
watch(f, () => { page.value = 1; }, { deep: true });

const drawer = ref(false);
/* 抽屉展示的是 curSrc 的浅拷贝（随 tick 刷新），写操作一律作用于 curSrc —— 数据层里的真实任务对象。
   若直接把拷贝塞给 cur，第二次操作（如先「标记报告已出具」再「报告归档」）就会改在副本上，任务永远停在上一步。
   ⚠️ curSrc 必须是 ref：它若不是 computed 的响应式依赖，cur 就只在 tick 变化时才重算，
      首次 open() 之后 cur 仍命中缓存里的 null —— 表现为「抽屉打开了但标题和内容全是空的」。 */
const curSrc = ref(null);
const cur = computed(() => { tick.value; return curSrc.value ? { ...curSrc.value } : null; });

function st(t) { return taskStats(t); }
function jp(t) { return judgeProgressOfTask(t.id); }
/** 判定进度副文案：区分「还没缺陷」「有待判定」「已判完」三种情况，避免 0/0 显示成「已全部判定」 */
function judgeHint(t) {
  const p = jp(t);
  if (!p.total) return ['计划中', '待执行', '执行中'].includes(t.status) ? '尚未上报缺陷' : '本次未检出缺陷';
  return p.pending ? `剩 ${p.pending} 处待判定` : '已全部判定';
}
function defectsOf(t) { return taskDefects(t); }
function styleOf(s) { return statusStyle(s); }
/* 流程条高亮：任务列表本身横跨多步，但用户一旦按状态筛（如筛「待判定」），
   意图就明确了 —— 把流程条高亮到对应步骤，等于告诉他"你正在处理的这一段是全局第几步" */
const flowStep = computed(() => {
  void tick.value;
  return f.value.status ? (STATUS_STEP[f.value.status] || '') : '';
});
/** 状态显示名：数据层保留「计划中」等细状态，界面统一翻成「待下发」等更好懂的说法 */
function statusLabel(s) { return taskStatusLabel(s); }
function sortiesOf(t) { return taskSorties(t); }
function p2(n) { return String(n).padStart(2, '0'); }
function fmt(d) {
  const x = new Date(d);
  return `${p2(x.getMonth() + 1)}-${p2(x.getDate())} ${p2(x.getHours())}:${p2(x.getMinutes())}`;
}
function judgeCount(t, lv) {
  return taskDefects(t).filter((d) => d.level === lv && d.judge?.result === '需处理').length;
}
function orderCount(t, lv) {
  return taskDefects(t).filter((d) => d.level === lv && d.orderId).length;
}
function judgeStyle(r) {
  const c = { 需处理: '#ff4d5e', 持续观察: '#f59e0b', 无需处理: '#0d9488' }[r] || '#98a6b7';
  return { color: c, borderColor: c + '55', background: c + '14' };
}
function defectStatusStyle(e) {
  const c = e.overdue ? '#ff4d5e' : {
    待判定: '#f59e0b', 待派单: '#f59e0b', 已派单: '#1668dc', 执行中: '#7c3aed', 待验收: '#0d9488', 已闭环: '#98a6b7',
  }[e.status] || '#98a6b7';
  return { color: c, borderColor: c + '55', background: c + '14' };
}
function open(t) { curSrc.value = t; drawer.value = true; }
function reset() { f.value = { farm: '', status: '', route: '', team: '' }; router.replace({ query: {} }); }

function gotoExec(t) { drawer.value = false; router.push({ path: '/check/execute', query: { task: t.id } }); }
function gotoJudge(t) { drawer.value = false; router.push({ path: '/diz/events', query: { task: t.id, stage: 'pendingJudge' } }); }
function gotoReport(t) { drawer.value = false; router.push({ path: '/check/report', query: { task: t.id } }); }
function gotoEvent(t, ev) {
  drawer.value = false;
  router.push({ path: '/diz/events', query: { task: t.id, event: ev.id } });
}
function gotoLevel(t, lv) {
  drawer.value = false;
  router.push({ path: '/diz/events', query: { task: t.id, level: lv } });
}
/* 下发任务（计划中 → 待执行）：与执行工作台共用 dispatchTask */
function dispatch(t) { dispatchTask(curSrc.value || t); tick.value++; say(`任务 ${(curSrc.value || t).code} 已下发，可发起执行巡检任务`); }
function archive() { archiveTask(curSrc.value); tick.value++; }
function say(m) {
  toast.value = m;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.value = ''; }, 2800);
}
/* 逐条动作由数据层的 taskNextAction 统一给出，避免各页各写一套状态判断 */
function act(t) { return taskNextAction(t); }
function perform(t) {
  const a = act(t);
  if (!a || a.disabled) return;
  if (a.kind === 'dispatch') dispatch(t);
  else if (a.kind === 'judge' || a.kind === 'report') {
    if (a.kind === 'judge') gotoJudge(t); else gotoReport(t);
  } else if (a.kind === 'archive') archive();
  else if (a.kind === 'start' || a.kind === 'submit') gotoExec(t);
}
</script>

<style scoped>
.tt { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.tt th { text-align: left; padding: 9px 10px; background: #f7f9fb; color: #6b7c93; font-weight: 500; border-bottom: 1px solid #eef2f5; }
.tt td { padding: 9px 10px; border-bottom: 1px solid #f2f5f8; color: #45566b; }
.tt tbody tr { cursor: pointer; }
.tt tbody tr:hover { background: #f7fafd; }
.prog { display: flex; align-items: center; gap: 7px; }
.prog__bar { flex: 1; height: 7px; border-radius: 4px; background: #eef2f5; overflow: hidden; }
.prog__bar i { display: block; height: 100%; background: linear-gradient(90deg, #1668dc, #35c6de); }
.mono { font-variant-numeric: tabular-nums; }
.hot { color: #ff4d5e; font-weight: 600; }
.pager { display: flex; align-items: center; gap: 10px; justify-content: flex-end; padding-top: 12px; font-size: 12.5px; }

/* 原「待办引导」四卡片及其样式已移除：它和页面顶部的闭环流程条职责重叠，
   两处都在喊"你该点这里"反而让用户不知道该信哪个，引导统一收口到流程条。 */
.dt__flow { padding-bottom: 4px; }

/* 下一步引导条 */
.nx {
  display: flex; align-items: center; gap: 14px; margin-top: 12px;
  background: #eaf2fd; border: 1px solid #c4dcf8; border-radius: 10px; padding: 12px 14px;
}
.nx--done { background: #f2f5f8; border-color: #dfe6ee; }
.nx--block { background: #fdf5e6; border-color: #f6ddb0; }
.nx__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.nx__step {
  font-size: 11px; color: #1668dc; background: #fff; border: 1px solid #c4dcf8;
  border-radius: 8px; padding: 0 6px; align-self: flex-start; line-height: 16px;
}
.nx--block .nx__step { color: #b4771a; border-color: #f6ddb0; }
.nx--done .nx__step { color: #6b7c93; border-color: #dfe6ee; }
.nx__main b { font-size: 13.5px; color: #1f2d3d; }
.nx__desc { font-size: 12px; color: #6b7c93; line-height: 1.6; }

.lut { width: 100%; border-collapse: collapse; font-size: 12px; }
.lut th { text-align: left; color: #98a6b7; font-weight: 400; padding: 6px 8px; background: #f7f9fb; }
.lut td { padding: 7px 8px; border-bottom: 1px solid #f2f5f8; color: #45566b; }
.lut--click tbody tr { cursor: pointer; }
.lut--click tbody tr:hover { background: #f7fafd; }
.lut--click tbody tr.lut--off { cursor: default; }
.lut--click tbody tr.lut--off:hover { background: transparent; }
.link--off { color: #b6c2cf !important; cursor: not-allowed; }
.toast {
  position: fixed; left: 50%; bottom: 36px; transform: translateX(-50%);
  background: rgba(31, 45, 61, 0.94); color: #fff; font-size: 13px;
  padding: 10px 18px; border-radius: 8px; z-index: 1000; box-shadow: 0 6px 20px rgba(15, 28, 45, 0.25);
}
@media (max-width: 1500px) { .gt { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: 1000px) { .gt { grid-template-columns: 1fr; } }
</style>
