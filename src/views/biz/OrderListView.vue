<template>
  <div class="page">
    <FlowBar :current="flowStep" />

    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">工单总数</div>
          <div class="stat-tile__value">{{ stats.total }}</div>
          <div class="stat-tile__sub">缺陷转单 {{ defectOrders }} · 计划性作业 {{ planOrders }}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">待派单</div>
          <div class="stat-tile__value stat-tile__value--orange">{{ stats.byStatus.待派单 }}</div>
          <div class="stat-tile__sub">急需指定班组</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">执行中 / 待验收</div>
          <div class="stat-tile__value stat-tile__value--blue">{{ stats.byStatus.执行中 + stats.byStatus.待验收 }}</div>
          <div class="stat-tile__sub">现场作业与验收环节</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">已闭环</div>
          <div class="stat-tile__value stat-tile__value--green">{{ stats.byStatus.已闭环 }}</div>
          <div class="stat-tile__sub">闭环率 {{ stats.closeRate }}% · 平均 {{ stats.avgCloseDays }} 天</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">超期未闭环</div>
          <div class="stat-tile__value stat-tile__value--red">{{ stats.overdue }}</div>
          <div class="stat-tile__sub">逾期率 {{ ((stats.overdue / stats.total) * 100).toFixed(1) }}%</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">需停机作业</div>
          <div class="stat-tile__value">{{ stats.stopRequired }}</div>
          <div class="stat-tile__sub">需工作票 + 停电窗口</div>
        </div>
      </div>
    </AppCard>

    <div class="filters">
      <label class="filters__item"><span>风场</span>
        <select v-model="f.farm"><option value="">全部</option><option v-for="x in farms" :key="x.id" :value="x.id">{{ x.name }}</option></select>
      </label>
      <label class="filters__item"><span>类别</span>
        <select v-model="f.category"><option value="">全部</option><option v-for="c in categories" :key="c" :value="c">{{ c }}</option></select>
      </label>
      <label class="filters__item"><span>状态</span>
        <select v-model="f.status"><option value="">全部</option><option v-for="s in STATUSES" :key="s" :value="s">{{ s }}</option></select>
      </label>
      <label class="filters__item"><span>等级</span>
        <select v-model="f.level"><option value="">全部</option><option v-for="l in ['危急','严重','一般']" :key="l" :value="l">{{ l }}</option></select>
      </label>
      <label class="filters__item"><span>来源任务</span>
        <select v-model="f.task"><option value="">全部</option><option v-for="t in tasksWithOrders" :key="t.id" :value="t.id">{{ t.code }} · {{ t.name }}</option></select>
      </label>
      <label class="filters__item"><input v-model="f.onlyOverdue" type="checkbox" style="height:auto" /><span>仅看超期</span></label>
      <label class="filters__item"><span>机位</span><input v-model.trim="f.kw" placeholder="如 F12" style="width:100px" /></label>
      <label class="filters__item"><span>排序</span>
        <select v-model="sortBy"><option v-for="(label, key) in SORT_LABELS" :key="key" :value="key">{{ label }}</option></select>
      </label>
      <button class="btn" @click="reset">重置</button>
      <span class="filters__spacer"></span>
      <span class="muted">已筛选 {{ filtered.length }} 单</span>
    </div>

    <AppCard title="工单列表" extra="流转：待派单 → 已派单 → 执行中（维修）→ 待验收 → 已闭环">
      <DataTable
        :columns="columns" :rows="paged" :total="filtered.length" :page="page" :page-size="pageSize"
        clickable @update:page="page = $event" @row-click="open"
      >
        <template #cell-code="{ row }"><b class="mono">{{ row.code }}</b></template>
        <template #cell-category="{ row }"><span class="tag" :style="catStyle(row.category)">{{ row.category }}</span></template>
        <template #cell-turbineCode="{ row }">
          <span class="mono">{{ row.turbineCode }}</span>
          <span class="muted" style="margin-left:6px">{{ row.farmName.replace('风电场', '') }}</span>
        </template>
        <template #cell-level="{ row }"><LevelTag :level="row.level" /></template>
        <template #cell-team="{ row }">{{ row.team || '—' }}<span v-if="row.owner" class="muted"> / {{ row.owner }}</span></template>
        <template #cell-planEnd="{ row }">
          <span :class="{ overdue: row.overdue }">{{ fmt(row.planEnd) }}</span>
        </template>
        <template #cell-status="{ row }"><span class="tag" :style="statusStyle(row)">{{ row.overdue ? '超期' : row.status }}</span></template>
        <template #cell-ops="{ row }">
          <span class="link" @click.stop="open(row)">详情</span>
          <span v-if="row.status === '待派单'" class="link" style="margin-left:10px" @click.stop="open(row, 'assign')">派单</span>
          <span v-else-if="row.status === '已派单'" class="link" style="margin-left:10px" @click.stop="open(row, 'repair')">开始维修</span>
          <span v-else-if="row.status === '执行中'" class="link" style="margin-left:10px" @click.stop="finish(row)">完成维修</span>
          <span v-else-if="row.status === '待验收'" class="link" style="margin-left:10px" @click.stop="open(row, 'accept')">验收</span>
          <span v-else-if="row.overdue" class="link link--danger" style="margin-left:10px" @click.stop="remind(row)">催办</span>
          <span v-else class="muted" style="margin-left:10px">已归档</span>
        </template>
      </DataTable>
    </AppCard>

    <!-- 工单详情 -->
    <AppDrawer v-model="drawer" :title="cur ? cur.code : ''" :subtitle="cur ? `${cur.category} · ${cur.farmName} ${cur.turbineCode} · ${cur.type}` : ''" :width="880">
      <OrderDetail :order="curView" @open-defect="openDefect" />

      <!-- 第 7 步：执行人员执行维修；第 8 步：关闭维修工单 -->
      <section v-if="cur" class="rp">
        <div class="rp__head">
          <h4>维修执行与验收</h4>
          <span class="rp__stage" :style="statusStyle(cur)">{{ curStatus }}</span>
          <span v-if="curRepair.startedAt" class="muted rp__time">
            开工 {{ fmtFull(curRepair.startedAt) }} · 完工 {{ curRepair.finishedAt ? fmtFull(curRepair.finishedAt) : '—' }}
          </span>
        </div>

        <div class="rp__bar">
          <span class="rp__node" :class="{ on: curRepair.records.length > 0 }">① 开工（工作票许可）</span>
          <span class="rp__line" />
          <span class="rp__node" :class="{ on: !!curRepair.finishedAt }">② 维修作业完成</span>
          <span class="rp__line" />
          <span class="rp__node" :class="{ on: curStatus === '待验收' || curStatus === '已闭环' }">③ 提交验收</span>
          <span class="rp__line" />
          <span class="rp__node" :class="{ on: curStatus === '已闭环' }">④ 验收闭环</span>
        </div>

        <!-- 过程记录 -->
        <table v-if="curRepair.records.length" class="rp__table">
          <thead><tr><th style="width:130px">时间</th><th style="width:90px">环节</th><th style="width:70px">记录人</th><th>作业内容</th><th style="width:120px">耗材</th><th style="width:56px">工时</th></tr></thead>
          <tbody>
            <tr v-for="(r, i) in curRepair.records" :key="i">
              <td class="mono muted">{{ fmtFull(r.at) }}</td>
              <td>{{ r.stage }}</td>
              <td>{{ r.by }}</td>
              <td>{{ r.content }}</td>
              <td class="muted">{{ r.spares }}</td>
              <td class="mono">{{ r.hours ? r.hours + ' h' : '—' }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="rp__empty">尚无维修执行记录。{{ curStatus === '待派单' ? '请先派发工单。' : '执行人点击下方「开始维修」后开始记录。' }}</p>

        <!-- 验收标准：开工前即告知执行班组，验收时据此逐条判定，避免「干完才知道要求」 -->
        <div class="rp__std">
          <b>验收标准（NB/T 10561-2021）</b>
          <ul>
            <li><span>表面平整度</span>手触无凸起，2 m 直尺测量间隙 ≤ 2 mm</li>
            <li><span>固化度</span>巴氏硬度 ≥ 原材料标准值的 80 %（现场巴氏硬度计复测）</li>
            <li><span>无损探伤</span>超声波相控阵检测，修复区无脱粘、气孔及新分层</li>
            <li><span>外观与防护</span>涂层颜色与母材一致，无流挂、针孔，前缘保护层完整</li>
          </ul>
        </div>

        <!-- 验收结论 -->
        <div v-if="curRepair.acceptedAt" class="rp__accept" :class="{ ng: curRepair.acceptResult === '不合格' }">
          <b>验收结论：{{ curRepair.acceptResult }}</b>
          <span>{{ fmtFull(curRepair.acceptedAt) }} · 验收人 {{ curRepair.acceptedBy }}</span>
          <p v-if="curRepair.acceptRemark">{{ curRepair.acceptRemark }}</p>
        </div>
        <div v-else-if="curStatus === '待验收'" class="rp__hint">
          维修已完成并提交验收。验收合格后即关闭工单，机组恢复运行；验收不合格将退回班组返修。
        </div>
      </section>

      <template #footer>
        <template v-if="cur">
          <template v-if="mode === 'assign'">
            <select v-model="assignDraft.team" class="fb__sel"><option v-for="t in TEAMS" :key="t" :value="t">{{ t }}</option></select>
            <select v-model="assignDraft.owner" class="fb__sel"><option v-for="p in OWNERS" :key="p" :value="p">{{ p }}</option></select>
            <input v-model="assignDraft.planEnd" type="date" class="fb__inp" />
            <button class="btn btn--primary btn--sm" @click="doAssign">确认派单</button>
            <button class="btn btn--sm" @click="mode = ''">取消</button>
          </template>
          <template v-else-if="mode === 'repair'">
            <input v-model.trim="repairDraft.content" class="fb__inp fb__inp--wide" placeholder="开工说明（选填，默认套用标准措施）" />
            <button class="btn btn--primary btn--sm" @click="doStartRepair">开始维修并记录</button>
            <button class="btn btn--sm" @click="mode = ''">取消</button>
          </template>
          <template v-else-if="mode === 'accept'">
            <select v-model="acceptDraft.result" class="fb__sel"><option value="合格">验收合格</option><option value="不合格">验收不合格（退回返修）</option></select>
            <input v-model.trim="acceptDraft.remark" class="fb__inp fb__inp--wide" placeholder="验收意见（如：修复区平整，巴氏硬度 46，超声检测无脱粘）" />
            <button class="btn btn--primary btn--sm" @click="doAccept">提交验收结论</button>
            <button class="btn btn--sm" @click="mode = ''">取消</button>
          </template>
          <template v-else>
            <button v-if="curStatus === '待派单'" class="btn btn--primary btn--sm" @click="mode = 'assign'">派单</button>
            <button v-if="curStatus === '已派单'" class="btn btn--primary btn--sm" @click="mode = 'repair'">开始维修</button>
            <button v-if="curStatus === '执行中'" class="btn btn--primary btn--sm" @click="finish(cur)">维修完成，提交验收</button>
            <button v-if="curStatus === '待验收'" class="btn btn--primary btn--sm" @click="mode = 'accept'">验收并关闭工单</button>
            <button v-if="curStatus !== '已闭环'" class="btn btn--sm" @click="remind(cur)">催办</button>
            <button class="btn btn--sm" @click="printPermit">打印工作票</button>
          </template>
          <span class="muted fb__note">演示环境：操作仅写入前端内存数据</span>
        </template>
      </template>
    </AppDrawer>

    <AppDrawer v-model="defectDrawer" :title="curDefect ? `${curDefect.type} · ${curDefect.turbineCode}` : ''" subtitle="来源缺陷" :width="880">
      <DefectDetail :defect="curDefect" />
    </AppDrawer>

    <div v-if="toast" class="toast">{{ toast }}</div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AppCard from '../../components/AppCard.vue';
import AppDrawer from '../../components/AppDrawer.vue';
import DataTable from '../../components/DataTable.vue';
import OrderDetail from '../../components/OrderDetail.vue';
import DefectDetail from '../../components/DefectDetail.vue';
import LevelTag from '../../components/LevelTag.vue';
import FlowBar from '../../components/FlowBar.vue';
import {
  orders, orderStats, assignOrder, startRepair, finishRepair, closeOrder, rejectAccept,
  REPAIR_RECORD_TEMPLATES,
} from '../../mock/order.js';
import { events } from '../../mock/defect.js';
import { INSPECTION_TASKS, TEAMS } from '../../mock/inspection.js';
import { farms } from '../../mock/farm.js';

const route = useRoute();
const tick = ref(0);
const stats = computed(() => { tick.value; return orderStats; });
const STATUSES = ['待派单', '已派单', '执行中', '待验收', '已闭环'];
const OWNERS = ['王磊', '赵鹏', '陈晨', '孙涛', '周敏', '李强', '刘洋', '张伟'];

/* 初始筛选支持 URL 参数：闭环看板第 7/8 步会带 ?status=待派单 / ?overdue=1 跳进来，
   让用户点进来看到的就是"该派工的那批"或"逾期的那批"，而不是全部工单再自己筛 */
const f = ref({
  farm: '', category: '', status: route.query.status || '', level: '',
  task: '', onlyOverdue: route.query.overdue === '1', kw: '',
});
const page = ref(1);
const pageSize = 12;
const drawer = ref(false);
const mode = ref('');
const cur = ref(null);
const defectDrawer = ref(false);
const curDefect = ref(null);

/* 抽屉由 AppDrawer 渲染：槽内只对「响应式来源」建立依赖。
   cur 始终持有数据层里的**真实工单对象**——派单/开工/验收等写操作必须作用在它身上，
   否则改到副本上，工单列表（读的是数据层对象）永远停在旧状态。
   抽屉的刷新交给依赖 tick 的派生值：curStatus 取状态、curRepair 取维修档案、
   curView 给 OrderDetail 一份浅拷贝，任何字段变化都能重新渲染。 */
const curStatus = computed(() => { tick.value; return cur.value ? cur.value.status : ''; });
const curView = computed(() => { tick.value; return cur.value ? { ...cur.value } : null; });
const curRepair = computed(() => {
  tick.value;
  const r = cur.value?.repair;
  return r ? { ...r } : { records: [], startedAt: null, finishedAt: null, acceptedAt: null, acceptResult: null, acceptRemark: '', acceptedBy: null };
});
const toast = ref('');
let toastTimer = 0;

const assignDraft = ref({ team: TEAMS[0], owner: '王磊', planEnd: '' });
const repairDraft = ref({ content: '' });
const acceptDraft = ref({ result: '合格', remark: '' });

/* 排序口径：默认「最新创建」——巡检 → 判定 → 派单这条链路走完后，
   刚生成的工单必须出现在首行，否则演示时会以为没生成成功。
   超期单不靠排序兜底，而是靠红色高亮 + 「仅看超期」筛选单独看。 */
const SORT_LABELS = { createdAt: '最新创建', overdue: '超期优先', level: '等级优先' };
const sortBy = ref('createdAt');
const LEVEL_RANK = { 危急: 3, 严重: 2, 一般: 1 };

const categories = computed(() => [...new Set(orders.map((o) => o.category))]);
const defectOrders = computed(() => orders.filter((o) => o.eventId).length);
const planOrders = computed(() => orders.filter((o) => !o.eventId).length);
const tasksWithOrders = computed(() => INSPECTION_TASKS.filter((t) => orders.some((o) => o.taskId === t.id)));

const filtered = computed(() => {
  tick.value;
  return orders.filter((o) =>
    (!f.value.farm || o.farmId === f.value.farm)
    && (!f.value.category || o.category === f.value.category)
    && (!f.value.status || o.status === f.value.status)
    && (!f.value.level || o.level === f.value.level)
    && (!f.value.task || o.taskId === f.value.task)
    && (!f.value.onlyOverdue || o.overdue)
    && (!f.value.kw || o.turbineCode.toLowerCase().includes(f.value.kw.toLowerCase())),
  ).sort((a, b) => {
    if (sortBy.value === 'overdue') return (b.overdue - a.overdue) || (new Date(b.createdAt) - new Date(a.createdAt));
    if (sortBy.value === 'level') return (LEVEL_RANK[b.level] - LEVEL_RANK[a.level]) || (new Date(b.createdAt) - new Date(a.createdAt));
    return new Date(b.createdAt) - new Date(a.createdAt);
  });
});

watch(f, () => { page.value = 1; }, { deep: true });
watch(sortBy, () => { page.value = 1; });
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize));

