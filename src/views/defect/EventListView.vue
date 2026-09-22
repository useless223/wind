<template>
  <div class="page">
    <!-- 指标行 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">确认缺陷事件</div>
          <div class="stat-tile__value">{{ stats.confirmed.toLocaleString() }}</div>
          <div class="stat-tile__sub">影像确认 {{ stats.fromImage }} · 监测告警 {{ stats.fromMonitor }}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">待人工判定</div>
          <div class="stat-tile__value stat-tile__value--orange">{{ stats.pendingJudge }}</div>
          <div class="stat-tile__sub">巡检已上报，等待处理意见</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">判定需处理</div>
          <div class="stat-tile__value stat-tile__value--red">{{ stats.needHandle }}</div>
          <div class="stat-tile__sub">含未派单，转入工单池</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">裁定不处置</div>
          <div class="stat-tile__value stat-tile__value--green">{{ stats.noHandle }}</div>
          <div class="stat-tile__sub">持续观察 / 无需处理，已归档</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">未闭环</div>
          <div class="stat-tile__value stat-tile__value--blue">{{ stats.open }}</div>
          <div class="stat-tile__sub">在办缺陷存量</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">超期未处理</div>
          <div class="stat-tile__value stat-tile__value--red">{{ stats.overdue }}</div>
          <div class="stat-tile__sub">超处理时限，需催办</div>
        </div>
      </div>
    </AppCard>

    <!-- 筛选 -->
    <div class="filters">
      <label class="filters__item"><span>风场</span>
        <select v-model="f.farm">
          <option value="">全部</option>
          <option v-for="x in farms" :key="x.id" :value="x.id">{{ x.name }}</option>
        </select>
      </label>
      <label class="filters__item"><span>巡检任务</span>
        <select v-model="f.task">
          <option value="">全部</option>
          <option v-for="t in tasksWithDefects" :key="t.id" :value="t.id">{{ t.code }} · {{ t.name }}</option>
        </select>
      </label>
      <label class="filters__item"><span>处理阶段</span>
        <select v-model="f.stage">
          <option value="">全部</option>
          <option value="pendingJudge">待人工判定</option>
          <option value="needOrder">判定需处理 · 待派单</option>
          <option value="judged">已判定</option>
        </select>
      </label>
      <label class="filters__item"><span>部件</span>
        <select v-model="f.part">
          <option value="">全部</option>
          <option v-for="p in PARTS" :key="p" :value="p">{{ p }}</option>
        </select>
      </label>
      <label class="filters__item"><span>等级</span>
        <select v-model="f.level">
          <option value="">全部</option>
          <option v-for="l in ['危急', '严重', '一般']" :key="l" :value="l">{{ l }}</option>
        </select>
      </label>
      <label class="filters__item"><span>状态</span>
        <select v-model="f.status">
          <option value="">全部</option>
          <option v-for="s in STATUSES" :key="s" :value="s">{{ s }}</option>
        </select>
      </label>
      <label class="filters__item"><span>机位编号</span>
        <input v-model.trim="f.kw" placeholder="如 F12" style="width:110px" />
      </label>
      <button class="btn" @click="reset">重置</button>
      <span class="filters__spacer"></span>
      <span class="muted">已筛选 {{ filtered.length }} 条</span>
    </div>

    <!-- 列表 -->
    <AppCard title="缺陷事件" :extra="`数据口径：巡检影像 + 在线监测，近 30 天`">
      <DataTable
        :columns="columns"
        :rows="paged"
        :total="filtered.length"
        :page="page"
        :page-size="pageSize"
        clickable
        @update:page="page = $event"
        @row-click="open"
      >
        <template #cell-code="{ row }">
          <b class="mono">{{ row.code }}</b>
          <div v-if="row.taskCode" class="muted mono" style="font-size:11px">{{ row.taskCode }}</div>
        </template>
        <template #cell-turbineCode="{ row }">
          <span class="mono">{{ row.turbineCode }}</span>
          <span class="muted" style="margin-left:6px">{{ row.farmName.replace('风电场', '') }}</span>
        </template>
        <template #cell-type="{ row }">
          {{ row.type }}
          <span v-if="row.mergedCount > 1" class="tag" style="color:#7c3aed;background:#f3eefe;border-color:#ddd0fb;margin-left:6px">
            收敛 {{ row.mergedCount }}
          </span>
        </template>
        <template #cell-level="{ row }"><LevelTag :level="row.level" /></template>
        <template #cell-foundAt="{ row }">{{ fmt(row.foundAt) }}</template>
        <template #cell-judge="{ row }">
          <span v-if="row.judge" class="tag" :style="judgeStyle(row.judge.result)">{{ row.judge.result }}</span>
          <span v-else class="tag" style="color:#f59e0b;border-color:#f6ddb0;background:#fdf5e6">待判定</span>
        </template>
        <template #cell-status="{ row }">
          <span class="tag" :style="statusStyle(row)">{{ row.overdue ? '超期' : row.status }}</span>
        </template>
        <template #cell-ops="{ row }">
          <span class="link" @click.stop="open(row)">详情</span>
          <span v-if="!row.judge" class="link" style="margin-left:10px" @click.stop="open(row, 'judge')">判定</span>
          <span v-else-if="row.judge.result === '需处理' && !row.orderId" class="link" style="margin-left:10px" @click.stop="open(row, 'order')">转工单</span>
          <span v-else-if="row.orderCode" class="muted mono" style="margin-left:10px">{{ row.orderCode }}</span>
          <span v-else class="muted" style="margin-left:10px">已归档</span>
        </template>
      </DataTable>
    </AppCard>

    <!-- 缺陷详情抽屉 -->
    <AppDrawer
      v-model="drawer" :title="current ? `${current.type} · ${current.turbineCode}` : ''"
      :subtitle="current ? `${current.code} · ${current.farmName} · 发现于 ${fmt(current.foundAt)}${current.taskCode ? ' · 任务 ' + current.taskCode : ''}` : ''"
      :width="900"
    >
      <DefectDetail v-if="curView" :defect="curView" @open-order="openOrder">
        <!-- 第 4 步：人工判定是否需要进行处理 -->
        <template #footer>
          <section class="jd">
            <div class="jd__head">
              <h4>人工判定 · 判断是否需要处理</h4>
              <span v-if="curJudge" class="jd__done">
                已判定：<b>{{ curJudge.result }}</b> · {{ fmt(curJudge.at) }} · {{ curJudge.by }}
              </span>
            </div>

            <template v-if="!curJudge">
              <p class="jd__tip">依据现场影像、历史劣化记录与标准分级口径，判断该缺陷是否需要处理。判定结论决定后续是否生成维修工单。</p>
              <div class="jd__opts">
                <button
                  v-for="r in JUDGE_RESULTS" :key="r.key"
                  class="jd__opt" :class="{ on: draft.result === r.key }"
                  :style="draft.result === r.key ? { borderColor: r.color, background: r.color + '12' } : {}"
                  @click="draft.result = r.key"
                >
                  <b :style="{ color: r.color }">{{ r.label }}</b>
                  <span>{{ r.desc }}</span>
                </button>
              </div>
              <div class="jd__row">
                <label>确认等级
                  <select v-model="draft.level">
                    <option v-for="l in ['一般', '严重', '危急']" :key="l" :value="l">{{ l }}</option>
                  </select>
                </label>
                <label v-if="draft.result === '需处理'">处置方式
                  <select v-model="draft.handleMode">
                    <option v-for="m in HANDLE_MODES" :key="m" :value="m">{{ m }}</option>
                  </select>
                </label>
                <span class="jd__sla" v-if="draft.result === '需处理'">
                  处理时限 <b>{{ deadlineOf(draft.level) }}</b> 天（{{ GRADE_NBT[draft.level] }} / {{ GRADE_CES[draft.level] }}）
                </span>
                <span class="jd__sla" v-else>
                  判定为不处置，缺陷将归档并纳入下周期复测清单
                </span>
              </div>
              <textarea v-model.trim="draft.remark" rows="2" class="jd__remark" :placeholder="JUDGE_TEMPLATES[draft.result] || '判定说明（选填）'" />
              <div class="jd__act">
                <button class="btn btn--primary btn--sm" :disabled="!draft.result" @click="submitJudge">提交判定结论</button>
                <button class="btn btn--sm" @click="draft.remark = JUDGE_TEMPLATES[draft.result] || ''">套用判定模板</button>
                <span class="muted jd__note">演示环境：判定仅写入前端内存数据</span>
              </div>
            </template>

            <template v-else>
              <dl class="kv kv--3 jd__info">
                <div><dt>判定结论</dt><dd>{{ curJudge.result }}</dd></div>
                <div><dt>确认等级</dt><dd>{{ curJudge.level }}</dd></div>
                <div><dt>处置方式</dt><dd>{{ curJudge.handleMode }}</dd></div>
                <div><dt>处理时限</dt><dd class="mono">{{ curJudge.deadlineDays }} 天</dd></div>
                <div><dt>判定人</dt><dd>{{ curJudge.by }}</dd></div>
                <div><dt>判定时间</dt><dd class="mono">{{ fmt(curJudge.at) }}</dd></div>
              </dl>
              <p v-if="curJudge.remark" class="jd__remarkview">{{ curJudge.remark }}</p>

              <!-- 第 6 步：根据人工审核的缺陷进行维修工单指派 -->
              <div v-if="curJudge.result === '需处理'" class="jd__order">
                <template v-if="!curOrder.id">
                  <div class="jd__order-h">维修工单指派</div>
                  <div class="jd__order-form">
                    <label>执行班组
                      <select v-model="orderDraft.team"><option v-for="t in TEAMS" :key="t" :value="t">{{ t }}</option></select>
                    </label>
                    <label>工作负责人
                      <select v-model="orderDraft.owner"><option v-for="p in OWNERS" :key="p" :value="p">{{ p }}</option></select>
                    </label>
                    <label>计划开工
                      <input v-model="orderDraft.planStart" type="date" />
                    </label>
                    <label>计划完工
                      <input v-model="orderDraft.planEnd" type="date" />
                    </label>
                  </div>
                  <div class="jd__act">
                    <button class="btn btn--primary btn--sm" @click="createOrder">生成维修工单并派发</button>
                    <span class="muted jd__note">
                      {{ curView?.part === '基础' ? '该部件可在线处理，不涉及停机与工作票' : '高空作业需停机，将自动配套工作票与停电窗口' }}
                    </span>
                  </div>
                </template>
                <div v-else class="jd__ordered">
                  已生成维修工单 <b class="mono">{{ curOrder.code }}</b>
                  <span class="tag" :style="orderStatusStyle(curOrder.status)">{{ curOrder.status }}</span>
                  <button class="btn btn--sm" @click="goOrders">前往工单列表</button>
                </div>
              </div>
            </template>
          </section>
        </template>
      </DefectDetail>
    </AppDrawer>

    <AppDrawer v-model="orderDrawer" :title="currentOrder ? currentOrder.code : ''" subtitle="工单详情" :width="820">
      <OrderDetail :order="currentOrder" @open-defect="backToDefect" />
    </AppDrawer>

    <div v-if="toast" class="toast">{{ toast }}</div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppCard from '../../components/AppCard.vue';
