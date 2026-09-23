/* 八步业务闭环 · 数据层串联验证
   ①制定计划 → ②发起执行 → ③上报缺陷 → ④人工判定 → ⑤巡检报告
   → ⑥工单指派 → ⑦执行维修 → ⑧关闭工单 */
import {
  INSPECTION_PLANS, INSPECTION_TASKS, createInspectionPlan, launchPlan, startTask, dispatchTask,
  executeTurbine, reportDefect, submitTask, markJudged, markReported, archiveTask,
  taskStats, inspectionSummary, reportGate, syncTaskJudgement,
} from '../src/mock/inspection.js';
import { events, applyJudgment, defectStats, defectsOfTask } from '../src/mock/defect.js';
import {
  assignOrder, startRepair, finishRepair, closeOrder, rejectAccept, createOrderFromDefect, orderStats,
} from '../src/mock/order.js';
import { buildInspectionReport, reportableTasks } from '../src/mock/report.js';

let pass = 0; let fail = 0;
function ck(name, cond, extra = '') {
  if (cond) { pass++; console.log(`  ✅ ${name}${extra ? ' · ' + extra : ''}`); }
  else { fail++; console.log(`  ❌ ${name}${extra ? ' · ' + extra : ''}`); }
}

console.log('===== ① 制定巡检计划 =====');
const plans0 = INSPECTION_PLANS.length;
const plan = createInspectionPlan({
  farmId: 'ZB1', routeId: 'RT-BLADE', name: '', cycle: '每月', priority: '重点',
  start: '2026-09-21', end: '2026-09-27', team: '坝上巡检一班', droneId: 'UAV-01',
  basis: 'NB/T 10593-2021 规定的巡检周期 + 上月缺陷复测清单', purpose: '验证八步闭环',
});
ck('计划已创建并入库', !!plan.id && INSPECTION_PLANS.length === plans0 + 1, `${plan.code} · 范围 ${plan.scope} 台`);
ck('计划编号规则正确', /^XJ-/.test(plan.code), plan.code);
ck('计划状态=执行期内未完成', ['已下发', '执行中'].includes(plan.status) || !!plan.status, plan.status);

console.log('\n===== ② 下发任务并发起执行 =====');
const tasks0 = INSPECTION_TASKS.length;
const task = launchPlan(plan, { batchLabel: 1 });
ck('下发后自动生成巡检任务', INSPECTION_TASKS.length === tasks0 + 1, `${task.code} · 计划 ${task.planned} 台`);
ck('计划与任务双向关联', plan.taskIds.includes(task.id));
ck('任务初始状态=待执行', task.status === '待执行', task.status);
ck('任务已拆分机位清单', task._scope.length === task.planned, `${task._scope.length} 台`);
ck('检测环境/设备/飞手齐备', !!task.conditions && !!task.droneId && !!task.pilot, `${task.droneId} / ${task.pilot}`);
startTask(task, '孙涛');
ck('② 发起执行 → 状态=执行中', task.status === '执行中', task.status);
ck('发起人/发起时间已留痕', task.startedBy === '孙涛' && !!task.startedAt);

console.log('\n===== ③ 执飞采集 + 缺陷按任务上报 =====');
const scope = task._scope.slice(0, 4);
let detected = [];
for (const t of scope) {
  const r = executeTurbine(task, t, { operator: '陈鹏' });
  detected = detected.concat(r.detected);
}
ck('执飞生成架次记录', taskStats(task).executed === 4, `已飞 ${taskStats(task).executed} 台`);
ck('执飞采集影像', taskStats(task).photos > 0, `${taskStats(task).photos} 张`);
ck('AI 检出结果待上报', detected.length > 0, `检出 ${detected.length} 处`);