const columns = [
  { key: 'code', title: '工单号', width: 158 },
  { key: 'category', title: '类别', width: 90 },
  { key: 'turbineCode', title: '机位 / 风场', width: 180 },
  { key: 'part', title: '部件', width: 60 },
  { key: 'type', title: '作业内容', width: 190 },
  { key: 'level', title: '等级', width: 68 },
  { key: 'team', title: '执行班组', width: 136 },
  { key: 'planEnd', title: '计划完工', width: 110 },
  { key: 'status', title: '状态', width: 82 },
  { key: 'ops', title: '操作', width: 150 },
];

function p2(n) { return String(n).padStart(2, '0'); }
function fmt(d) {
  const x = new Date(d);
  return `${p2(x.getMonth() + 1)}-${p2(x.getDate())} ${p2(x.getHours())}:${p2(x.getMinutes())}`;
}
function fmtFull(d) {
  if (!d) return '—';
  const x = new Date(d);
  return `${p2(x.getMonth() + 1)}-${p2(x.getDate())} ${p2(x.getHours())}:${p2(x.getMinutes())}`;
}
function iso(d) { return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; }
function catStyle(c) {
  const map = { 故障抢修: '#ff4d5e', 缺陷处理: '#1668dc', 定期维护: '#0d9488', 技改: '#7c3aed' };
  const col = map[c] || '#98a6b7';
  return { color: col, borderColor: col + '55', background: col + '14' };
}
function statusStyle(row) {
  const c = row.overdue ? '#ff4d5e' : { 待派单: '#f59e0b', 已派单: '#1668dc', 执行中: '#7c3aed', 待验收: '#0d9488', 已闭环: '#98a6b7' }[row.status] || '#98a6b7';
  return { color: c, borderColor: c + '55', background: c + '14' };
}
function say(msg) {
  toast.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.value = ''; }, 2800);
}
function open(o, m = '') {
  cur.value = o;
  mode.value = m;
  if (m === 'assign') {
    assignDraft.value = { team: o.team || TEAMS[0], owner: o.owner || '王磊', planEnd: iso(o.planEnd || new Date(Date.now() + 7 * 86400000)) };
  }
  if (m === 'repair') repairDraft.value = { content: '' };
  if (m === 'accept') acceptDraft.value = { result: '合格', remark: '' };
  drawer.value = true;
}
function openDefect(e) { curDefect.value = e; defectDrawer.value = true; }

