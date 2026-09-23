<template>
  <div v-if="task" class="ex">
    <!-- 闭环流程条：带任务上下文，能直接看出"这条任务卡在第几步" -->
    <FlowBar :task="task" />

    <!-- ① 任务头部 -->
    <AppCard flat>
      <div class="ex__head">
        <div class="ex__head-l">
          <div class="ex__title">
            <b>{{ task.name }}</b>
            <span class="tag" :style="styleOf(status)">{{ statusLabel(status) }}</span>
            <span v-if="task.priority === '重点'" class="tag" style="color:#7c3aed;border-color:#ddd0fb;background:#f3eefe">重点任务</span>
          </div>
          <div class="ex__sub">
            <span class="mono">{{ task.code }}</span>
            <em>·</em>{{ task.farmName }}
            <em>·</em>{{ task.routeName }}
            <em>·</em>{{ task.team }} / {{ task.pilot }}
            <em>·</em><span class="mono">{{ task.start }} ~ {{ task.end }}</span>
          </div>
        </div>
        <div class="ex__head-r">
          <button class="btn" @click="goTasks">返回任务列表</button>
          <button v-if="status === '计划中'" class="btn btn--primary" @click="dispatch">下发任务</button>
          <button
            v-else-if="status === '待执行'"
            class="btn btn--primary" :disabled="!flyable" :title="flyable ? '' : '当前风速超过作业限值，暂不能发起执行'"
            @click="start"
          >发起执行巡检任务</button>
          <button
            v-else-if="status === '执行中'"
            class="btn btn--primary" :disabled="!stats.defects"
            :title="stats.defects ? '' : '尚未上报任何缺陷：请先执飞并上报 AI 检出结果'"
            @click="submit"
          >提交缺陷复核（{{ stats.defects }} 处）</button>
          <button v-else-if="status === '待判定'" class="btn btn--primary" @click="goJudge">
            前往人工判定{{ stats.pendingJudge ? `（剩 ${stats.pendingJudge} 处）` : '' }}
          </button>
          <button v-else-if="status === '已判定'" class="btn btn--primary" @click="goReport">出具巡检报告</button>
          <button v-else class="btn" @click="goReport">查看巡检报告</button>
        </div>
      </div>
      <StatusFlow class="ex__flow" :steps="TASK_STATUS" :status="status" />

      <!-- 下一步引导：当前该做什么、有没有被卡住，一眼能看到 -->
      <div v-if="act" class="ex__next" :class="{ 'ex__next--done': act.kind === 'done', 'ex__next--block': act.disabled }">
        <div class="ex__next-main">
          <span class="ex__next-step">下一步</span>
          <b>{{ act.disabled ? '暂不可继续' : (act.label || '全流程已闭环') }}</b>
          <span class="ex__next-desc">{{ act.disabled ? act.disabledReason : act.desc }}</span>
        </div>
        <button
          v-if="act.label" class="btn btn--sm" :class="{ 'btn--primary': !act.disabled }"
          :disabled="act.disabled" @click="runNext"
        >{{ act.label }}</button>
      </div>
    </AppCard>

    <!-- ② 指标 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">计划机位</div>
          <div class="stat-tile__value">{{ stats.planned }}<em>台</em></div>
          <div class="stat-tile__sub">本批次任务范围</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">已执飞</div>
          <div class="stat-tile__value stat-tile__value--blue">{{ stats.executed }}<em>台</em></div>
          <div class="stat-tile__sub">剩余 {{ remain.length }} 台待执行</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">执行进度</div>
          <div class="stat-tile__value">{{ stats.progress }}<em>%</em></div>
          <div class="stat-tile__sub">架次 {{ stats.sorties }} · {{ (stats.minutes / 60).toFixed(1) }} h</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">采集影像</div>
          <div class="stat-tile__value">{{ stats.photos.toLocaleString() }}</div>
          <div class="stat-tile__sub">可见光 + 红外</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">检出缺陷</div>
          <div class="stat-tile__value stat-tile__value--orange">{{ stats.defects }}</div>
          <div class="stat-tile__sub">危急 {{ stats.byLevel.危急 }} · 严重 {{ stats.byLevel.严重 }}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">待上报</div>
          <div class="stat-tile__value stat-tile__value--red">{{ pending.length }}</div>
          <div class="stat-tile__sub">AI 检出待确认写入缺陷库</div>
        </div>
      </div>
    </AppCard>

    <!-- ③ 检测环境 -->
    <div class="ex__cols">
      <AppCard title="检测环境条件" :extra="`作业日期 ${task.conditions.date}`">
        <template #actions>
          <!-- 风速超限时不能起飞，但必须给出「再要一份报文 / 等作业窗口」的出口，
               否则演示链路会卡死在待执行（真实系统由调度员等待气象窗口） -->
          <button class="btn btn--sm" @click="refreshCond">重新校核作业条件</button>
          <button v-if="!flyable" class="btn btn--sm" @click="waitWindow">等待作业窗口</button>
        </template>
        <dl class="kv kv--3 ex__cond">
          <div><dt>天气</dt><dd>{{ task.conditions.weather }}</dd></div>
          <div><dt>气温</dt><dd class="mono">{{ task.conditions.temp }} ℃</dd></div>
          <div><dt>相对湿度</dt><dd class="mono">{{ task.conditions.humidity }} %</dd></div>
          <div><dt>气压</dt><dd class="mono">{{ task.conditions.pressure }} hPa</dd></div>
          <div><dt>地面风速</dt><dd class="mono">{{ task.conditions.wind }} m/s</dd></div>
          <div><dt>阵风</dt><dd class="mono">{{ task.conditions.gust }} m/s</dd></div>
          <div><dt>风向</dt><dd>{{ task.conditions.windDir }}</dd></div>
          <div><dt>能见度</dt><dd class="mono">{{ task.conditions.visibility }} km</dd></div>
          <div><dt>云底高</dt><dd class="mono">{{ task.conditions.cloudBase }} m</dd></div>
        </dl>
        <div class="ex__limit" :class="{ ok: flyable }">
          <b>{{ flyable ? '满足作业条件' : '不满足作业条件' }}</b>
          <span>T/CES 315-2024 规定动态检测风速 ≤ 8 m/s、禁止雨雪天气作业；当前风速 {{ task.conditions.wind }} m/s，阵风 {{ task.conditions.gust }} m/s。</span>
          <span v-if="task.conditions.source" class="muted">{{ task.conditions.source }}</span>
        </div>
      </AppCard>

      <AppCard title="执飞设备与人员">
        <dl class="kv ex__cond">
          <div><dt>执行设备</dt><dd>{{ task.droneId }} · {{ task.droneModel }}</dd></div>
          <div><dt>任务载荷</dt><dd>{{ task.payload }}</dd></div>
          <div><dt>飞手</dt><dd>{{ task.pilot }}</dd></div>
          <div><dt>执照</dt><dd>{{ task.pilotCert }}</dd></div>
          <div><dt>执照编号</dt><dd class="mono">{{ task.pilotNo }}</dd></div>
          <div><dt>识别模型</dt><dd>{{ task.routeModel }}</dd></div>
          <div><dt>采集距离</dt><dd class="mono">{{ task.conditions.distance }} m</dd></div>
          <div><dt>执行班组</dt><dd>{{ task.team }}</dd></div>
        </dl>
      </AppCard>
    </div>

    <!-- ④ 执行控制 -->
    <AppCard title="执行巡检任务" extra="演示环境：单机执飞为瞬时完成，真实场景单机约 12~18 min">
      <template #actions>
        <button
          v-if="status === '执行中'"
          class="btn btn--sm" :disabled="!remain.length" @click="flyBatch(5)"
        >批量执飞 5 台</button>
        <button
          v-if="status === '执行中'"
          class="btn btn--sm" :disabled="!remain.length" @click="flyBatch(999)"
        >全部执飞（{{ remain.length }} 台）</button>
      </template>

      <div v-if="status === '待执行' || status === '计划中'" class="ex__idle">
        <p v-if="status === '计划中'">
          任务尚未下发。计划已制定但执行班组还没接到任务，点击右上角<b>「下发任务」</b>后任务进入待执行。
        </p>
        <p v-else>
          任务尚未开始执行。点击右上角<b>「发起执行巡检任务」</b>后，系统将按航线模板逐台执飞并回传影像。
        </p>
        <p v-if="!flyable" class="ex__idle-warn">
          当前风速 {{ task.conditions.wind }} m/s 超过作业限值 {{ task.conditions.flyLimit }} m/s，不满足起飞条件。
          可在左侧「检测环境条件」里 <b>重新校核作业条件</b> 或 <b>等待作业窗口</b>。
        </p>
        <p class="muted">计划范围：{{ stats.planned }} 台机位 · {{ task.routeName }} 航线 · 执行班组 {{ task.team }} · 执飞设备 {{ task.droneId }}</p>
      </div>

      <div v-if="status !== '执行中' && status !== '计划中' && status !== '待执行'" class="ex__gate">
        当前任务状态为「{{ statusLabel(status) }}」，执飞采集仅在<b>执行中</b>状态下开放。
        <template v-if="status === '待判定'">
          本批 {{ stats.defects }} 处缺陷已提交复核，请前往
          <span class="link" @click="goJudge">人工判定</span>。
        </template>
        <template v-else>
          检测数据已冻结，可 <span class="link" @click="goReport">查看巡检报告</span>。
        </template>
      </div>

      <template v-else>
        <div class="sec-title">待执飞机位 <em>{{ remain.length }} 台（点击可单机执飞）</em></div>
        <div class="ex__grid">
          <button
            v-for="t in remain" :key="t.id"
            class="ex__slot" :disabled="status !== '执行中'" @click="fly(t)"
            :title="`${t.id} ${t.model}`"
          >
            <b class="mono">{{ t.code }}</b>
            <span>{{ t.model }}</span>
          </button>
          <div v-if="!remain.length" class="ex__done">本批机位已全部执飞完成</div>
        </div>

        <template v-if="session.length">
          <div class="sec-title" style="margin-top:18px">本次会话执飞记录 <em>{{ session.length }} 架次</em></div>
          <table class="lut">
            <thead><tr>
              <th style="width:110px">架次号</th><th style="width:70px">机位</th><th style="width:130px">起飞时间</th>
              <th style="width:80px">时长</th><th style="width:80px">风速</th><th style="width:70px">影像</th>
              <th style="width:90px">检出</th><th>状态</th>
            </tr></thead>
            <tbody>
              <tr v-for="r in session" :key="r.sortie.id">
                <td class="mono">{{ r.sortie.id }}</td>
                <td class="mono">{{ r.sortie.turbineCode }}</td>
                <td class="mono">{{ fmt(r.sortie.at) }}</td>
                <td class="mono">{{ r.sortie.minutes }} min</td>
                <td class="mono">{{ r.sortie.windAtFly }} m/s</td>
                <td class="mono">{{ r.sortie.photos }}</td>
                <td>
                  <span v-if="r.detected.length" class="tag" style="color:#f59e0b;border-color:#f6ddb0;background:#fdf5e6">
                    {{ r.detected.length }} 处
                  </span>
                  <span v-else class="muted">未检出</span>
                </td>
                <td class="muted">影像已回传，AI 识别完成</td>
              </tr>
            </tbody>
          </table>
        </template>
      </template>
    </AppCard>

    <!-- ⑤ 待上报的 AI 检出 -->
    <AppCard
      v-if="pending.length"
      title="AI 检出缺陷 · 待上报"
      :extra="`共 ${pending.length} 处，确认后按任务 ${task.code} 写入缺陷库`"
    >
      <template #actions>
        <button class="btn btn--sm btn--primary" @click="reportAll">全部上报</button>
      </template>
      <div class="ex__detects">
        <div v-for="d in pending" :key="d.img.id" class="ex__detect">
          <DefectThumb
            class="ex__detect-img" :part="d.img.aiPart" :box="d.img.box"
            :label="`${d.type} ${d.conf}`" :level-of="d.level"
            :caption="`${d.img.turbineCode} · ${d.img.device}`"
          />
          <div class="ex__detect-body">
            <div class="ex__detect-head">
              <b>{{ d.type }}</b>
              <LevelTag :level="d.level" />
              <span class="muted mono">{{ d.img.pos }}</span>
            </div>
            <div class="ex__detect-meta">
              识别模型 <span class="mono">{{ d.img.model }}</span>
              · 置信度 <span class="mono">{{ d.conf }}</span>
              · 机位 <span class="mono">{{ d.img.turbineId }}</span>
              <span class="mono"> · {{ fmt(d.img.at) }}</span>
            </div>
            <div class="ex__detect-edit">
              <label>缺陷类型
                <select v-model="d.type">
                  <option v-for="r in rulesOf(d.img.aiPart)" :key="r.id" :value="r.type">{{ r.type }}</option>
                </select>
              </label>
              <label>人工定级
                <select v-model="d.level">
                  <option v-for="l in ['一般','严重','危急']" :key="l" :value="l">{{ l }}</option>
                </select>
              </label>
              <label class="ex__detect-crit">定级口径
                <span>{{ d.criterion }}</span>
              </label>
            </div>
          </div>
          <div class="ex__detect-act">
            <button class="btn btn--sm btn--primary" @click="reportOne(d)">上报到缺陷库</button>
            <button class="btn btn--sm" @click="ignore(d)">忽略（误检）</button>
          </div>
        </div>
      </div>
    </AppCard>

    <!-- ⑥ 本任务已上报缺陷 -->
    <AppCard title="本任务已上报缺陷" :extra="`${stats.defects} 处 · 已判定 ${stats.defectsJudged} 处 · 点击行可查看详情并执行判定`">
      <template #actions>
        <button v-if="stats.pendingJudge" class="btn btn--sm btn--primary" @click="goJudge">
          前往人工判定（剩 {{ stats.pendingJudge }} 处）
        </button>
        <button v-if="stats.orders" class="btn btn--sm" @click="goOrders">查看维修工单（{{ stats.orders }} 张）</button>
      </template>
      <table class="lut lut--click">
        <thead><tr>
          <th style="width:140px">缺陷编号</th><th style="width:70px">机位</th><th style="width:64px">部件</th>
          <th style="width:120px">缺陷类型</th><th style="width:70px">等级</th><th style="width:180px">位置</th>
          <th style="width:118px">发现时间</th><th style="width:90px">判定</th><th>状态 / 工单</th>
        </tr></thead>
        <tbody>
          <tr v-for="e in defects" :key="e.id" @click="gotoEvent(e)">
            <td class="mono">{{ e.code }}</td>
            <td class="mono">{{ e.turbineCode }}</td>
            <td>{{ e.part }}</td>
            <td>{{ e.type }}</td>
            <td><LevelTag :level="e.level" /></td>
            <td class="muted">{{ e.pos }}</td>
            <td class="mono muted">{{ fmt(e.foundAt) }}</td>
            <td>
              <span v-if="e.judge" class="tag" :style="judgeStyle(e.judge.result)">{{ e.judge.result }}</span>
              <span v-else class="tag" style="color:#f59e0b;border-color:#f6ddb0;background:#fdf5e6">待判定</span>
            </td>
            <td>
              <span class="tag" :style="defectStatusStyle(e)">{{ e.status }}</span>
              <span v-if="e.orderCode" class="mono muted" style="margin-left:8px">{{ e.orderCode }}</span>
            </td>
          </tr>
          <tr v-if="!defects.length"><td colspan="9" class="empty-state">本任务尚未上报缺陷</td></tr>
        </tbody>
      </table>
    </AppCard>

    <div v-if="toast" class="toast">{{ toast }}</div>
  </div>

  <div v-else class="page"><AppCard><div class="empty-state">未找到巡检任务</div></AppCard></div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppCard from '../../components/AppCard.vue';
