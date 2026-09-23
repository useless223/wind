<template>
  <div class="page">
    <FlowBar current="plan" />

    <!-- 筛选 -->
    <div class="filters">
      <label class="filters__item"><span>风场</span>
        <select v-model="farm"><option value="">全部</option><option value="ALL">坝上风电集群</option><option v-for="x in farms" :key="x.id" :value="x.id">{{ x.name }}</option></select>
      </label>
      <label class="filters__item"><span>周期</span>
        <select v-model="cycle"><option value="">全部</option><option>每月</option><option>每季度</option></select>
      </label>
      <label class="filters__item"><span>优先级</span>
        <select v-model="priority"><option value="">全部</option><option>常规</option><option>重点</option></select>
      </label>
      <button class="btn" @click="farm = ''; cycle = ''; priority = ''">重置</button>
      <span class="filters__spacer"></span>
      <span class="muted">共 {{ filtered.length }} 个计划</span>
      <button class="btn btn--primary" @click="openForm">＋ 新建巡检计划</button>
    </div>

    <!-- 计划表 -->
    <AppCard title="巡检计划" extra="计划下发后自动生成巡检任务与排班">
      <div class="pt__scroll">
      <table class="pt">
        <thead>
          <tr>
            <th style="width:78px">计划编号</th>
            <th style="width:214px">计划名称</th>
            <th style="width:140px">风场</th>
            <th style="width:118px">航线</th>
            <th style="width:62px">周期</th>
            <th style="width:110px">范围</th>
            <th style="width:62px">优先级</th>
            <th style="width:170px">执行期</th>
            <th style="width:126px">班组 / 设备</th>
            <th style="width:104px">任务</th>
            <th style="width:78px">状态</th>
            <th style="width:132px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in filtered" :key="p.id" @click="open(p)">
            <td class="mono">{{ p.id }}</td>
            <td><b>{{ p.name }}</b><div class="muted mono" style="font-size:11.5px">{{ p.code }}</div></td>
            <td>{{ p.farmName }}</td>
            <td>{{ p.routeName }}</td>
            <td>{{ p.cycle }}</td>
            <td class="mono">{{ p.scope }} 台</td>
            <td>
              <span class="tag" :style="p.priority === '重点' ? { color: '#7c3aed', borderColor: '#ddd0fb', background: '#f3eefe' } : { color: '#6b7c93', borderColor: '#dfe6ee', background: '#f5f8fa' }">{{ p.priority }}</span>
            </td>
            <td class="mono muted">{{ p.start }} ~ {{ p.end }}</td>
            <td>{{ p.team }}<div class="muted" style="font-size:11.5px">{{ p.droneId }}</div></td>
            <td class="mono">{{ p.taskIds.length }} 个</td>
            <td><span class="tag" :style="planStatusStyle(p)">{{ planStatus(p) }}</span></td>
            <td @click.stop>
              <span class="link" @click="open(p)">详情</span>
              <span class="link" style="margin-left:10px" @click="launch(p)">下发计划</span>
            </td>
          </tr>
          <tr v-if="!filtered.length"><td colspan="12" class="empty-state">无匹配计划</td></tr>
        </tbody>
      </table>
      </div>
    </AppCard>

    <!-- 航线模板：属于配置型内容。
         原来摆在首屏最上方，把"计划列表"这个真正的工作对象挤到折叠线以下，
         进来第一眼看到的是一堆只在新建计划时才用到的常量，故下移至列表之后。 -->
    <AppCard title="航线模板" extra="叶片 / 塔筒 / 机舱 / 场区四类标准作业航线">
      <div class="tpl">
        <div v-for="t in ROUTE_TEMPLATES" :key="t.id" class="tpl__card">
          <div class="tpl__head">
            <b>{{ t.name }}</b>
            <span class="tag" style="color:#1668dc;border-color:#c4dcf8;background:#eaf2fd">{{ t.object }}</span>
          </div>
          <p class="tpl__desc">{{ t.desc }}</p>
          <dl class="tpl__kv">
            <div><dt>覆盖范围</dt><dd>{{ t.partScope }}</dd></div>
            <div><dt>单机时长</dt><dd class="mono">{{ t.minutes[0] }}~{{ t.minutes[1] }} min</dd></div>
            <div><dt>单机影像</dt><dd class="mono">{{ t.photos[0] }}~{{ t.photos[1] }} 张</dd></div>
            <div><dt>飞行高度</dt><dd>{{ t.altitude }}</dd></div>
            <div><dt>识别模型</dt><dd>{{ t.model }}</dd></div>
            <div><dt>模板编号</dt><dd class="mono">{{ t.id }}</dd></div>
          </dl>
        </div>
      </div>
    </AppCard>

    <!-- 新建计划表单 -->
    <AppDrawer v-model="form" title="新建巡检计划" subtitle="按 NB/T 10593-2021 制定叶片巡检周期计划" :width="720">
      <div class="fm">
        <div class="fm__row">
          <label class="fm__item"><span>受检风场 <i>*</i></span>
            <select v-model="draft.farmId">
              <option v-for="x in farms" :key="x.id" :value="x.id">{{ x.name }}（{{ x.count }} 台 / {{ x.capacity }} MW）</option>
            </select>
          </label>
          <label class="fm__item"><span>航线模板 <i>*</i></span>
            <select v-model="draft.routeId">
              <option v-for="r in ROUTE_TEMPLATES" :key="r.id" :value="r.id">{{ r.name }}（{{ r.object }}）</option>
            </select>
          </label>
        </div>
        <label class="fm__item"><span>计划名称</span>
          <input v-model.trim="draft.name" :placeholder="autoName" />
        </label>
        <div class="fm__row">
          <label class="fm__item"><span>巡检周期</span>
            <select v-model="draft.cycle"><option>每月</option><option>每季度</option><option>每半年</option><option>每次</option></select>
          </label>
          <label class="fm__item"><span>优先级</span>
            <select v-model="draft.priority"><option>常规</option><option>重点</option></select>
          </label>
        </div>
        <div class="fm__row">
          <label class="fm__item"><span>执行开始 <i>*</i></span><input v-model="draft.start" type="date" /></label>
          <label class="fm__item"><span>执行结束 <i>*</i></span><input v-model="draft.end" type="date" /></label>
        </div>
        <div class="fm__row">
          <label class="fm__item"><span>执行班组</span>
            <select v-model="draft.team"><option v-for="t in TEAMS" :key="t" :value="t">{{ t }}</option></select>
          </label>
          <label class="fm__item"><span>执飞设备</span>
            <select v-model="draft.droneId"><option v-for="d in DRONES" :key="d.id" :value="d.id">{{ d.id }} · {{ d.model }}</option></select>
          </label>
        </div>
        <label class="fm__item"><span>制定依据</span>
          <input v-model.trim="draft.basis" placeholder="如：NB/T 10593-2021 规定的叶片巡检周期 + 上月缺陷复测清单" />
        </label>
        <label class="fm__item"><span>检测目的</span>
          <textarea v-model.trim="draft.purpose" rows="3" :placeholder="autoPurpose" />
        </label>

        <div class="fm__preview">
          <div class="fm__preview-h">计划预览</div>
          <dl class="kv kv--3">
            <div><dt>受检机位</dt><dd class="mono">{{ draftScope }} 台</dd></div>
            <div><dt>航线</dt><dd>{{ routeName }}</dd></div>
            <div><dt>单机工时</dt><dd class="mono">{{ routeMin }} min</dd></div>
            <div><dt>预计架次</dt><dd class="mono">{{ draftScope }} 次</dd></div>
            <div><dt>预计影像</dt><dd class="mono">{{ draftScope * routePhoto }} 张</dd></div>
            <div><dt>预计作业日</dt><dd class="mono">{{ Math.ceil(draftScope / 8) }} 天</dd></div>
          </dl>
          <div class="muted" style="margin-top:8px">按坝上地区月度有效飞行日约 22 天、单日 8 架次估算。</div>
        </div>
      </div>

      <template #footer>
        <button class="btn btn--primary btn--sm" :disabled="!canSubmit" @click="submit">创建并下发</button>
        <button class="btn btn--sm" @click="form = false">取消</button>
        <span class="muted" style="margin-left:auto;font-size:11.5px">演示环境：新建计划仅写入前端内存数据</span>
      </template>
    </AppDrawer>

    <!-- 详情抽屉 -->
    <AppDrawer v-model="drawer" :title="cur?.name || ''" :subtitle="cur ? `${cur.code} · ${cur.routeName} · ${cur.cycle}` : ''" :width="840">
      <template v-if="cur">
        <div class="stat-grid stat-grid--4" style="margin-bottom:14px">
          <div class="stat-tile"><div class="stat-tile__label">计划范围</div><div class="stat-tile__value">{{ cur.scope }}<em>台</em></div></div>
          <div class="stat-tile"><div class="stat-tile__label">已下发任务</div><div class="stat-tile__value stat-tile__value--blue">{{ curTasks.length }}<em>个</em></div></div>
          <div class="stat-tile"><div class="stat-tile__label">执行架次</div><div class="stat-tile__value">{{ taskSum.sorties }}<em>次</em></div></div>
          <div class="stat-tile"><div class="stat-tile__label">影像产出</div><div class="stat-tile__value">{{ taskSum.photos.toLocaleString() }}<em>张</em></div></div>
        </div>

        <div class="sec-title">计划信息</div>
        <dl class="kv kv--3">
          <div><dt>计划编号</dt><dd class="mono">{{ cur.id }}</dd></div>
          <div><dt>计划任务号</dt><dd class="mono">{{ cur.code }}</dd></div>
          <div><dt>风场</dt><dd>{{ cur.farmName }}</dd></div>
          <div><dt>航线模板</dt><dd>{{ cur.routeName }}（{{ cur.routeId }}）</dd></div>
          <div><dt>巡检周期</dt><dd>{{ cur.cycle }}</dd></div>
          <div><dt>优先级</dt><dd>{{ cur.priority }}</dd></div>
          <div><dt>执行班组</dt><dd>{{ cur.team }}</dd></div>
          <div><dt>执飞设备</dt><dd>{{ cur.droneId }}</dd></div>
          <div><dt>执行期</dt><dd class="mono">{{ cur.start }} ~ {{ cur.end }}</dd></div>
        </dl>

        <div class="sec-title" style="margin-top:16px">制定依据与检测目的</div>
        <p class="plan__basis"><b>制定依据：</b>{{ cur.basis }}</p>
        <p class="plan__basis"><b>检测目的：</b>{{ cur.purpose }}</p>

        <div class="sec-title" style="margin-top:16px">关联巡检任务</div>
        <table class="lut">
          <thead><tr><th style="width:96px">任务号</th><th>任务名称</th><th style="width:80px">机位</th><th style="width:64px">架次</th><th style="width:64px">缺陷</th><th style="width:80px">状态</th></tr></thead>
          <tbody>
            <tr v-for="t in curTasks" :key="t.id">
              <td class="mono">{{ t.code }}</td>
              <td>{{ t.name }}</td>
              <td class="mono">{{ st(t).executed }}/{{ st(t).planned }}</td>
              <td class="mono">{{ st(t).sorties }}</td>
              <td class="mono">{{ st(t).defects }}</td>
              <td><span class="tag" :style="taskStyle(t.status)">{{ statusLabel(t.status) }}</span></td>
            </tr>
            <tr v-if="!curTasks.length"><td colspan="6" class="empty-state">暂无关联任务，可点击下方「下发计划」生成</td></tr>
          </tbody>
        </table>
      </template>

      <template #footer>
        <template v-if="cur">
          <button class="btn btn--primary btn--sm" @click="launch(cur)">下发计划</button>
          <button class="btn btn--sm" @click="gotoTasks(cur)">查看任务列表</button>
          <span class="muted" style="margin-left:auto;font-size:11.5px">演示环境：操作仅写入前端内存数据</span>
        </template>
      </template>
    </AppDrawer>

    <div v-if="toast" class="toast">{{ toast }}</div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import AppCard from '../../components/AppCard.vue';
