<template>
  <div class="page">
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

    <!-- 待办引导 -->
    <div class="gt">
      <div class="gt__item" @click="jumpDemo">
        <span class="gt__ico">▶</span>
        <div>
          <b>发起一次巡检任务</b>
          <em>{{ demoTask ? `${demoTask.name}（${demoTask.code}）` : '暂无待执行任务' }}</em>
        </div>
      </div>
      <div class="gt__item" @click="$router.push('/check/report')">
        <span class="gt__ico gt__ico--blue">📄</span>
        <div>
          <b>查看巡检报告</b>
          <em>已出具 {{ sum.reported }} 份，含网页版与 Word 下载版</em>
        </div>
      </div>
      <div class="gt__item" @click="$router.push('/diz/events?stage=pendingJudge')">
        <span class="gt__ico gt__ico--orange">⚖</span>
        <div>
          <b>执行缺陷人工判定</b>
          <em>共 {{ sum.pendingJudge }} 处缺陷等待判定是否需处理</em>
        </div>
      </div>
    </div>

    <!-- 筛选 -->
    <div class="filters">
      <label class="filters__item"><span>风场</span>
        <select v-model="f.farm"><option value="">全部</option><option v-for="x in farms" :key="x.id" :value="x.id">{{ x.name }}</option></select>
      </label>
      <label class="filters__item"><span>状态</span>
        <select v-model="f.status"><option value="">全部</option><option v-for="s in TASK_STATUS" :key="s" :value="s">{{ s }}</option></select>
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
            </td>
            <td><span class="tag" :style="styleOf(t.status)">{{ t.status }}</span></td>
            <td @click.stop>
              <span v-if="['计划中','待执行','执行中'].includes(t.status)" class="link" @click="gotoExec(t)">执行工作台</span>
              <span v-else-if="t.status === '待判定'" class="link" @click="gotoJudge(t)">缺陷判定</span>
              <span v-else class="link" @click="gotoReport(t)">巡检报告</span>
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

        <div class="stat-grid stat-grid--4" style="margin:14px 0">
          <div class="stat-tile"><div class="stat-tile__label">计划机位</div><div class="stat-tile__value">{{ st(cur).planned }}<em>台</em></div></div>
          <div class="stat-tile"><div class="stat-tile__label">已执飞</div><div class="stat-tile__value stat-tile__value--blue">{{ st(cur).executed }}<em>台</em></div></div>
          <div class="stat-tile"><div class="stat-tile__label">确认缺陷</div><div class="stat-tile__value stat-tile__value--orange">{{ st(cur).defects }}<em>处</em></div></div>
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
          <div><dt>当前状态</dt><dd>{{ cur.status }}</dd></div>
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

        <div class="sec-title" style="margin-top:16px">缺陷汇总 <em>{{ st(cur).defects }} 处 · 已判定 {{ st(cur).defectsJudged }} 处</em></div>
        <table class="lut">
          <thead><tr>
            <th style="width:96px">等级</th><th style="width:70px">数量</th>
            <th style="width:96px">需处理</th><th style="width:96px">已派单</th><th>说明</th>
          </tr></thead>
          <tbody>
            <tr v-for="lv in ['危急','严重','一般']" :key="lv">
              <td><LevelTag :level="lv" /></td>
              <td class="mono">{{ st(cur).byLevel[lv] }}</td>
              <td class="mono">{{ judgeCount(cur, lv) }}</td>
              <td class="mono">{{ orderCount(cur, lv) }}</td>
              <td class="muted">{{ LEVEL_DESC[lv] }}</td>
            </tr>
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
          <button v-if="['计划中','待执行','执行中'].includes(cur.status)" class="btn btn--primary btn--sm" @click="gotoExec(cur)">进入执行工作台</button>
          <button v-if="cur.status === '待判定'" class="btn btn--primary btn--sm" @click="gotoJudge(cur)">执行缺陷判定</button>
          <button v-if="['已判定','已完成','已归档'].includes(cur.status)" class="btn btn--primary btn--sm" @click="gotoReport(cur)">查看巡检报告</button>
          <button v-if="cur.status === '已判定'" class="btn btn--sm" @click="finish()">标记报告已出具</button>
          <button v-if="cur.status === '已完成'" class="btn btn--sm" @click="archive()">报告归档</button>
          <span class="muted" style="margin-left:auto;font-size:11.5px">演示环境：操作仅写入前端内存数据</span>
        </template>
      </template>
    </AppDrawer>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppCard from '../../components/AppCard.vue';