import LevelTag from '../../components/LevelTag.vue';
import DefectThumb from '../../components/DefectThumb.vue';
import StatusFlow from '../../components/StatusFlow.vue';
import FlowBar from '../../components/FlowBar.vue';
import {
  INSPECTION_TASKS, TASK_STATUS, taskById, taskStats, taskDefects, remainingTurbines,
  startTask, dispatchTask, executeTurbine, autoExecute, reportDefect, submitTask, statusStyle,
  archiveTask, taskNextAction, refreshConditions, waitForFlyWindow,
} from '../../mock/inspection.js';
import { taskStatusLabel } from '../../mock/flow.js';
import { DEFECT_RULES } from '../../mock/defect.js';

const route = useRoute();
const router = useRouter();

const tick = ref(0);
const session = ref([]);
const pending = ref([]);
const toast = ref('');
let toastTimer = 0;

const taskId = computed(() => route.query.task || route.params.id || INSPECTION_TASKS.find((t) => t.status === '执行中')?.id || INSPECTION_TASKS[0].id);
const task = computed(() => taskById[taskId.value] || null);
/* 任务状态必须走 computed：task 是数据层的可变对象（非响应式），
   模板若直接读 task.status，Vue 不会把该读取登记为依赖，卡片不会重渲染。
   这里的 computed 依赖 tick，任何写操作后自增 tick 即可驱动整页刷新。 */