import AppDrawer from '../../components/AppDrawer.vue';
import FlowBar from '../../components/FlowBar.vue';
import {
  INSPECTION_PLANS, INSPECTION_TASKS as TASKS, createInspectionPlan, launchPlan, taskStats, statusStyle,
  ROUTE_TEMPLATES, routeById, TEAMS, DRONES,
} from '../../mock/inspection.js';
import { taskStatusLabel } from '../../mock/flow.js';
import { farms } from '../../mock/farm.js';

const router = useRouter();

const farm = ref('');
const cycle = ref('');
const priority = ref('');
const drawer = ref(false);
const form = ref(false);
const cur = ref(null);
const toast = ref('');
let toastTimer = 0;

const filtered = computed(() => INSPECTION_PLANS.filter((p) =>
  (!farm.value || p.farmId === farm.value)
  && (!cycle.value || p.cycle === cycle.value)
  && (!priority.value || p.priority === priority.value)));

const curTasks = computed(() => (cur.value ? cur.value.taskIds.map((id) => taskByIdLite(id)).filter(Boolean) : []));
const taskSum = computed(() => curTasks.value.reduce((s, t) => {
  const x = st(t);
  return { sorties: s.sorties + x.sorties, photos: s.photos + x.photos };
}, { sorties: 0, photos: 0 }));