import AppDrawer from '../../components/AppDrawer.vue';
import DataTable from '../../components/DataTable.vue';
import DefectDetail from '../../components/DefectDetail.vue';
import OrderDetail from '../../components/OrderDetail.vue';
import LevelTag from '../../components/LevelTag.vue';
import {
  events, defectStats, PARTS, applyJudgment, JUDGE_RESULTS, HANDLE_MODES, JUDGE_TEMPLATES, ruleById, ruleByType,
} from '../../mock/defect.js';
import { createOrderFromDefect, orderById, orders } from '../../mock/order.js';
import { INSPECTION_TASKS, TEAMS, statusStyle as taskStatusStyle } from '../../mock/inspection.js';
import { farms } from '../../mock/farm.js';

const route = useRoute();
const router = useRouter();
const tick = ref(0);
const stats = computed(() => { tick.value; return defectStats; });

const STATUSES = ['待派单', '已派单', '执行中', '待验收', '已闭环'];
const OWNERS = ['王磊', '赵鹏', '陈晨', '孙涛', '周敏', '李强', '刘洋', '张伟'];
const GRADE_NBT = { 一般: 'NB/T 10561-2021 A 级', 严重: 'B 级', 危急: 'C 级' };
const GRADE_CES = { 一般: 'T/CES 315-2024 Ⅳ/Ⅲ 级', 严重: 'Ⅱ 级', 危急: 'Ⅰ 级' };

