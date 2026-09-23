/**
 * 探针：影像主键索引必须是「可增量写入的活索引」。
 *
 * 背景：执行工作台里执飞（executeTurbine / autoExecute）会在运行期持续生成影像，
 * 这些新影像若不登记进 imageById，缺陷详情抽屉就会把 undefined 渲染出来
 * （曾出现「undefined · — · 高度 undefinedm」），报告里的典型案例图也会丢。
 * 因此这里断言：现场执飞产出的影像、以及缺陷事件引用的影像，都能反查到完整字段。
 */
import {
  INSPECTION_TASKS, dispatchTask, startTask, autoExecute, reportDefect, submitTask,
} from '../src/mock/inspection.js';
import { imageById, defectsOfTask } from '../src/mock/defect.js';

let pass = 0;
let fail = 0;
function ok(cond, label, extra = '') {
  if (cond) { pass++; console.log(`  ✅ ${label}${extra ? ' · ' + extra : ''}`); } else { fail++; console.log(`  ❌ ${label}${extra ? ' · ' + extra : ''}`); }
}

console.log('\n===== 影像索引：现场执飞产出必须可反查 =====');
const task = INSPECTION_TASKS.find((t) => t.status === '计划中');
if (!task) { console.log('  ⚠️ 没有「计划中」任务，跳过'); process.exit(0); }

dispatchTask(task);
task.conditions.wind = 3.5;            // 绕开风速门槛，聚焦本探针的验证点
startTask(task);
const run = autoExecute(task, 6);
ok(run.length > 0, '批量执飞产出架次', `${run.length} 架次`);

const newImgs = run.flatMap((r) => r.images);
ok(newImgs.length > 0, '批量执飞产出影像', `${newImgs.length} 张`);

const missing = newImgs.filter((i) => imageById[i.id] !== i);
ok(missing.length === 0, '新影像全部登记进 imageById', `缺失 ${missing.length} 张`);

const fields = ['device', 'at', 'alt'];
const badField = newImgs.filter((i) => fields.some((f) => i[f] == null));
ok(badField.length === 0, '新影像含 device / at / alt 字段', `字段缺失 ${badField.length} 张`);

console.log('\n===== 缺陷事件引用的影像必须可反查 =====');
const detected = newImgs.filter((i) => i.hasDefect);
ok(detected.length > 0, '本次执飞有 AI 检出', `${detected.length} 处`);
for (const img of detected.slice(0, 20)) reportDefect(task, img, { operator: 'probe' });
submitTask(task);

const defs = defectsOfTask(task.id);
ok(defs.length > 0, '缺陷事件已写入缺陷库', `${defs.length} 处`);

const unresolved = defs.flatMap((ev) => (ev.images || []).filter((id) => !imageById[id]));
ok(unresolved.length === 0, '缺陷引用的影像全部可反查（抽屉不再显示 undefined）', `未命中 ${unresolved.length} 张`);

const noMain = defs.filter((ev) => ev.imageId && !imageById[ev.imageId]);
ok(noMain.length === 0, '缺陷主影像 imageId 可反查', `未命中 ${noMain.length} 处`);

const capBad = defs.flatMap((ev) => (ev.images || []).map((id) => imageById[id]))
  .filter((im) => im && (!im.device || !im.at || im.alt == null));
ok(capBad.length === 0, '图注三段（设备/时间/高度）均可取到值', `缺值 ${capBad.length} 张`);

console.log(`\n断言 ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