function taskByIdLite(id) {
  return TASKS.find((t) => t.id === id) || null;
}

/* ---------- 新建计划草稿 ---------- */
const today = new Date();
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const draft = ref({
  farmId: farms[0].id,
  routeId: 'RT-BLADE',
  name: '',
  cycle: '每月',
  priority: '常规',
  start: iso(today),
  end: iso(new Date(today.getTime() + 6 * 86400000)),
  team: TEAMS[0],
  droneId: DRONES[0].id,
  basis: 'NB/T 10593-2021 规定的叶片巡检周期 + 上月缺陷跟踪复测清单',
  purpose: '',
});

const routeName = computed(() => routeById[draft.value.routeId]?.name || '');
const routeMin = computed(() => {
  const r = routeById[draft.value.routeId];
  return r ? `${r.minutes[0]}~${r.minutes[1]}` : '—';
});
const routePhoto = computed(() => {
  const r = routeById[draft.value.routeId];
  return r ? Math.round((r.photos[0] + r.photos[1]) / 2) : 30;
});
const draftScope = computed(() => {
  if (draft.value.farmId === 'ALL') return farms.length;
  return farms.find((x) => x.id === draft.value.farmId)?.count || 0;
});
const autoName = computed(() => `${farms.find((x) => x.id === draft.value.farmId)?.short || ''}·${routeName.value}`);
const autoPurpose = computed(() => `按 ${routeName.value} 航线对${draftScope.value} 台机位实施全覆盖检测，识别叶片外表面缺陷并跟踪历史缺陷劣化趋势。`);
const canSubmit = computed(() => draft.value.start && draft.value.end && draft.value.start <= draft.value.end);

