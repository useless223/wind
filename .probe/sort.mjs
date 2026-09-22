/* 复现「新工单是否排在首位」：走与页面完全相同的排序口径 */
// 必须连 inspection.js 一起导入：它的历史回填会调用 createOrderFromDefect 灌入数百张历史工单，
// 只 import order.js 会漏掉这批数据，测出来的条数和线上对不上。
import '../src/mock/inspection.js';
import { orders, createOrderFromDefect } from '../src/mock/order.js';
import { events, applyJudgment } from '../src/mock/defect.js';

const LEVEL_RANK = { 危急: 3, 严重: 2, 一般: 1 };
const sortBy = process.argv[2] || 'createdAt';

const badType = orders.filter((o) => !(o.createdAt instanceof Date));
console.log('createdAt 非 Date 的工单:', badType.length, badType.slice(0, 3).map((o) => [o.code, typeof o.createdAt, o.createdAt]));

const future = orders.filter((o) => o.createdAt > new Date());
console.log('createdAt 晚于当前时刻的工单:', future.length, future.slice(0, 5).map((o) => [o.code, o.createdAt.toISOString()]));

// 造一张全新工单
const ev = events.find((e) => !e.mergedInto && !e.orderId) || events[0];
applyJudgment(ev, { result: '需处理', level: '一般', handleMode: '计划检修', remark: '探针', by: 'admin' });
const o = createOrderFromDefect(ev, { team: '运维一班', owner: '王磊', operator: 'admin' });
console.log('\n新工单:', o.code, 'createdAt =', o.createdAt.toISOString());

const sorted = orders.filter(() => true).sort((a, b) => {
  if (sortBy === 'overdue') return (b.overdue - a.overdue) || (new Date(b.createdAt) - new Date(a.createdAt));
  if (sortBy === 'level') return (LEVEL_RANK[b.level] - LEVEL_RANK[a.level]) || (new Date(b.createdAt) - new Date(a.createdAt));
  return new Date(b.createdAt) - new Date(a.createdAt);
});
const idx = sorted.findIndex((x) => x.code === o.code);
console.log(`排序口径=${sortBy} → 新工单位置: 第 ${idx + 1} 行（共 ${sorted.length} 行）`);
console.log('前 5 行:');
for (const x of sorted.slice(0, 5)) {
  console.log(`   ${x.code}  createdAt=${x.createdAt.toISOString().slice(0, 19)}  overdue=${x.overdue}  status=${x.status}`);
}

const later = orders.filter((x) => x.createdAt > o.createdAt);
console.log(`\ncreatedAt 比新工单更晚的工单: ${later.length} 张`);
for (const x of later.slice(0, 6)) console.log(`   ${x.code} ${x.createdAt.toISOString().slice(0, 19)} ${x.status}`);