const status = computed(() => { tick.value; return task.value ? task.value.status : ''; });
const stats = computed(() => { tick.value; return task.value ? taskStats(task.value) : null; });
const defects = computed(() => { tick.value; return task.value ? taskDefects(task.value) : []; });
const remain = computed(() => { tick.value; return task.value ? remainingTurbines(task.value) : []; });
const flyable = computed(() => { tick.value; return task.value ? task.value.conditions.wind <= task.value.conditions.flyLimit : false; });
/* 下一步动作统一由数据层给出，页面不再自己拼状态判断 */
const act = computed(() => { tick.value; return task.value ? taskNextAction(task.value) : null; });

/** 状态显示名：界面说「待下发」而不是数据层的「计划中」 */
function statusLabel(s) { return taskStatusLabel(s); }

function bump() { tick.value++; }
function say(m) {
  toast.value = m;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.value = ''; }, 2600);
}
function styleOf(s) { return statusStyle(s); }
function p2(n) { return String(n).padStart(2, '0'); }
function fmt(d) {
  const x = new Date(d);
  return `${p2(x.getMonth() + 1)}-${p2(x.getDate())} ${p2(x.getHours())}:${p2(x.getMinutes())}`;
}
function rulesOf(part) { return DEFECT_RULES.filter((r) => r.part === part || r.part === task.value?.part); }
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

