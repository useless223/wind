/**
 * 巡检闭环 · 单一真源
 *
 * 为什么单独抽一个模块：
 * 原来「一条闭环」被拆在 巡检管理 / 缺陷管理 / 检修作业 三个一级菜单、十几个页面里，
 * 每个页面只讲自己那一段，用户不知道"我现在该干什么、下一步点哪"，只能靠猜。
 * 这里把八步闭环、每步的实时积压口径、以及"最该处理的那一条"的深链收敛到一处，
 * 由 <FlowBar>（全站流程条）与 /check/flow（闭环总览）统一消费，
 * 避免各页各写一套引导、口径互相打架。
 *
 * ⚠️ 所有指标必须是「函数」而不是模块装载时的常量：
 *    数据层是可变的普通对象，快照式统计在用户点完一步后不会更新。
 *    （这正是之前工单看板"新建工单后数字不动"的根因。）
 */
import {
  INSPECTION_PLANS, INSPECTION_TASKS, taskStats, isFlyable,
} from './inspection.js';
import { events, pendingAudit } from './defect.js';
import { orders } from './order.js';

/* =========================================================================
 * 一、状态显示名：数据层保留细状态，界面只说人话
 * ======================================================================= */

/**
 * 任务状态的界面显示名。
 * 数据层的值不动（探针、状态机、跨表引用都依赖原值），
 * 只在渲染时翻译：把「计划中」显示为「待下发」——
 * 否则菜单里的「巡检计划」和任务状态「计划中」混在一起，
 * 用户会以为是同一件事，也分不清"计划下发"和"任务下发"两步的区别。
 */
export const TASK_STATUS_LABEL = {
  计划中: '待下发',
  待执行: '待执行',
  执行中: '执行中',
  待判定: '待判定',
  已判定: '已判定',
  已完成: '已出报告',
  已归档: '已归档',
};

export function taskStatusLabel(status) {
  return TASK_STATUS_LABEL[status] || status || '—';
}

/** 任务状态 → 八步闭环中的步骤 key（流程条据此高亮"这条任务走到哪了"） */
export const STATUS_STEP = {
  计划中: 'dispatch',
  待执行: 'start',
  执行中: 'collect',
  待判定: 'judge',
  已判定: 'report',
  已完成: 'report',
  已归档: 'close',
};

export function stepKeyOfTask(task) {
  return task ? STATUS_STEP[task.status] || 'plan' : 'plan';
}

/* =========================================================================
 * 二、八步闭环定义
 * ======================================================================= */

/**
 * 步骤静态定义：序号 / 名称 / 一句话说清"这一步在干什么、为什么需要它"。
 * how 字段是给使用指南用的操作口述，用户照着点就能走完。
 */
export const FLOW_STEPS = [
  {
    key: 'plan', no: 1, name: '制定计划', short: '计划', icon: '📋',
    entry: { path: '/check/plans', label: '巡检计划' },
    goal: '定下这一轮「检哪些机位、用哪条航线、谁来飞、什么时候飞」。',
    how: '进「巡检计划」→ 右上角「＋ 新建巡检计划」→ 选受检风场、航线模板、执行期与班组 → 保存。',
  },
  {
    key: 'dispatch', no: 2, name: '下发任务', short: '下发', icon: '📤',
    entry: { path: '/check/execute', label: '执行工作台' },
    goal: '把计划拆成一条条可执行的巡检任务，通知到班组。',
    how: '在「巡检计划」里对目标计划点「下发任务」，会直接生成一条待执行任务；若任务已在列表里但状态是「待下发」，进「执行工作台」点「下发任务」即可。',
  },
  {
    key: 'start', no: 3, name: '发起执行', short: '起飞', icon: '🛫',
    entry: { path: '/check/execute', label: '执行工作台' },
    goal: '开飞前校核现场作业条件与飞手资质，确认可以起飞。',
    how: '进「执行工作台」→ 确认环境条件卡片里风速未超 8 m/s（T/CES 315-2024）→ 点「发起执行巡检任务」。风速超限时点「等待作业窗口」等下一个适飞窗口。',
  },
  {
    key: 'collect', no: 4, name: '执飞采集', short: '采集', icon: '📷',
    entry: { path: '/check/execute', label: '执行工作台' },
    goal: '无人机按航线飞完机位、采集影像，AI 识别后把疑似缺陷上报成缺陷事件。',
    how: '在工作台里逐台点「执飞」，或点「全部执飞」→ 对 AI 识别出的疑似缺陷点「上报」→ 全部机位完成后点「提交缺陷复核」。影像也可在「数据审核」里逐张确认。',
  },
  {
    key: 'judge', no: 5, name: '人工判定', short: '判定', icon: '🔍',
    entry: { path: '/diz/events', label: '缺陷事件' },
    goal: '逐条给出人工处理意见（需处理 / 持续观察 / 无需处理），这是报告的前置门槛。',
    how: '进「缺陷事件」→ 用「待判定」筛选或直接点任务上的判定进度卡 → 打开缺陷详情 → 选结论并「提交判定结论」。全部判定完，任务自动推进到「已判定」。',
  },
  {
    key: 'report', no: 6, name: '出具报告', short: '报告', icon: '📄',
    entry: { path: '/check/report', label: '巡检报告' },
    goal: '把本次检测数据、缺陷统计与处理意见汇总成正式报告。',
    how: '进「巡检报告」→ 左上角选任务（只有人工判定已完成的才可选）→ 核对章节与图表 → 点「出具巡检报告」；需要留档就点「下载 Word 版本」。',
  },
  {
    key: 'order', no: 7, name: '工单指派', short: '派工', icon: '🧾',
    entry: { path: '/biz/orders', label: '工单列表' },
    goal: '把判定为「需处理」的缺陷转成维修工单，指定班组、负责人与工期。',
    how: '在「缺陷事件」里筛「待派单」→ 打开缺陷详情 → 点「生成维修工单并派发」→ 选班组 / 负责人 / 计划工期 → 确认。生成的工单会出现在「工单列表」。',
  },
  {
    key: 'close', no: 8, name: '维修闭环', short: '闭环', icon: '✅',
    entry: { path: '/biz/orders', label: '工单列表' },
    goal: '现场维修 → 验收 → 关闭工单，并把巡检任务归档，一轮闭环结束。',
    how: '进「工单列表」→ 打开工单 → 依次「开始维修」→「完成维修」→「验收通过」→ 工单闭环；回到「巡检报告」把已完成的任务「报告归档」。',
  },
];