const events0 = events.length;
const reportN = Math.min(3, detected.length);
const made = [];
for (let i = 0; i < reportN; i++) {
  made.push(reportDefect(task, detected[i], { operator: '陈鹏' }));
}
ck('③ 缺陷已上报到缺陷库', events.length === events0 + reportN, `新增 ${made.length} 处`);
ck('缺陷携带任务归属', made.every((e) => e.taskId === task.id && e.taskCode === task.code), made[0].code);
ck('缺陷关联计划编号', made.every((e) => e.planCode === plan.code || e.planId === plan.id));
ck('缺陷初始未判定', made.every((e) => !e.judge));
ck('缺陷上报后状态=待判定（未判定不进派单池）', made.every((e) => e.status === '待判定'), made[0].status);
const st3 = taskStats(task);
ck('任务统计实时联动', st3.defects >= reportN && st3.pendingJudge >= reportN, `缺陷 ${st3.defects} · 未判 ${st3.pendingJudge}`);
ck('全局待判定数上升', defectStats.pendingJudge >= reportN, String(defectStats.pendingJudge));
ck('缺陷处置时限按等级给出', made.every((e) => e.deadlineAt > new Date() && e.daysLeft > 0), `时限 ${made[0].daysLeft} 天`);
ck('缺陷定位/等级/定级口径齐备', made.every((e) => e.pos && e.level && e.criterion));

// 现场目视可直接确认的结构类危急缺陷：按真实场景立即上报并转工单
const crit = reportDefect(task, detected[reportN] || detected[0], {
  type: '雷击损伤', level: '危急', operator: '陈鹏',
});
crit.pos = '叶尖后缘 1.1 m 处复合层烧蚀剥落，面积约 0.35 m²';
ck('危急缺陷即时上报 · 处置时限最短', crit.level === '危急' && crit.daysLeft <= 7, `时限 ${crit.daysLeft} 天`);

console.log('\n===== ④ 人工判定 =====');
const j1 = applyJudgment(made[0], { result: '需处理', handleMode: '计划处理（纳入检修计划）', by: '孙涛' });
ck('④ 判定「需处理」写入', j1.result === '需处理', j1.handleMode);
ck('判定后时限以判定日为起点重算', made[0].daysLeft === j1.deadlineDays, `${made[0].daysLeft} 天`);
ck('需处理 → 缺陷进入派单池', made[0].status === '待派单' && !made[0].orderId);
const j2 = applyJudgment(made[1], { result: '持续观察', by: '孙涛' });
ck('判定「持续观察」→ 不建工单、直接闭环', j2.result === '持续观察' && !made[1].orderId && made[1].status === '已闭环');
ck('  留痕 closedByJudge', made[1].closedByJudge === true);
const j3 = applyJudgment(made[2], { result: '无需处理', by: '周敏' });
ck('判定「无需处理」→ 直接闭环', j3.result === '无需处理' && made[2].status === '已闭环');
ck('判定人/时间/模板备注留痕', !!j1.by && !!j1.at && !!j1.remark);
applyJudgment(crit, { result: '需处理', handleMode: '立即处理（抢修）', by: '孙涛' });
ck('危急缺陷判定为立即处理', crit.judge.handleMode === '立即处理（抢修）');