/** 计划中 → 待执行 */
function dispatch() {
  dispatchTask(task.value);
  bump();
  say(`任务 ${task.value.code} 已下发，可发起执行巡检任务`);
}

/** 发起执行 */
function start() {
  if (!flyable.value) { say('当前风速超过作业限值 8 m/s，暂不能发起执行；可先「重新校核作业条件」或「等待作业窗口」'); return; }
  startTask(task.value);
  bump();
  say(`任务 ${task.value.code} 已发起执行，可开始执飞采集`);
}

/** 重新校核作业条件（再取一份现场气象报文） */
function refreshCond() {
  const c = refreshConditions(task.value);
  bump();
  say(c.wind <= c.flyLimit
    ? `作业条件已刷新：风速 ${c.wind} m/s，满足起飞条件`
    : `作业条件已刷新：风速 ${c.wind} m/s，仍超过限值 ${c.flyLimit} m/s，可继续等待作业窗口`);
}

/** 等待下一个满足起飞条件的作业窗口 */
function waitWindow() {
  const c = waitForFlyWindow(task.value);
  bump();
  say(c.wind <= c.flyLimit
    ? `已等到作业窗口：风速回落至 ${c.wind} m/s，可以发起执行`
    : `暂未等到合适窗口（当前 ${c.wind} m/s），请稍后重试`);
}