const f = ref({
  farm: route.query.farm || '',
  task: route.query.task || '',
  stage: route.query.stage || '',
  part: '',
  level: route.query.level || '',
  status: '',
  kw: '',
});
const page = ref(1);
const pageSize = 12;

const tasksWithDefects = computed(() => INSPECTION_TASKS.filter((t) => events.some((e) => e.taskId === t.id)));

const filtered = computed(() => {
  tick.value;
  return events.filter((e) => {
    if (e.mergedInto) return false;
    if (f.value.farm && e.farmId !== f.value.farm) return false;
    if (f.value.task && e.taskId !== f.value.task) return false;
    if (f.value.part && e.part !== f.value.part) return false;
    if (f.value.level && e.level !== f.value.level) return false;
    if (f.value.status && e.status !== f.value.status) return false;
    if (f.value.stage === 'pendingJudge' && e.judge) return false;
    if (f.value.stage === 'needOrder' && !(e.judge?.result === '需处理' && !e.orderId)) return false;
    if (f.value.stage === 'judged' && !e.judge) return false;
    if (f.value.kw && !e.turbineCode.toLowerCase().includes(f.value.kw.toLowerCase()) && !e.turbineId.toLowerCase().includes(f.value.kw.toLowerCase())) return false;
    return true;
  }).sort((a, b) => (a.judge ? 1 : 0) - (b.judge ? 1 : 0) || b.foundAt - a.foundAt);
});

