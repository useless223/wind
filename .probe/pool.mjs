import { events } from '../src/mock/defect.js';
import { orders } from '../src/mock/order.js';
import { INSPECTION_TASKS, taskById } from '../src/mock/inspection.js';
import { TODAY } from '../src/mock/rng.js';

// 已合并的重复上报在缺陷列表里不展示，也不参与派单，统计口径同样排除
const live = events.filter((e) => !e.mergedInto);

const need = live.filter(e=>e.judge?.result==='需处理' && !e.orderId);
console.log('需处理无工单总数', need.length);
const byStatus = {};
for (const e of need) { const t = taskById[e.taskId]; const k = t ? t.status : '无任务'; byStatus[k]=(byStatus[k]||0)+1; }
console.log('按任务状态', JSON.stringify(byStatus));
const age = (e)=>Math.round((TODAY - e.foundAt)/86400000);
const buckets = {'0-7天':0,'8-30天':0,'31-90天':0,'90天以上':0};
for (const e of need) { const a = age(e); if(a<=7)buckets['0-7天']++; else if(a<=30)buckets['8-30天']++; else if(a<=90)buckets['31-90天']++; else buckets['90天以上']++; }
console.log('按发现时间', JSON.stringify(buckets));
console.log('有工单缺陷数', live.filter(e=>e.orderId).length, '工单数', orders.length);
// 已判定任务的缺陷工单覆盖率
const byTaskStatus = {};
for (const e of live) {
  if (!e.judge || e.judge.result!=='需处理') continue;
  const t = taskById[e.taskId]; const k = t ? t.status : '无任务';
  byTaskStatus[k] ||= {n:0, withOrder:0};
  byTaskStatus[k].n++; if (e.orderId) byTaskStatus[k].withOrder++;
}
console.log('需处理缺陷的工单覆盖率:', JSON.stringify(byTaskStatus));

// 判定按任务批次做：还没走到判定环节的任务，名下缺陷不应已派单/已闭环
const openTasks = INSPECTION_TASKS.filter((t) => ['计划中','待执行','执行中','待判定'].includes(t.status));
const leak = live.filter((e) => {
  const t = taskById[e.taskId];
  return t && ['计划中','待执行','执行中','待判定'].includes(t.status) && (e.judge || e.orderId);
});
console.log('未进入判定环节的任务却已有判定/工单的缺陷数', leak.length, leak.length ? '❌' : '✅');
