import { events } from '../src/mock/defect.js';
import { orders } from '../src/mock/order.js';
import { INSPECTION_TASKS, taskById } from '../src/mock/inspection.js';
import { TODAY } from '../src/mock/rng.js';

const need = events.filter(e=>e.judge?.result==='需处理' && !e.orderId);
console.log('需处理无工单总数', need.length);
const byStatus = {};
for (const e of need) { const t = taskById[e.taskId]; const k = t ? t.status : '无任务'; byStatus[k]=(byStatus[k]||0)+1; }
console.log('按任务状态', JSON.stringify(byStatus));
const age = (e)=>Math.round((TODAY - e.foundAt)/86400000);
const buckets = {'0-7天':0,'8-30天':0,'31-90天':0,'90天以上':0};
for (const e of need) { const a = age(e); if(a<=7)buckets['0-7天']++; else if(a<=30)buckets['8-30天']++; else if(a<=90)buckets['31-90天']++; else buckets['90天以上']++; }
console.log('按发现时间', JSON.stringify(buckets));
console.log('有工单缺陷数', events.filter(e=>e.orderId).length, '工单数', orders.length);
// 已判定任务的缺陷工单覆盖率
const byTaskStatus = {};
for (const e of events) {
  if (!e.judge || e.judge.result!=='需处理') continue;
  const t = taskById[e.taskId]; const k = t ? t.status : '无任务';
  byTaskStatus[k] ||= {n:0, withOrder:0};
  byTaskStatus[k].n++; if (e.orderId) byTaskStatus[k].withOrder++;
}
console.log('需处理缺陷的工单覆盖率:', JSON.stringify(byTaskStatus));
