/**
 * 闭环口径探针
 *
 * 守护对象：mock/flow.js 给出的八步积压数与"最该处理的那一条"。
 *
 * 为什么必须有这个探针：
 * 流程条与闭环总览页的每一个数字、每一个"立即前往"落点，都是用户判断
 * "我现在该干什么"的唯一依据。一旦某个环节的 pending 口径与数据层脱节
 * （比如把已合并的重复缺陷也算进待判定、或把已闭环工单算进未闭环），
 * 用户点进去就会发现列表是空的 —— 引导直接失效，而且很难肉眼发现。
 *
 * 运行：node .probe/flow.mjs
 */
import {
  FLOW_STEPS, flowBoard, nextBestAction, flowProgress,
  TASK_STATUS_LABEL, stepKeyOfTask, stepKeyOfTaskDetailed,
} from '../src/mock/flow.js';
import { INSPECTION_TASKS, INSPECTION_PLANS, TASK_STATUS, taskStats } from '../src/mock/inspection.js';
import { events } from '../src/mock/defect.js';
import { orders } from '../src/mock/order.js';

let pass = 0;
let fail = 0;
function ok(cond, name, extra = '') {
  if (cond) pass++;
  else { fail++; console.log(`  ✗ ${name}${extra ? ' —— ' + extra : ''}`); }
}

const board = flowBoard();
const byKey = Object.fromEntries(board.map((s) => [s.key, s]));

/* ---------- ① 结构完整性 ---------- */
ok(FLOW_STEPS.length === 8, '闭环为八步', `实际 ${FLOW_STEPS.length}`);
ok(FLOW_STEPS.every((s, i) => s.no === i + 1), '步骤序号连续 1..8');
ok(board.length === 8, 'flowBoard 返回八项');
ok(board.every((s, i) => s.key === FLOW_STEPS[i].key), 'flowBoard 顺序与定义一致');
ok(board.every((s) => typeof s.pending === 'number' && s.pending >= 0), '每步 pending 为非负数字');
ok(board.every((s) => s.pendingUnit && s.hint && s.goal && s.how), '每步都有积压口径 / 提示 / 说明 / 操作指引');
ok(board.every((s) => s.entry && s.entry.path), '每步都有入口页面');

/* ---------- ② 每个落点都必须指向真实存在的对象 ---------- */
function targetValid(to) {
  if (!to || !to.path) return '缺少 path';
  const q = to.query || {};
  if (q.task && !INSPECTION_TASKS.some((t) => t.id === q.task)) return `任务 ${q.task} 不存在`;
  if (q.order && !orders.some((o) => o.id === q.order || o.code === q.order)) return `工单 ${q.order} 不存在`;
  return '';
}
for (const s of board) {
  ok(!targetValid(s.primary?.to), `第 ${s.no} 步主按钮落点有效`, targetValid(s.primary?.to));
  for (const m of (s.more || [])) {
    ok(!targetValid(m.to), `第 ${s.no} 步副入口「${m.label}」落点有效`, targetValid(m.to));
  }
}

/* ---------- ③ 每步积压数必须与数据层直接统计一致 ---------- */
const expect = {
  plan: () => INSPECTION_PLANS.filter((p) => !(p.taskIds && p.taskIds.length)).length,
  dispatch: () => INSPECTION_TASKS.filter((t) => t.status === '计划中').length,
  start: () => INSPECTION_TASKS.filter((t) => t.status === '待执行').length,
  collect: () => INSPECTION_TASKS.filter((t) => t.status === '执行中').length,
  judge: () => events.filter((e) => e.taskId && !e.judge && !e.mergedInto).length,
  report: () => INSPECTION_TASKS.filter((t) => t.status === '已判定').length,
  order: () => events.filter((e) => e.judge?.result === '需处理' && !e.orderId && !e.mergedInto).length,
  close: () => orders.filter((o) => o.status !== '已闭环').length,
};
for (const [key, fn] of Object.entries(expect)) {
  ok(byKey[key].pending === fn(), `第 ${byKey[key].no} 步「${byKey[key].name}」积压数与数据层一致`,
    `flow=${byKey[key].pending} data=${fn()}`);
}

