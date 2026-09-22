import { events, defectStats } from '../src/mock/defect.js';
import { orders, orderStats } from '../src/mock/order.js';
import { INSPECTION_TASKS, taskStats, inspectionSummary } from '../src/mock/inspection.js';

let bad = 0;
const ck = (n, c, x = '') => { if (!c) bad++; console.log(`${c ? '✅' : '❌'} ${n}${x ? ' · ' + x : ''}`); };

ck('有工单的缺陷必有判定=需处理', events.filter((e) => e.orderId).every((e) => e.judge?.result === '需处理'));
ck('判定不处理的无工单', events.filter((e) => e.judge && e.judge.result !== '需处理').every((e) => !e.orderId));
ck('已判定及之后的任务无未判定缺陷', INSPECTION_TASKS.filter((t) => ['已判定', '已完成', '已归档'].includes(t.status)).every((t) => taskStats(t).pendingJudge === 0));
ck('已完成/已归档任务的需处理缺陷全部有工单', INSPECTION_TASKS.filter((t) => ['已完成', '已归档'].includes(t.status)).every((t) => taskStats(t).needHandle === taskStats(t).orders));
ck('每张工单都有维修档案', orders.every((o) => o.repair && Array.isArray(o.repair.records)));
ck('已闭环工单必有验收结论与验收人', orders.filter((o) => o.status === '已闭环').every((o) => o.repair.acceptResult && o.repair.acceptedBy && o.repair.acceptedAt));
ck('非已闭环工单无验收结论', orders.filter((o) => o.status !== '已闭环').every((o) => !o.repair.acceptResult));
ck('工单状态与维修档案自洽', orders.every((o) => {
  if (o.status === '执行中') return o.repair.startedAt && !o.repair.finishedAt;
  if (o.status === '待验收') return o.repair.finishedAt && !o.repair.acceptResult;
  if (o.status === '已闭环') return o.repair.finishedAt && o.repair.acceptResult === '合格';
  return !o.repair.startedAt;
}));
ck('维修记录时间不晚于当前', orders.every((o) => o.repair.records.every((r) => r.at <= new Date(Date.now() + 3600000))));
ck('工单时间轴有序', orders.every((o) => o.planStart <= o.planEnd));
ck('已闭环工单 完工≤闭环', orders.every((o) => o.status !== '已闭环' || o.actualEnd <= o.closedAt));

const mismatch = events.filter((e) => {
  if (!e.orderId) return false;
  const o = orders.find((x) => x.id === e.orderId);
  return o && o.status !== e.orderStatus;
});
ck('缺陷与工单状态同步', mismatch.length === 0, String(mismatch.length));
const stMismatch = events.filter((e) => {
  if (!e.orderId) return false;
  const o = orders.find((x) => x.id === e.orderId);
  return o && o.status !== e.status;
});
ck('缺陷列表状态与工单状态一致', stMismatch.length === 0, String(stMismatch.length));

const stMap = {};
for (const e of events) stMap[e.status] = (stMap[e.status] || 0) + 1;
console.log('   缺陷状态分布', JSON.stringify(stMap));
const jd = {};
for (const e of events) if (e.judge) jd[e.judge.result] = (jd[e.judge.result] || 0) + 1;
console.log('   判定分布', JSON.stringify(jd));

console.log(`\n缺陷 ${defectStats.confirmed} 处 · 已判定 ${defectStats.judged} · 待判定 ${defectStats.pendingJudge} · 需处理 ${defectStats.needHandle} · 待派单池 ${defectStats.pendingOrder} · 在办 ${defectStats.open}`);
console.log(`工单 ${orderStats.total} 张 · ${JSON.stringify(orderStats.byStatus)} · 闭环率 ${orderStats.closeRate}% · 逾期 ${orderStats.overdue} · 需停机 ${orderStats.stopRequired}`);
console.log(`任务 ${inspectionSummary.tasks} 个 · ${JSON.stringify(inspectionSummary.byStatus)}`);
console.log(bad ? `\n❌ ${bad} 项不一致` : '\n✅ 全部一致');