watch(f, () => { page.value = 1; }, { deep: true });
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize));

const columns = [
  { key: 'code', title: '缺陷编号', width: 156 },
  { key: 'turbineCode', title: '机位 / 风场', width: 180 },
  { key: 'part', title: '部件', width: 60 },
  { key: 'type', title: '缺陷类型', width: 148 },
  { key: 'level', title: '等级', width: 68 },
  { key: 'pos', title: '位置', width: 160 },
  { key: 'foundAt', title: '发现时间', width: 122 },
  { key: 'judge', title: '判定', width: 88 },
  { key: 'status', title: '状态', width: 82 },
  { key: 'ops', title: '操作', width: 150 },
];

const drawer = ref(false);
const orderDrawer = ref(false);
const current = ref(null);
const currentOrder = ref(null);

/* 抽屉内容由 AppDrawer 渲染：槽内的读取只对「响应式来源」建立依赖，
   直接读 current.judge / current.orderId（数据层的可变普通对象）不会触发更新，
   于是判定、转工单之后抽屉不回显。这里统一走依赖 tick 的派生值。
   current 始终是数据层里的**真实缺陷对象**——判定与转单都要写在它身上，
   换成浅拷贝会让写操作落到副本上，缺陷库侧永远拿不到 orderId。 */
const curView = computed(() => { tick.value; return current.value ? { ...current.value } : null; });
const curJudge = computed(() => { tick.value; return current.value?.judge || null; });
const curOrder = computed(() => {
  tick.value;
  const c = current.value;
  return c ? { id: c.orderId, code: c.orderCode, status: c.orderStatus } : { id: null, code: '', status: '' };
});
const toast = ref('');
let toastTimer = 0;

const draft = ref({ result: '', level: '一般', handleMode: HANDLE_MODES[1], remark: '' });
const orderDraft = ref({ team: TEAMS[0], owner: '王磊', planStart: '', planEnd: '' });

function p2(n) { return String(n).padStart(2, '0'); }
function fmt(d) {
  if (!d) return '—';
  const x = new Date(d);
  return `${p2(x.getMonth() + 1)}-${p2(x.getDate())} ${p2(x.getHours())}:${p2(x.getMinutes())}`;
}
function statusStyle(row) {
  const c = row.overdue ? '#ff4d5e' : { 待派单: '#f59e0b', 已派单: '#1668dc', 执行中: '#7c3aed', 待验收: '#0d9488', 已闭环: '#98a6b7' }[row.status] || '#98a6b7';
  return { color: c, borderColor: c + '55', background: c + '14' };
}
function orderStatusStyle(s) { return taskStatusStyle(s); }
function judgeStyle(r) {
  const c = { 需处理: '#ff4d5e', 持续观察: '#f59e0b', 无需处理: '#0d9488' }[r] || '#98a6b7';
  return { color: c, borderColor: c + '55', background: c + '14' };
}
function deadlineOf(lv) {
  const rule = ruleById[current.value?.ruleId] || ruleByType[current.value?.type];
  return rule?.levels.find((l) => l.level === lv)?.deadline ?? ({ 危急: 7, 严重: 30, 一般: 90 }[lv]);
}
function say(m) {
  toast.value = m;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.value = ''; }, 2800);
}
function open(row, mode = '') {
  current.value = row;
  if (!row.judge) {
    draft.value = { result: '需处理', level: row.level, handleMode: HANDLE_MODES[1], remark: '' };
  }
  if (mode === 'order' && row.judge) initOrderDraft(row);
  drawer.value = true;
}
function initOrderDraft(row) {
  const d0 = new Date();
  const days = row.level === '危急' ? 3 : row.level === '严重' ? 10 : 30;
  orderDraft.value = {
    team: TEAMS[0], owner: '王磊',
    planStart: iso(d0), planEnd: iso(new Date(d0.getTime() + days * 86400000)),
  };
}
function iso(d) { return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; }