/* ---------- ④ 主按钮必须名副其实：点进去真的有事可做 ---------- */
{
  const s = byKey.dispatch;
  if (s.pending > 0) {
    const t = INSPECTION_TASKS.find((x) => x.id === s.primary.to.query.task);
    ok(!!t, '第 2 步主按钮指向的任务存在');
    ok(t && t.status === '计划中', '第 2 步主按钮指向的任务确实是「计划中」', t && t.status);
  }
}
{
  const s = byKey.start;
  if (s.pending > 0 && s.primary.to.query.task) {
    const t = INSPECTION_TASKS.find((x) => x.id === s.primary.to.query.task);
    ok(t && t.status === '待执行', '第 3 步主按钮指向的任务确实是「待执行」', t && t.status);
  }
}
{
  const s = byKey.collect;
  if (s.pending > 0) {
    const t = INSPECTION_TASKS.find((x) => x.id === s.primary.to.query.task);
    ok(t && t.status === '执行中', '第 4 步主按钮指向的任务确实是「执行中」', t && t.status);
  }
}
{
  const s = byKey.judge;
  if (s.pending > 0) {
    const t = INSPECTION_TASKS.find((x) => x.id === s.primary.to.query.task);
    ok(t && t.status === '待判定', '第 5 步主按钮指向的任务确实是「待判定」', t && t.status);
    ok(t && taskStats(t).pendingJudge > 0, '第 5 步主按钮指向的任务确实还有待判定缺陷');
    ok(s.primary.to.query.stage === 'pendingJudge', '第 5 步落点带 pendingJudge 阶段参数');
  }
}
{
  const s = byKey.report;
  if (s.pending > 0) {
    const t = INSPECTION_TASKS.find((x) => x.id === s.primary.to.query.task);
    ok(t && t.status === '已判定', '第 6 步主按钮指向的任务确实是「已判定」', t && t.status);
  }
}
{
  const s = byKey.order;
  if (s.pending > 0) {
    ok(s.primary.to.query.stage === 'needOrder', '第 7 步落点带 needOrder 阶段参数');
    if (s.primary.to.query.task) {
      const has = events.some((e) => e.taskId === s.primary.to.query.task
        && e.judge?.result === '需处理' && !e.orderId && !e.mergedInto);
      ok(has, '第 7 步落点所在任务确实有待派工缺陷');
    }
  }
}
{
  const s = byKey.close;
  if (s.pending > 0 && s.primary.to.path === '/biz/orders' && s.primary.to.query.order) {
    const o = orders.find((x) => x.id === s.primary.to.query.order);
    ok(o && o.status !== '已闭环', '第 8 步主按钮指向的工单确实未闭环', o && o.status);
  }
}

/* ---------- ⑤ 建议动作：必须是闭环顺序上最靠前的积压环节 ---------- */
{
  const bba = nextBestAction();
  const firstBusy = board.find((s) => s.pending > 0) || null;
  ok(
    (bba && firstBusy && bba.key === firstBusy.key) || (!bba && !firstBusy),
    '「建议现在做」取的是最靠前的积压环节',
    bba ? `bba=${bba.key} firstBusy=${firstBusy && firstBusy.key}` : 'bba=null',
  );
  if (bba) ok(bba.pending > 0, '「建议现在做」的环节确实有积压');
}

/* ---------- ⑥ 状态显示名映射必须完整且不歧义 ---------- */
ok(TASK_STATUS.every((s) => TASK_STATUS_LABEL[s]), '每个任务状态都有界面显示名',
  TASK_STATUS.filter((s) => !TASK_STATUS_LABEL[s]).join(','));
{
  const labels = TASK_STATUS.map((s) => TASK_STATUS_LABEL[s]);
  ok(new Set(labels).size === labels.length, '状态显示名互不重复', labels.join('/'));
}
ok(FLOW_STEPS.every((s) => s.name && s.short && s.short.length <= 4), '每步都有不折行的短名');

/* ---------- ⑦ 状态 → 步骤 的映射必须落在合法步骤上 ---------- */
{
  const keys = new Set(FLOW_STEPS.map((s) => s.key));
  for (const st of TASK_STATUS) {
    const k = stepKeyOfTask({ status: st });
    ok(keys.has(k), `状态「${st}」映射到合法步骤`, k);
  }
  ok(stepKeyOfTask(null) === 'plan', '空任务回落到第 1 步');
  /* 带上下文的细化映射：飞完机位但没提交复核的执行中任务，应该被算到「判定」而不是「采集」 */
  const execDone = {
    status: '执行中',
    id: '__probe__',
    planned: 1,
    executed: [{ turbineId: 'x', photos: 1, minutes: 1 }],
  };
  ok(stepKeyOfTaskDetailed(execDone) === 'judge', '机位已飞完的执行中任务映射到「人工判定」');
  ok(stepKeyOfTaskDetailed({ status: '已判定', id: '__probe__', executed: [], planned: 1 }) === 'report',
    '已判定的任务映射到「出具报告」');
  ok(stepKeyOfTaskDetailed({ status: '已判定', id: '__probe__', executed: [], planned: 1, reportNo: 'X' }) === 'close',
    '已出报告的任务映射到「维修闭环」');
}

/* ---------- ⑧ 闭环进度口径 ---------- */
{
  const p = flowProgress();
  ok(p.total === INSPECTION_TASKS.length, '闭环进度里的任务总数与数据层一致');
  ok(p.archived + p.openTasks === p.total, '已归档 + 在办 == 总数', `${p.archived}+${p.openTasks} vs ${p.total}`);
  ok(p.archiveRate >= 0 && p.archiveRate <= 100, '归档率取值在 0~100');
  ok(p.openOrders === orders.filter((o) => o.status !== '已闭环').length, '未闭环工单数与数据层一致');
}

/* ---------- 汇总 ---------- */
console.log(`\nflow 探针：断言 ${pass} 通过 / ${fail} 失败`);
console.log(`  八步积压：${board.map((s) => `${s.no}.${s.name}=${s.pending}`).join('  ')}`);
const bba = nextBestAction();
console.log(`  建议现在做：${bba ? `第 ${bba.no} 步「${bba.name}」(${bba.primary.label})` : '无积压'}`);
process.exit(fail ? 1 : 0);