export const FLOW_STEP_MAP = Object.fromEntries(FLOW_STEPS.map((s) => [s.key, s]));

/* =========================================================================
 * 三、实时口径：每一步现在积压了多少
 * ======================================================================= */

/** 取"最该先处理"的一条：欠得最久（start / createdAt 最早）的排前面 */
function oldest(arr, pick = (x) => x.start || x.createdAt || x.foundAt) {
  if (!arr.length) return null;
  return arr.slice().sort((a, b) => new Date(pick(a)) - new Date(pick(b)))[0];
}

/** 任务深链：直接落到执行工作台（带任务上下文） */
const toExec = (t) => ({ path: '/check/execute', query: { task: t.id } });

function stepPlan() {
  const plans = INSPECTION_PLANS;
  const pending = plans.filter((p) => !(p.taskIds && p.taskIds.length));
  const s = FLOW_STEP_MAP.plan;
  return {
    ...s,
    pending: pending.length,
    pendingUnit: '份计划未生成任务',
    total: plans.length,
    done: plans.length - pending.length,
    doneUnit: `共 ${plans.length} 份计划`,
    hint: pending.length
      ? '有新计划还没生成任务，先把它下发出去。'
      : '计划都已生成任务，如需新一轮巡检可再新建。',
    primary: pending.length
      ? { label: '去下发这批计划', to: { path: '/check/plans' } }
      : { label: '新建巡检计划', to: { path: '/check/plans' } },
  };
}

function stepDispatch() {
  const pool = INSPECTION_TASKS.filter((t) => t.status === '计划中');
  const first = oldest(pool);
  const s = FLOW_STEP_MAP.dispatch;
  return {
    ...s,
    pending: pool.length,
    pendingUnit: '条任务待下发',
    done: INSPECTION_TASKS.length - pool.length,
    doneUnit: `共 ${INSPECTION_TASKS.length} 条任务`,
    hint: first
      ? `最该处理：${first.code}（${first.farmName}）—— 已随计划生成，还没下发到班组。`
      : '没有待下发的任务，这一步已清空。',
    primary: first
      ? { label: `下发 ${first.code}`, to: toExec(first) }
      : { label: '去看任务列表', to: { path: '/check/tasks' } },
  };
}

function stepStart() {
  const pool = INSPECTION_TASKS.filter((t) => t.status === '待执行');
  const ready = pool.filter((t) => t.conditions && isFlyable(t));
  const blocked = pool.length - ready.length;
  const first = oldest(ready.length ? ready : pool);
  const s = FLOW_STEP_MAP.start;
  return {
    ...s,
    pending: pool.length,
    pendingUnit: '条任务待发起',
    done: INSPECTION_TASKS.length - pool.length,
    doneUnit: `共 ${INSPECTION_TASKS.length} 条任务`,
    hint: !pool.length
      ? '没有待发起的任务。'
      : blocked
        ? `其中 ${blocked} 条现场风速超过 8 m/s 作业限值，进工作台点「等待作业窗口」即可等下一个适飞窗口。`
        : `最该处理：${first.code}（${first.farmName}）—— 作业条件已校核，可发起执行。`,
    primary: first
      ? { label: `发起 ${first.code}`, to: toExec(first) }
      : { label: '去看任务列表', to: { path: '/check/tasks' } },
  };
}