/** 单机执飞 */
function fly(turbine) {
  if (!flyable.value) { say('当前风速超过作业限值，暂停执飞；可在左侧「检测环境条件」等待作业窗口'); return; }
  const r = executeTurbine(task.value, turbine);
  session.value.unshift(r);
  for (const img of r.detected) {
    pending.value.push({
      img,
      type: img.aiType,
      level: img.level,
      criterion: img.criterion,
      conf: img.aiConf != null ? img.aiConf.toFixed(3) : '—',
    });
  }
  bump();
  say(`${turbine.code} 执飞完成，采集 ${r.sortie.photos} 张影像，AI 检出 ${r.detected.length} 处疑似缺陷`);
}

/** 批量执飞 */
function flyBatch(n) {
  if (!flyable.value) { say('当前风速超过作业限值，暂停执飞；可在左侧「检测环境条件」等待作业窗口'); return; }
  const list = autoExecute(task.value, n);
  for (const r of list) {
    session.value.unshift(r);
    for (const img of r.detected) {
      pending.value.push({ img, type: img.aiType, level: img.level, criterion: img.criterion, conf: img.aiConf != null ? img.aiConf.toFixed(3) : '—' });
    }
  }
  bump();
  const n2 = list.reduce((s, x) => s + x.detected.length, 0);
  say(`批量执飞 ${list.length} 台完成，AI 检出 ${n2} 处疑似缺陷`);
}