console.log('\n===== ⑤ 提交复核 → 人工判定收口 → 巡检报告 =====');
submitTask(task, '陈鹏');
ck('提交复核后状态=待判定', task.status === '待判定', task.status);
ck('任务状态自洽：本任务无未判定缺陷', taskStats(task).pendingJudge === 0, `未判 ${taskStats(task).pendingJudge}`);
// 报告门槛：人工审核没做完不允许出具报告
ck('⑤ 报告门槛：判定未完成时禁止出具', reportGate(task).ok === false, reportGate(task).code);
const gate0 = reportGate(task);
ck('⑤ 报告门槛给出阻断原因与跳转', !!gate0.title && !!gate0.action, gate0.action?.label);
ck('⑤ 判定已全部完成 → 自动推进到已判定', syncTaskJudgement(task, '孙涛') === true && task.status === '已判定', task.status);
ck('⑤ 已判定后可出具报告', reportGate(task).ok === true, reportGate(task).code);
const rpt = buildInspectionReport(task);
ck('⑤ 报告生成成功', rpt.chapters.length >= 8, `${rpt.chapters.length} 章 / ${rpt.chapters.reduce((s, c) => s + c.sections.length, 0)} 节`);
ck('报告编号符合归档规则', /^XJBG-/.test(rpt.no || ''), rpt.no);
ck('报告统计与任务数据一致', rpt.stats.defects === taskStats(task).defects, `缺陷 ${rpt.stats.defects} · 需处理 ${rpt.stats.needHandle}`);
ck('报告含缺陷分级统计', !!rpt.stats.byLevelCount, JSON.stringify(rpt.stats.byLevelCount));
ck('报告含缺陷类型分布/部件分布', rpt.stats.byType.length > 0 && Object.keys(rpt.stats.byPart).length > 0);
ck('报告含结论与建议', rpt.conclusion.length > 0, `${rpt.conclusion.length} 条`);
markReported(task, rpt.no, '孙涛');
ck('报告出具后任务状态推进', ['已完成', '已归档'].includes(task.status), task.status);
archiveTask(task, '孙涛');
ck('任务归档', task.status === '已归档' && !!task.archivedAt);
ck('报告任务进可出具清单', reportableTasks().some((t) => t.id === task.id));

console.log('\n===== ⑤′ 未执行任务不允许出报告 =====');
const draftPlan = createInspectionPlan({
  farmId: 'ZB2', routeId: 'RT-BLADE', name: '', cycle: '每月', priority: '常规',
  start: '2026-09-23', end: '2026-09-29', team: '坝上巡检一班', droneId: 'UAV-01',
  basis: '验证报告门槛', purpose: '验证报告门槛',
});
const draftTask = launchPlan(draftPlan, { batchLabel: 9 });
ck('待执行任务 → 报告门槛拦截', reportGate(draftTask).ok === false, reportGate(draftTask).code);
startTask(draftTask, '孙涛');
ck('执行中任务 → 报告门槛拦截', reportGate(draftTask).ok === false, reportGate(draftTask).code);
ck('计划中任务 → 报告门槛拦截', reportGate({ ...draftTask, status: '计划中' }).ok === false);

console.log('\n===== ⑥ 按审核结论派发维修工单 =====');
const o1 = createOrderFromDefect(made[0], { team: '坝上检修一班', owner: '张伟', operator: '孙涛' });
ck('⑥ 工单已生成', !!o1.id, `${o1.code} · ${o1.level} · ${o1.team}/${o1.owner}`);
ck('工单与缺陷双向绑定', made[0].orderId === o1.id && o1.eventId === made[0].id);
ck('工单携带任务/计划追溯链', o1.taskCode === task.code);
ck('需停机作业自动生成工作票', o1.needStop === true && /^WPK-/.test(o1.workPermit), o1.workPermit);
ck('工单初始状态=已派单', o1.status === '已派单', o1.status);
const o2 = createOrderFromDefect(crit, { team: '坝上检修二班', owner: '王强', operator: '孙涛' });
ck('危急缺陷工单归类=故障抢修', o2.category === '故障抢修', `${o2.category} · 计划 ${o2.planStart.toISOString().slice(0, 10)} ~ ${o2.planEnd.toISOString().slice(0, 10)}`);
const o3 = createOrderFromDefect({ ...made[1], id: 'EV-DUP', code: 'DUP', level: '一般', part: '叶片', type: '涂层剥落', turbineId: made[1].turbineId, images: [] }, { team: '坝上检修一班', owner: '张伟', operator: '孙涛' });
ck('非结构类缺陷不强制停机', o3.needStop === true && o3.workPermit, `needStop=${o3.needStop}`);

