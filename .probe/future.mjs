/* 时间轴完整性：任何「已经发生过」的时间戳都不允许落在未来。
   必须连 inspection.js 一起导入 —— 它的历史回填才是大部分工单的来源。 */
import '../src/mock/inspection.js';
import { orders } from '../src/mock/order.js';
import { TODAY } from '../src/mock/rng.js';

const NOW = new Date();
const f = (d) => (d ? d.toISOString().slice(0, 16) : '—');

let fail = 0;
const ck = (name, n, sample = '') => {
  if (n) fail++;
  console.log(`${n ? '❌' : '✅'} ${name}: ${n}${sample ? ' · ' + sample : ''}`);
};

console.log(`工单总数 ${orders.length} · NOW=${NOW.toISOString().slice(0, 19)} · TODAY=${TODAY.toISOString().slice(0, 19)}\n`);

const futCreated = orders.filter((o) => o.createdAt > NOW);
ck('createdAt 落在未来（新工单会排不到首行）', futCreated.length, futCreated.slice(0, 5).map((o) => `${o.code}@${f(o.createdAt)}`).join(' | '));

const futStart = orders.filter((o) => o.actualStart && o.actualStart > NOW);
ck('实际开工在未来', futStart.length, futStart.slice(0, 4).map((o) => `${o.code}@${f(o.actualStart)}`).join(' | '));

const futEnd = orders.filter((o) => o.actualEnd && o.actualEnd > NOW);
ck('实际完工在未来', futEnd.length, futEnd.slice(0, 4).map((o) => `${o.code}@${f(o.actualEnd)}`).join(' | '));

const futClosed = orders.filter((o) => o.closedAt && o.closedAt > NOW);
ck('闭环时间在未来', futClosed.length, futClosed.slice(0, 4).map((o) => `${o.code}@${f(o.closedAt)}`).join(' | '));

const futRec = [];
for (const o of orders) for (const r of o.repair?.records || []) if (r.at > NOW) futRec.push(`${o.code}@${f(r.at)}`);
ck('维修记录时间在未来', futRec.length, futRec.slice(0, 4).join(' | '));

const futAcc = orders.filter((o) => o.repair?.acceptedAt && o.repair.acceptedAt > NOW);
ck('验收时间在未来', futAcc.length, futAcc.slice(0, 4).map((o) => `${o.code}@${f(o.repair.acceptedAt)}`).join(' | '));

const futStep = [];
for (const o of orders) for (const s of o.steps || []) if (s.at && s.at > NOW) futStep.push(`${o.code}@${f(s.at)}`);
ck('流程步骤时间在未来', futStep.length, futStep.slice(0, 4).join(' | '));

ck('已闭环但缺 closedAt', orders.filter((o) => o.status === '已闭环' && !o.closedAt).length);
ck('已闭环但缺 actualEnd', orders.filter((o) => o.status === '已闭环' && !o.actualEnd).length);
// 超期口径：与数据层一致，按自然日判定（planEnd < 今天 0 点 视为超期），
// 「计划完工在今天、尚未闭环」不计超期，因此这里只作为提示列出。
ck('未闭环且计划完工已过早于今天，却未标记 overdue', orders.filter((o) => o.status !== '已闭环' && o.planEnd < TODAY && !o.overdue).length);
console.log(`   （提示）计划完工落在今天且未闭环、按自然日口径不计超期: ${orders.filter((o) => o.status !== '已闭环' && o.planEnd >= TODAY && o.planEnd < NOW).length} 张`);

const newest = [...orders].sort((a, b) => b.createdAt - a.createdAt).slice(0, 3);
console.log('\n最新建的 3 张工单:');
for (const o of newest) console.log(`   ${o.code}  createdAt=${f(o.createdAt)}  status=${o.status}`);

console.log(fail ? `\n结论: ${fail} 项异常` : '\n结论: 时间轴全部合法');
process.exit(fail ? 1 : 0);