/** 上报缺陷 */
function reportOne(d) {
  const ev = reportDefect(task.value, d.img, { type: d.type, level: d.level });
  pending.value = pending.value.filter((x) => x !== d);
  bump();
  say(`缺陷 ${ev.code} 已上报，等级 ${ev.level}`);
}
function reportAll() {
  let n = 0;
  for (const d of [...pending.value]) { reportDefect(task.value, d.img, { type: d.type, level: d.level }); n++; }
  pending.value = [];
  bump();
  say(`已上报 ${n} 处缺陷到缺陷库，下一步：提交缺陷复核 → 人工判定`);
}
function ignore(d) {
  d.img.auditStatus = '已驳回';
  d.img.rejectReason = '现场复核判定为误检（反光/阴影）';
  pending.value = pending.value.filter((x) => x !== d);
  bump();
  say('已标记为误检并归档');
}

/** 提交复核 → 待判定 */
function submit() {
  if (!stats.value.defects) { say('尚未上报任何缺陷，请先执飞并上报 AI 检出结果'); return; }
  submitTask(task.value);
  bump();
  say(`任务 ${task.value.code} 已提交缺陷复核，请前往「缺陷事件」执行人工判定`);
}

/** 执行「下一步」按钮（口径来自 taskNextAction） */
function runNext() {
  const a = act.value;
  if (!a || a.disabled) return;
  if (a.kind === 'dispatch') dispatch();
  else if (a.kind === 'start') start();
  else if (a.kind === 'submit') submit();
  else if (a.kind === 'judge') goJudge();
  else if (a.kind === 'report') goReport();
  else if (a.kind === 'archive') { archiveNow(); }
}

function archiveNow() {
  archiveTask(task.value);
  bump();
  say(`任务 ${task.value.code} 报告已归档`);
}

function goTasks() { router.push('/check/tasks'); }
function goReport() { router.push({ path: '/check/report', query: { task: task.value.id } }); }
function goJudge() { router.push({ path: '/diz/events', query: { task: task.value.id, stage: 'pendingJudge' } }); }
function goOrders() { router.push({ path: '/biz/orders', query: { task: task.value.id } }); }
/** 从执行工作台直接下钻到某条缺陷：缺陷详情抽屉里就能完成人工判定与转工单 */
function gotoEvent(e) { router.push({ path: '/diz/events', query: { task: task.value.id, event: e.id } }); }

watch(() => route.query.task, () => { session.value = []; pending.value = []; });
</script>