function stepCollect() {
  const pool = INSPECTION_TASKS.filter((t) => t.status === '执行中');
  const audit = pendingAudit().length;
  /* 优先挑"已经飞完机位、只差提交复核"的，离终点最近 */
  const first = oldest(
    pool.slice().sort((a, b) => {
      const ra = taskStats(a).planned - taskStats(a).executed;
      const rb = taskStats(b).planned - taskStats(b).executed;
      return ra - rb;
    }),
  );
  const st = first ? taskStats(first) : null;
  const s = FLOW_STEP_MAP.collect;
  return {
    ...s,
    pending: pool.length,
    pendingUnit: '条任务在执行中',
    sub: audit ? `另有 ${audit} 张影像待数据审核` : '影像均已审核',
    done: INSPECTION_TASKS.length - pool.length,
    doneUnit: `共 ${INSPECTION_TASKS.length} 条任务`,
    hint: st
      ? `最该处理：${first.code} —— 已执飞 ${st.executed}/${st.planned} 台，已上报 ${st.defects} 处缺陷。`
      : '没有正在执行的任务。',
    primary: first
      ? { label: `执飞 ${first.code}`, to: toExec(first) }
      : { label: '去看任务列表', to: { path: '/check/tasks' } },
    more: audit ? [{ label: `数据审核（${audit} 张待确认）`, to: { path: '/diz/audit' } }] : [],
  };
}

function stepJudge() {
  const pendEvents = events.filter((e) => e.taskId && !e.judge && !e.mergedInto);
  const judgeTasks = INSPECTION_TASKS.filter((t) => t.status === '待判定');
  /* 挑待判定缺陷最少的任务，避免演示时要点几十次 */
  const first = judgeTasks
    .slice()
    .sort((a, b) => taskStats(a).pendingJudge - taskStats(b).pendingJudge)[0] || null;
  const s = FLOW_STEP_MAP.judge;
  return {
    ...s,
    pending: pendEvents.length,
    pendingUnit: '处缺陷待判定',
    sub: judgeTasks.length ? `涉及 ${judgeTasks.length} 条巡检任务` : '暂无待判定任务',
    done: events.filter((e) => e.judge && !e.mergedInto).length,
    doneUnit: `共 ${events.filter((e) => !e.mergedInto).length} 处缺陷`,
    hint: first
      ? `最该处理：${first.code} —— 还剩 ${taskStats(first).pendingJudge} 处未给处理意见。`
      : '所有缺陷都已给出人工意见。',
    primary: first
      ? {
        label: `判定 ${first.code}（剩 ${taskStats(first).pendingJudge} 处）`,
        to: { path: '/diz/events', query: { task: first.id, stage: 'pendingJudge' } },
      }
      : { label: '浏览缺陷事件', to: { path: '/diz/events' } },
    more: [{ label: '全部待判定缺陷', to: { path: '/diz/events', query: { stage: 'pendingJudge' } } }],
  };
}

function stepReport() {
  const pool = INSPECTION_TASKS.filter((t) => t.status === '已判定');
  const doneTasks = INSPECTION_TASKS.filter((t) => ['已完成', '已归档'].includes(t.status));
  const first = pool
    .slice()
    .sort((a, b) => taskStats(b).defects - taskStats(a).defects || new Date(b.start) - new Date(a.start))[0] || null;
  const s = FLOW_STEP_MAP.report;
  return {
    ...s,
    pending: pool.length,
    pendingUnit: '份报告待出具',
    sub: `${doneTasks.length} 条任务已出报告`,
    done: doneTasks.length,
    doneUnit: `共 ${INSPECTION_TASKS.length} 条任务`,
    hint: first
      ? `最该处理：${first.code}（${first.farmName}）—— 人工判定已完成，样本 ${taskStats(first).defects} 处，可出具报告。`
      : '没有等待出具报告的任务。报告必须先完成人工判定才会放行。',
    primary: first
      ? { label: `出具 ${first.code} 报告`, to: { path: '/check/report', query: { task: first.id } } }
      : { label: '查看巡检报告', to: { path: '/check/report' } },
  };
}