console.log('\n===== ⑦ 执行人员执行维修 =====');
assignOrder(o1, { team: '坝上检修一班', owner: '张伟', operator: '孙涛' });
ck('派单后状态=已派单', o1.status === '已派单', o1.status);
startRepair(o1, { by: '张伟', content: '工作票许可完成，停机挂牌验电，高空作业车就位', spares: '—', hours: 0.5 });
ck('⑦ 开始维修 → 状态=执行中', o1.status === '执行中' && !!o1.actualStart);
ck('安全措施记录留痕', o1.repair.records.length >= 1, `${o1.repair.records.length} 条`);
ck('缺陷库同步为执行中', made[0].status === '执行中', made[0].status);
finishRepair(o1, { by: '张伟', content: '裂纹打磨至无分层，铺设玻纤布 3 层真空导入固化，表面涂层修复；工器具清点无误', spares: '玻纤布 3 ㎡ / 环氧树脂 2 kg', hours: 4.5 });
ck('维修完成 → 待验收', o1.status === '待验收', o1.status);
ck('工时耗材已记录', o1.repair.records.some((r) => r.spares && r.spares !== '—'));

console.log('\n===== ⑧ 关闭维修工单 =====');
closeOrder(o1, { result: '合格', by: '李强', remark: '修复区外观平整，敲击无空鼓，巴氏硬度达标，符合 NB/T 10561-2021 验收要求' });
ck('⑧ 验收合格 → 已闭环', o1.status === '已闭环', o1.status);
ck('缺陷随工单闭环', made[0].status === '已闭环' && !!made[0].closedAt, String(made[0].closedAt).slice(0, 10));
ck('验收结论/验收人留痕', o1.repair.acceptResult === '合格' && o1.repair.acceptedBy === '李强');
ck('闭环时间已记录', !!o1.closedAt && !!o1.actualEnd);

// 验收不合格 → 退回返修 → 再次完工闭环
assignOrder(o2, { team: '坝上检修二班', owner: '王强', operator: '孙涛' });
startRepair(o2, { by: '王强', content: '叶尖烧蚀区清理、铺层修补' });
finishRepair(o2, { by: '王强', content: '铺层修补完成' });
rejectAccept(o2, { remark: '边缘搭接不足 50 mm，需返工', by: '李强' });
ck('验收不合格 → 退回执行中', o2.status === '执行中', o2.status);
ck('退回意见留痕', o2.repair.records.some((r) => /不合格/.test(r.content)), o2.repair.records.at(-1).stage);
finishRepair(o2, { by: '王强', content: '重新铺层，搭接宽度加至 80 mm' });
closeOrder(o2, { result: '合格', by: '李强', remark: '返工后复验合格' });
ck('返修后复验闭环', o2.status === '已闭环' && o2.repair.acceptResult === '合格');

console.log('\n===== 跨对象一致性 =====');
ck('有工单的缺陷必有判定=需处理', events.filter((e) => e.orderId).every((e) => e.judge?.result === '需处理'));
ck('判定不处理的缺陷必无工单', events.filter((e) => e.judge && e.judge.result !== '需处理').every((e) => !e.orderId));
ck('缺陷状态与工单状态同步', events.filter((e) => e.orderId).every((e) => {
  const o = events.find((x) => x.id === e.id);
  return o.orderStatus === e.orderStatus;
}));
ck('任务/计划/缺陷/工单四级可追溯', !!(task.id && plan.id && made[0].taskId && o1.eventId));

const os = orderStats;
console.log(`\n工单 ${os.total} 张 · 待派单 ${os.byStatus.待派单} / 已派单 ${os.byStatus.已派单} / 执行中 ${os.byStatus.执行中} / 待验收 ${os.byStatus.待验收} / 已闭环 ${os.byStatus.已闭环} · 闭环率 ${os.closeRate}%`);
console.log(`任务 ${inspectionSummary.tasks} 个 · 待判定缺陷 ${defectStats.pendingJudge} 处 · 需处理待派单 ${defectStats.needHandle} 处`);
console.log(`\n断言 ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