/* 流程条高亮：工单列表横跨闭环第 7、8 步，
   「待派单」筛选态算第 7 步，其余算第 8 步（在办/在修/待验收/已闭环） */
const flowStep = computed(() => {
  void tick.value;
  return f.value.status === '待派单' ? 'order' : 'close';
});

/* 深链：闭环看板上的「处理 WO-xxx」会带 order 参数进来，直接定位到那张工单 */
function applyDeepLink() {
  const id = route.query.order;
  if (!id) return;
  const o = orders.find((x) => x.id === id || x.code === id);
  if (o) open(o);
}
watch(() => route.query.order, applyDeepLink, { immediate: true });

/* 派单 */
function doAssign() {
  const o = cur.value;
  assignOrder(o, { ...assignDraft.value, operator: 'admin' });
  tick.value++; mode.value = '';
  say(`工单 ${o.code} 已派发至 ${o.team} / ${o.owner}`);
}
/* 第 7 步：执行维修 */
function doStartRepair() {
  const o = cur.value;
  startRepair(o, {
    by: o.owner || '王磊',
    content: repairDraft.value.content || REPAIR_RECORD_TEMPLATES[o.part] || undefined,
    spares: o.spares,
    hours: 2,
  });
  tick.value++; mode.value = '';
  say(`工单 ${o.code} 已开工，执行人 ${o.owner}`);
}
function finish(o) {
  finishRepair(o, { by: o.owner || '王磊', spares: o.spares, hours: 3 });
  tick.value++; mode.value = '';
  say(`工单 ${o.code} 维修完成，已提交验收`);
}
/* 第 8 步：关闭工单 */
function doAccept() {
  const o = cur.value;
  if (acceptDraft.value.result === '合格') {
    closeOrder(o, { result: '合格', remark: acceptDraft.value.remark || '修复区平整，涂层固化达标，无损检测无脱粘与分层。', by: 'admin' });
    say(`工单 ${o.code} 验收合格，已关闭，缺陷同步闭环`);
  } else {
    rejectAccept(o, { remark: acceptDraft.value.remark || '修复区表面平整度不足，需返修。', by: 'admin' });
    say(`工单 ${o.code} 验收不合格，已退回班组返修`);
  }
  tick.value++; mode.value = '';
}
function remind(o) {
  o.remindCount = (o.remindCount || 0) + 1;
  o.lastRemindAt = new Date();
  tick.value++;
  say(`已向 ${o.team || '待派单班组'} 发送催办通知（第 ${o.remindCount} 次）`);
}
function printPermit() { say('工作票已推送至打印队列（演示环境不实际打印）'); }
function reset() { f.value = { farm: '', category: '', status: '', level: '', task: '', onlyOverdue: false, kw: '' }; }
</script>