/** 第 4 步：提交人工判定 */
function submitJudge() {
  const ev = current.value;
  if (!draft.value.result) return;
  applyJudgment(ev, { ...draft.value, by: 'admin' });
  tick.value++;
  say(draft.value.result === '需处理'
    ? `判定为需处理，缺陷 ${ev.code} 已进入派单池，处理时限 ${deadlineOf(ev.level)} 天`
    : `判定为${draft.value.result}，缺陷 ${ev.code} 已归档并纳入下周期复测清单`);
}

/** 第 6 步：缺陷转维修工单 */
function createOrder() {
  const ev = current.value;
  const o = createOrderFromDefect(ev, { ...orderDraft.value, operator: 'admin' });
  tick.value++;
  say(`工单 ${o.code} 已生成并派发至 ${o.team} / ${o.owner}`);
}

function openOrder(o) { currentOrder.value = o || orderById[current.value?.orderId]; orderDrawer.value = true; }
function backToDefect(d) { orderDrawer.value = false; if (d) open(d); }
function goOrders() { drawer.value = false; router.push('/biz/orders'); }
function reset() {
  f.value = { farm: '', task: '', stage: '', part: '', level: '', status: '', kw: '' };
  router.replace({ query: {} });
}
</script>

<style scoped>
.jd { border-top: 2px solid #eef2f5; margin-top: 16px; padding-top: 14px; }
.jd__head { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
.jd__head h4 { margin: 0; font-size: 13.5px; color: #1f2d3d; }
.jd__head h4::before { content: ''; display: inline-block; width: 3px; height: 12px; border-radius: 2px; background: linear-gradient(180deg, #1668dc, #35c6de); margin-right: 8px; vertical-align: -1px; }
.jd__done { margin-left: auto; font-size: 12px; color: #6b7c93; }
.jd__done b { color: #1f2d3d; }
.jd__tip { margin: 0 0 10px; font-size: 12.5px; color: #6b7c93; line-height: 1.75; }
.jd__opts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 12px; }
.jd__opt {
  text-align: left; padding: 11px 13px; border: 1px solid #e2e9f0; border-radius: 8px;
  background: #fff; cursor: pointer; display: flex; flex-direction: column; gap: 5px; transition: all 0.15s;
}
.jd__opt:hover { border-color: #c4dcf8; }
.jd__opt b { font-size: 13px; }
.jd__opt span { font-size: 11.5px; color: #6b7c93; line-height: 1.6; }
.jd__row { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; margin-bottom: 10px; }
.jd__row label { display: flex; align-items: center; gap: 6px; font-size: 12.5px; color: #6b7c93; }
.jd__row select { height: 30px; border: 1px solid #dce3ec; border-radius: 6px; padding: 0 8px; font-size: 12.5px; background: #fff; color: #1f2d3d; }
.jd__sla { font-size: 12px; color: #6b7c93; }
.jd__sla b { color: #ff4d5e; font-variant-numeric: tabular-nums; }
.jd__remark {
  width: 100%; border: 1px solid #dce3ec; border-radius: 6px; padding: 8px 10px;
  font-size: 12.5px; color: #1f2d3d; outline: none; resize: vertical; line-height: 1.7; font-family: inherit;
}
.jd__remark:focus { border-color: #1668dc; }
.jd__act { display: flex; align-items: center; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
.jd__note { margin-left: auto; font-size: 11.5px; }
.jd__info { margin: 0 0 10px; }
.jd__remarkview { margin: 0; font-size: 12.5px; color: #45566b; line-height: 1.8; background: #f8fafc; padding: 10px 12px; border-radius: 8px; }

.jd__order { margin-top: 14px; padding-top: 12px; border-top: 1px dashed #eef2f5; }
.jd__order-h { font-size: 12.5px; font-weight: 600; color: #1f2d3d; margin-bottom: 10px; }
.jd__order-form { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
.jd__order-form label { display: flex; flex-direction: column; gap: 6px; font-size: 12px; color: #6b7c93; }
.jd__order-form select, .jd__order-form input {
  height: 32px; border: 1px solid #dce3ec; border-radius: 6px; padding: 0 9px;
  font-size: 12.5px; color: #1f2d3d; background: #fff;
}
.jd__ordered { display: flex; align-items: center; gap: 12px; font-size: 12.5px; color: #45566b; }
.jd__ordered b { color: #1f2d3d; }

.toast {
  position: fixed; left: 50%; bottom: 36px; transform: translateX(-50%);
  background: rgba(31, 45, 61, 0.94); color: #fff; font-size: 13px;
  padding: 10px 18px; border-radius: 8px; z-index: 1000; box-shadow: 0 6px 20px rgba(15, 28, 45, 0.25);
}
</style>