function stepOrder() {
  const pool = events.filter((e) => e.judge?.result === '需处理' && !e.orderId && !e.mergedInto);
  const first = pool
    .slice()
    .sort((a, b) => {
      const rank = { 危急: 0, 严重: 1, 一般: 2 };
      return (rank[a.level] ?? 9) - (rank[b.level] ?? 9) || new Date(a.foundAt) - new Date(b.foundAt);
    })[0] || null;
  const closed = orders.filter((o) => o.status === '已闭环').length;
  const s = FLOW_STEP_MAP.order;
  return {
    ...s,
    pending: pool.length,
    pendingUnit: '处缺陷待派工',
    sub: `累计已生成 ${orders.length} 张维修工单`,
    done: orders.length,
    doneUnit: `累计 ${orders.length} 张工单`,
    hint: first
      ? `最该处理：${first.code}（${first.level}级 · ${first.turbineCode}）—— 已判定需处理，还没生成工单。`
      : '所有判定为需处理的缺陷都已派工。',
    primary: first
      ? {
        label: `派工 ${first.code}`,
        to: { path: '/diz/events', query: { task: first.taskId || undefined, stage: 'needOrder' } },
      }
      : { label: '去工单列表', to: { path: '/biz/orders' } },
    more: [{ label: `工单列表（已闭环 ${closed} 张）`, to: { path: '/biz/orders' } }],
  };
}

function stepClose() {
  const open = orders.filter((o) => o.status !== '已闭环');
  const toArchive = INSPECTION_TASKS.filter((t) => t.status === '已完成');
  const first = oldest(open, (o) => o.createdAt);
  const overdue = open.filter((o) => o.overdue).length;
  const s = FLOW_STEP_MAP.close;
  return {
    ...s,
    pending: open.length,
    pendingUnit: '张工单未闭环',
    sub: overdue ? `其中 ${overdue} 张已逾期` : '暂无逾期工单',
    done: orders.length - open.length,
    doneUnit: `共 ${orders.length} 张工单`,
    hint: first
      ? `最该处理：${first.code} —— 当前「${first.status}」${first.overdue ? '，已逾期' : ''}。`
      : toArchive.length
        ? `工单已全部闭环，还有 ${toArchive.length} 份报告待归档。`
        : '全部闭环完成。',
    primary: first
      ? { label: `处理 ${first.code}`, to: { path: '/biz/orders', query: { order: first.id } } }
      : toArchive.length
        ? { label: `归档 ${toArchive[0].code} 报告`, to: { path: '/check/report', query: { task: toArchive[0].id } } }
        : { label: '查看工单列表', to: { path: '/biz/orders' } },
    more: toArchive.length
      ? [{ label: `待归档报告 ${toArchive.length} 份`, to: { path: '/check/report', query: { task: toArchive[0].id } } }]
      : [],
  };
}

const BUILDERS = {
  plan: stepPlan,
  dispatch: stepDispatch,
  start: stepStart,
  collect: stepCollect,
  judge: stepJudge,
  report: stepReport,
  order: stepOrder,
  close: stepClose,
};

/** 八步看板：每一步的实时积压 + 深链。视图每渲染一次重算一次。 */
export function flowBoard() {
  return FLOW_STEPS.map((s) => BUILDERS[s.key]());
}

/**
 * 「现在最该做的一件事」：在所有有积压的环节里，取闭环顺序最靠前的那一步。
 * 之所以按顺序取而不是取积压最多的——闭环是有前置依赖的：
 * 后面的步骤再多积压，也得等前面的先推进（比如判定没做完，报告再多也出不来）。
 */
export function nextBestAction() {
  const board = flowBoard();
  const hit = board.find((s) => s.pending > 0);
  return hit || null;
}

/** 闭环整体进度：以巡检任务为主线统计 */
export function flowProgress() {
  const total = INSPECTION_TASKS.length || 1;
  const archived = INSPECTION_TASKS.filter((t) => t.status === '已归档').length;
  const reported = INSPECTION_TASKS.filter((t) => ['已完成', '已归档'].includes(t.status)).length;
  const openTasks = INSPECTION_TASKS.filter((t) => t.status !== '已归档');
  const openOrders = orders.filter((o) => o.status !== '已闭环').length;
  return {
    total: INSPECTION_TASKS.length,
    archived,
    reported,
    openTasks: openTasks.length,
    openOrders,
    archiveRate: Math.round((archived / total) * 1000) / 10,
    reportRate: Math.round((reported / total) * 1000) / 10,
    steps: FLOW_STEPS.length,
  };
}

/**
 * 某条巡检任务在闭环里的当前位置（供流程条在"带任务上下文"的页面高亮）。
 * 比单纯用状态映射更细：同样是「执行中」，没执飞完 vs 飞完待提交，用户处境不同。
 */
export function stepKeyOfTaskDetailed(task) {
  if (!task) return null;
  if (task.status === '执行中') {
    const st = taskStats(task);
    return st.executed >= st.planned ? 'judge' : 'collect';
  }
  if (task.status === '已判定') {
    return task.reportNo ? 'close' : 'report';
  }
  if (task.status === '待判定') {
    return taskStats(task).pendingJudge ? 'judge' : 'report';
  }
  return STATUS_STEP[task.status] || null;
}