function planStatus(p) {
  /* 「待下发」而不是「已下发」：一份计划还没生成巡检任务时，它正卡在闭环第 1 步的出口上，
     必须与"已生成任务、等待执行"区分开，否则计划列表和闭环看板第 1 步的积压数会对不上。 */
  if (!p.taskIds.length) return '待下发';
  const ts = p.taskIds.map(taskByIdLite).filter(Boolean);
  if (ts.every((t) => ['已完成', '已归档'].includes(t.status))) return '已完成';
  if (ts.some((t) => ['执行中', '待判定', '已判定'].includes(t.status))) return '执行中';
  return '已下发';
}
function planStatusStyle(p) {
  const c = { 待下发: '#f59e0b', 已下发: '#1668dc', 执行中: '#f59e0b', 已完成: '#16a34a' }[planStatus(p)] || '#98a6b7';
  return { color: c, borderColor: c + '55', background: c + '14' };
}
function taskStyle(s) { return statusStyle(s); }
function statusLabel(s) { return taskStatusLabel(s); }
function st(t) { return taskStats(t); }

function say(m) {
  toast.value = m;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.value = ''; }, 2800);
}
function openForm() {
  draft.value = { ...draft.value, name: '', purpose: '', start: iso(new Date()), end: iso(new Date(Date.now() + 6 * 86400000)) };
  form.value = true;
}
function submit() {
  const plan = createInspectionPlan({ ...draft.value });
  const task = launchPlan(plan, { batchLabel: 1 });
  form.value = false;
  say(`计划 ${plan.code} 已创建，并生成巡检任务 ${task.code}（${task.planned} 台机位）`);
  router.push({ path: '/check/execute', query: { task: task.id } });
}
function launch(p) {
  const task = launchPlan(p, { batchLabel: p.taskIds.length + 1 });
  say(`已下发计划 ${p.code}，生成巡检任务 ${task.code}（${task.planned} 台机位），并通知 ${p.team}`);
  drawer.value = false;
  router.push({ path: '/check/execute', query: { task: task.id } });
}
function open(p) { cur.value = p; drawer.value = true; }
function gotoTasks(p) { drawer.value = false; router.push({ path: '/check/tasks', query: { farm: p.farmId } }); }
</script>

