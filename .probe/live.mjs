/* 在线流转（浏览器里那套写操作）的时间轴与字段守卫
   —— 模块加载期的回填数据由 future.mjs 覆盖，这里专测「用户实操」产生的数据：
   新建工单 → 开工 → 完工 → 验收 → 不合格返修 → 复验闭环，全程不允许出现未来时间戳。 */
import '../src/mock/inspection.js';
import { createOrderFromDefect, startRepair, finishRepair, closeOrder, rejectAccept } from '../src/mock/order.js';
import { events, applyJudgment } from '../src/mock/defect.js';

const now = new Date();
let fail = 0;
const ck = (name, cond, extra = '') => { if (!cond) fail++; console.log(`${cond ? '✅' : '❌'} ${name}${extra ? ' · ' + extra : ''}`); };
// 每次检查都取「当前时刻」作为基准：写操作的时间戳就是调用那一刻，
// 若用脚本启动时的快照比较，会把刚刚写入的记录误判成未来时间。
const future = (o, ref = new Date()) => {
  const ts = [];
  for (const s of o.steps || []) if (s.at) ts.push(['工序:' + s.name, s.at]);
  for (const r of o.repair?.records || []) ts.push(['记录:' + r.stage, r.at]);
  for (const [k, v] of Object.entries({ 建单: o.createdAt, 计划开工: o.planStart, 实际开工: o.actualStart, 实际完工: o.actualEnd, 闭环: o.closedAt })) if (v) ts.push([k, v]);
  for (const [k, v] of Object.entries({ 开工: o.repair?.startedAt, 完工: o.repair?.finishedAt, 验收: o.repair?.acceptedAt })) if (v) ts.push([k, v]);
  return ts.filter(([, d]) => d > ref).map(([k, d]) => `${k}@${d.toISOString().slice(5, 16)}`);
};

const ev = events.find((e) => !e.mergedInto && !e.orderId);
applyJudgment(ev, { result: '需处理', level: '严重', handleMode: '计划检修', by: 'admin' });
const o = createOrderFromDefect(ev, { team: '运维一班', owner: '王磊', operator: 'admin' });

ck('新建工单：状态=已派单', o.status === '已派单', o.status);
ck('新建工单：有费用估算（不为 0）', o.cost > 0, `¥${o.cost}`);
ck('新建工单：配套工作票', !!o.workPermit, o.workPermit);
ck('新建工单：工序时间为空或过去', future(o).length === 0, future(o).join(' | '));
ck('新建工单：缺陷侧回写工单号', ev.orderId === o.id && ev.orderCode === o.code);

startRepair(o, { by: '王磊' });
ck('开工后：状态=执行中', o.status === '执行中', o.status);
ck('开工后：无未来时间戳', future(o).length === 0, future(o).join(' | '));

finishRepair(o, { by: '王磊' });
ck('完工后：状态=待验收', o.status === '待验收', o.status);
ck('完工后：无未来时间戳', future(o).length === 0, future(o).join(' | '));

rejectAccept(o, { remark: '平整度不足，返修', by: 'admin' });
ck('验收不合格：退回执行中', o.status === '执行中', o.status);
ck('验收不合格：无未来时间戳', future(o).length === 0, future(o).join(' | '));

finishRepair(o, { by: '王磊' });
closeOrder(o, { result: '合格', remark: '复验合格', by: 'admin' });
ck('复验闭环：状态=已闭环', o.status === '已闭环', o.status);
ck('复验闭环：7 道工序全部完成', o.steps.filter((s) => s.done).length === 7, `${o.steps.filter((s) => s.done).length}/7`);
ck('复验闭环：工序时间严格递增', o.steps.every((s, i, a) => i === 0 || s.at > a[i - 1].at));
ck('复验闭环：无未来时间戳', future(o).length === 0, future(o).join(' | '));
ck('复验闭环：缺陷侧同步闭环', ev.status === '已闭环', ev.status);

console.log(fail ? `\n结论: ${fail} 项异常` : '\n结论: 在线流转全程时间轴合法');
process.exit(fail ? 1 : 0);