<style scoped>
.overdue { color: #ff4d5e; font-weight: 600; }
.toast {
  position: fixed; left: 50%; bottom: 36px; transform: translateX(-50%);
  background: rgba(31, 45, 61, 0.94); color: #fff; font-size: 13px;
  padding: 10px 18px; border-radius: 8px; z-index: 1000; box-shadow: 0 6px 20px rgba(15, 28, 45, 0.25);
}
.fb__sel, .fb__inp {
  height: 30px; border: 1px solid #dce3ec; border-radius: 6px; padding: 0 8px;
  font-size: 12.5px; color: #1f2d3d; background: #fff;
}
.fb__inp { width: 130px; }
.fb__inp--wide { width: 260px; }
.fb__note { margin-left: auto; font-size: 11.5px; }

.rp { border-top: 2px solid #eef2f5; margin-top: 16px; padding-top: 14px; }
.rp__head { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; flex-wrap: wrap; }
.rp__head h4 { margin: 0; font-size: 13.5px; color: #1f2d3d; }
.rp__head h4::before { content: ''; display: inline-block; width: 3px; height: 12px; border-radius: 2px; background: linear-gradient(180deg, #1668dc, #35c6de); margin-right: 8px; vertical-align: -1px; }
.rp__time { margin-left: auto; font-size: 11.5px; }
.rp__bar { display: flex; align-items: center; margin-bottom: 14px; flex-wrap: wrap; }
.rp__node { font-size: 12px; color: #98a6b7; padding: 4px 10px; border-radius: 20px; background: #f5f8fa; border: 1px solid #e9eff5; white-space: nowrap; }
.rp__node.on { color: #16a34a; background: #eaf7f0; border-color: #bfe5cf; }
.rp__line { flex: 1; min-width: 12px; height: 1px; background: #e2e9f0; margin: 0 6px; }
.rp__table { width: 100%; border-collapse: collapse; font-size: 12px; }
.rp__table th { text-align: left; color: #98a6b7; font-weight: 400; padding: 7px 8px; background: #f7f9fb; }
.rp__table td { padding: 8px; border-bottom: 1px solid #f2f5f8; color: #45566b; line-height: 1.7; vertical-align: top; }
.rp__empty { margin: 0; font-size: 12.5px; color: #98a6b7; padding: 14px 0; }
.rp__accept { background: #eaf7f0; border: 1px solid #bfe5cf; border-radius: 8px; padding: 12px 14px; margin-top: 12px; }
.rp__accept.ng { background: #fdeef0; border-color: #f8c3c9; }
.rp__accept b { font-size: 13px; color: #15803d; }
.rp__accept.ng b { color: #d92b3d; }
.rp__accept span { margin-left: 10px; font-size: 12px; color: #6b7c93; }
.rp__accept p { margin: 6px 0 0; font-size: 12.5px; color: #45566b; line-height: 1.75; }
.rp__std { margin-top: 14px; background: #f7f9fb; border: 1px solid #e9eff5; border-radius: 8px; padding: 11px 14px; }
.rp__std b { font-size: 12.5px; color: #1f2d3d; }
.rp__std ul { margin: 7px 0 0; padding: 0; list-style: none; }
.rp__std li { font-size: 12px; color: #45566b; line-height: 1.9; }
.rp__std li span { display: inline-block; width: 84px; color: #6b7c93; }
.rp__hint { background: #f8fafc; border-radius: 8px; padding: 12px 14px; font-size: 12.5px; color: #45566b; line-height: 1.8; margin-top: 12px; }
.mono { font-variant-numeric: tabular-nums; }
</style>