import AppDrawer from '../../components/AppDrawer.vue';
import StatusFlow from '../../components/StatusFlow.vue';
import LevelTag from '../../components/LevelTag.vue';
import {
  INSPECTION_TASKS, INSPECTION_PLANS, TASK_STATUS, taskStats, taskSorties, taskDefects,
  statusStyle, demoTask, markReported, archiveTask, inspectionSummary, ROUTE_TEMPLATES, TEAMS,
} from '../../mock/inspection.js';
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

const f = ref({ farm: '', status: '', route: '', team: '' });
const page = ref(1);
const pageSize = 15;

const filtered = computed(() => all.filter((t) =>
  (!f.value.farm || t.farmId === f.value.farm)
  && (!f.value.status || t.status === f.value.status)
  && (!f.value.route || t.routeId === f.value.route)
  && (!f.value.team || t.team === f.value.team),
).slice().sort((a, b) => new Date(b.start) - new Date(a.start)));

const maxPage = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize)));
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize));
watch(f, () => { page.value = 1; }, { deep: true });

const drawer = ref(false);
// 抽屉展示的是 curSrc 的浅拷贝（随 tick 刷新），写操作一律作用于 curSrc —— 数据层里的真实任务对象。
// 若直接把拷贝塞给 cur，第二次操作（如先「标记报告已出具」再「报告归档」）就会改在副本上，任务永远停在上一步。
let curSrc = null;
const tick = ref(0);
const cur = computed(() => { tick.value; return curSrc ? { ...curSrc } : null; });

function st(t) { return taskStats(t); }
function styleOf(s) { return statusStyle(s); }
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
function open(t) { curSrc = t; drawer.value = true; }
function reset() { f.value = { farm: '', status: '', route: '', team: '' }; }

function gotoExec(t) { drawer.value = false; router.push({ path: '/check/execute', query: { task: t.id } }); }
function gotoJudge(t) { drawer.value = false; router.push({ path: '/diz/events', query: { task: t.id, stage: 'pendingJudge' } }); }
function gotoReport(t) { drawer.value = false; router.push({ path: '/check/report', query: { task: t.id } }); }
function jumpDemo() { if (demoTask) router.push({ path: '/check/execute', query: { task: demoTask.id } }); }
function finish() { const t = curSrc; markReported(t, t.reportNo || `XJBG-${t.farmId}-${t.start.slice(0, 4)}${t.start.slice(5, 7)}-${t.code.slice(-2)}`); tick.value++; }
function archive() { archiveTask(curSrc); tick.value++; }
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

.gt { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.gt__item {
  display: flex; gap: 12px; align-items: center; background: #fff; border-radius: 10px;
  padding: 14px 16px; box-shadow: 0 1px 3px rgba(31, 45, 61, 0.05); cursor: pointer;
  border: 1px solid transparent; transition: all 0.15s;
}
.gt__item:hover { border-color: #c4dcf8; background: #fbfdff; }
.gt__ico {
  width: 34px; height: 34px; flex: none; border-radius: 9px; display: flex; align-items: center; justify-content: center;
  background: #eaf7f0; color: #16a34a; font-size: 15px;
}
.gt__ico--blue { background: #eaf2fd; color: #1668dc; }
.gt__ico--orange { background: #fdf5e6; color: #f59e0b; }
.gt__item b { display: block; font-size: 13.5px; color: #1f2d3d; }
.gt__item em { font-style: normal; font-size: 12px; color: #98a6b7; }
.dt__flow { padding-bottom: 4px; }
.lut { width: 100%; border-collapse: collapse; font-size: 12px; }
.lut th { text-align: left; color: #98a6b7; font-weight: 400; padding: 6px 8px; background: #f7f9fb; }
.lut td { padding: 7px 8px; border-bottom: 1px solid #f2f5f8; color: #45566b; }
@media (max-width: 1400px) { .gt { grid-template-columns: 1fr; } }
</style>