<style scoped>
.ex { display: flex; flex-direction: column; gap: 14px; }
.ex__head { display: flex; align-items: flex-start; gap: 16px; padding-bottom: 14px; }
.ex__head-l { min-width: 0; }
.ex__head-r { margin-left: auto; display: flex; gap: 8px; flex: none; }
.ex__title { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.ex__title b { font-size: 16px; color: #1f2d3d; }
.ex__sub { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 6px; font-size: 12.5px; color: #6b7c93; }
.ex__sub em { font-style: normal; color: #d6e0ea; }
.ex__flow { padding-top: 12px; border-top: 1px dashed #eef2f5; }

/* 下一步引导条 */
.ex__next {
  display: flex; align-items: center; gap: 14px; margin-top: 12px;
  background: #eaf2fd; border: 1px solid #c4dcf8; border-radius: 10px; padding: 10px 14px;
}
.ex__next--done { background: #f2f5f8; border-color: #dfe6ee; }
.ex__next--block { background: #fdf5e6; border-color: #f6ddb0; }
.ex__next-main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.ex__next-step {
  font-size: 11px; color: #1668dc; background: #fff; border: 1px solid #c4dcf8;
  border-radius: 8px; padding: 0 6px; line-height: 16px; flex: none;
}
.ex__next--block .ex__next-step { color: #b4771a; border-color: #f6ddb0; }
.ex__next--done .ex__next-step { color: #6b7c93; border-color: #dfe6ee; }
.ex__next-main b { font-size: 13px; color: #1f2d3d; }
.ex__next-desc { font-size: 12px; color: #6b7c93; }
.ex__gate {
  background: #f8fafc; border-radius: 8px; padding: 12px 14px; font-size: 12.5px;
  color: #45566b; line-height: 1.8;
}
.ex__idle-warn { color: #b4771a !important; }
.lut--click tbody tr { cursor: pointer; }
.lut--click tbody tr:hover { background: #f7fafd; }

.ex__cols { display: flex; gap: 14px; align-items: flex-start; }
.ex__cols > * { flex: 1; min-width: 0; }
.ex__cond { margin-bottom: 10px; }
.ex__limit {
  display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; border-radius: 8px;
  background: #fdf5e6; border: 1px solid #f6ddb0;
}
.ex__limit.ok { background: #eaf7f0; border-color: #bfe5cf; }
.ex__limit b { font-size: 12.5px; color: #b4771a; }
.ex__limit.ok b { color: #15803d; }
.ex__limit span { font-size: 12px; color: #6b7c93; line-height: 1.7; }

.ex__idle { padding: 20px; background: #f8fafc; border-radius: 8px; font-size: 13px; color: #45566b; line-height: 1.9; }
.ex__idle p { margin: 0 0 6px; }
.ex__idle p.muted { color: #98a6b7; font-size: 12.5px; }

.ex__grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 8px; max-height: 268px; overflow-y: auto; padding: 2px; }
.ex__slot {
  display: flex; flex-direction: column; gap: 2px; align-items: flex-start;
  padding: 8px 10px; border: 1px solid #e2e9f0; border-radius: 7px; background: #fff;
  cursor: pointer; text-align: left; transition: all 0.15s;
}
.ex__slot:hover:not(:disabled) { border-color: #1668dc; background: #f7fbff; }
.ex__slot:disabled { opacity: 0.5; cursor: not-allowed; }
.ex__slot b { font-size: 12.5px; color: #1f2d3d; }
.ex__slot span { font-size: 11px; color: #98a6b7; }
.ex__done { grid-column: 1 / -1; text-align: center; color: #16a34a; font-size: 12.5px; padding: 24px 0; }

.ex__detects { display: flex; flex-direction: column; gap: 12px; }
.ex__detect {
  display: flex; gap: 14px; padding: 12px; border: 1px solid #e9eff5; border-radius: 10px; background: #fcfdfe;
}
.ex__detect-img { width: 210px; flex: none; border-radius: 7px; overflow: hidden; border: 1px solid #eef2f5; }
.ex__detect-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
.ex__detect-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ex__detect-head b { font-size: 13.5px; color: #1f2d3d; }
.ex__detect-head .muted { font-size: 12px; }
.ex__detect-meta { font-size: 12px; color: #6b7c93; }
.ex__detect-edit { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
.ex__detect-edit label { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #6b7c93; }
.ex__detect-edit select { height: 28px; border: 1px solid #dce3ec; border-radius: 6px; padding: 0 8px; font-size: 12px; background: #fff; color: #1f2d3d; }
.ex__detect-crit { flex: 1; min-width: 200px; }
.ex__detect-crit span { color: #45566b; }
.ex__detect-act { display: flex; flex-direction: column; gap: 8px; flex: none; justify-content: center; }

.lut { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.lut th { text-align: left; padding: 9px 10px; background: #f7f9fb; color: #6b7c93; font-weight: 500; border-bottom: 1px solid #eef2f5; }
.lut td { padding: 9px 10px; border-bottom: 1px solid #f2f5f8; color: #45566b; }
.lut tbody tr:hover { background: #fafcfe; }
.mono { font-variant-numeric: tabular-nums; }
.toast {
  position: fixed; left: 50%; bottom: 36px; transform: translateX(-50%);
  background: rgba(31, 45, 61, 0.94); color: #fff; font-size: 13px;
  padding: 10px 18px; border-radius: 8px; z-index: 1000; box-shadow: 0 6px 20px rgba(15, 28, 45, 0.25);
}
@media (max-width: 1300px) { .ex__cols { flex-direction: column; } }
</style>