<style scoped>
.tpl { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
.tpl__card { border: 1px solid #eef2f5; border-radius: 10px; padding: 12px 14px; background: #fbfdfe; }
.tpl__head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.tpl__head b { font-size: 13.5px; color: #1f2d3d; }
.tpl__desc { margin: 0 0 10px; font-size: 12px; color: #6b7c93; line-height: 1.7; min-height: 40px; }
.tpl__kv { margin: 0; display: flex; flex-direction: column; gap: 4px; }
.tpl__kv > div { display: flex; gap: 8px; font-size: 12px; }
.tpl__kv dt { flex: none; width: 62px; color: #98a6b7; margin: 0; }
.tpl__kv dd { margin: 0; color: #45566b; }

/* 12 列业务字段（编号/名称/风场/航线/周期/范围/优先级/执行期/班组设备/任务/状态/操作）
   在窄窗口下天然放不下：硬压会把「计划名称」挤到 100px 出头、每个单元格折成三四行，
   行高从 60px 涨到 85px，反而更难读。所以给它一个可读下限宽度，
   宽屏一屏看全，窄屏由外层 .pt__scroll 横向滚动兜底。 */
.pt { width: 100%; border-collapse: collapse; font-size: 12.5px; min-width: 1290px; }
.pt th { text-align: left; padding: 9px 10px; background: #f7f9fb; color: #6b7c93; font-weight: 500; border-bottom: 1px solid #eef2f5; }
.pt td { padding: 9px 10px; border-bottom: 1px solid #f2f5f8; color: #45566b; }
/* 编号 / 执行期 / 状态 / 操作 四列不折行（其余列保持可换行）。
   给所有列加 nowrap 会把次要列挤到极窄、反而把行撑得更高；
   这里只挑"内容宽度可预期"的列锁一行，行高能回到 60px 出头。 */
.pt td:first-child, .pt td:last-child, .pt td:nth-child(8), .pt td:nth-child(11) { white-space: nowrap; }
.pt__scroll { overflow-x: auto; }
.pt tbody tr { cursor: pointer; }
.pt tbody tr:hover { background: #f7fafd; }
.mono { font-variant-numeric: tabular-nums; }
.lut { width: 100%; border-collapse: collapse; font-size: 12px; }
.lut th { text-align: left; color: #98a6b7; font-weight: 400; padding: 6px 8px; background: #f7f9fb; }
.lut td { padding: 7px 8px; border-bottom: 1px solid #f2f5f8; color: #45566b; }
.plan__basis { margin: 0 0 8px; font-size: 12.5px; color: #45566b; line-height: 1.8; }

.fm { display: flex; flex-direction: column; gap: 14px; }
.fm__row { display: flex; gap: 14px; }
.fm__row > .fm__item { flex: 1; min-width: 0; }
.fm__item { display: flex; flex-direction: column; gap: 6px; font-size: 12.5px; color: #6b7c93; }
.fm__item > span i { font-style: normal; color: #ff4d5e; }
.fm__item input, .fm__item select, .fm__item textarea {
  height: 34px; border: 1px solid #dce3ec; border-radius: 6px; padding: 0 10px;
  font-size: 12.5px; color: #1f2d3d; background: #fff; outline: none; font-family: inherit;
}
.fm__item textarea { height: auto; padding: 8px 10px; resize: vertical; line-height: 1.7; }
.fm__item input:focus, .fm__item select:focus, .fm__item textarea:focus { border-color: #1668dc; }
.fm__preview { background: #f8fafc; border-radius: 8px; padding: 12px 14px; }
.fm__preview-h { font-size: 12.5px; font-weight: 600; color: #1f2d3d; margin-bottom: 8px; }
.fm__preview .muted { font-size: 12px; color: #98a6b7; }
.toast {
  position: fixed; left: 50%; bottom: 36px; transform: translateX(-50%);
  background: rgba(31, 45, 61, 0.94); color: #fff; font-size: 13px;
  padding: 10px 18px; border-radius: 8px; z-index: 1000; box-shadow: 0 6px 20px rgba(15, 28, 45, 0.25);
}
@media (max-width: 1400px) { .tpl { grid-template-columns: repeat(2, 1fr); } }
</style>
