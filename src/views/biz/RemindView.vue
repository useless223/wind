<template>
  <div class="page">
    <AppCard flat>
      <div class="stat-grid stat-grid--4">
        <div class="stat-tile">
          <div class="stat-tile__label">超期未闭环</div>
          <div class="stat-tile__value stat-tile__value--red">{{ overdue.length }}</div>
          <div class="stat-tile__sub">其中危急 {{ overdue.filter((o) => o.level === '危急').length }} 单</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">3 日内到期</div>
          <div class="stat-tile__value stat-tile__value--orange">{{ soon.length }}</div>
          <div class="stat-tile__sub">需提前干预，避免转为超期</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">累计催办次数</div>
          <div class="stat-tile__value">{{ remindedTotal }}</div>
          <div class="stat-tile__sub">涉及 {{ remindedList.length }} 张工单</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">超期最长</div>
          <div class="stat-tile__value">{{ maxOverdueDays }}<em>天</em></div>
          <div class="stat-tile__sub">{{ overdue[0] ? `${overdue[0].code} · ${overdue[0].turbineCode}` : '—' }}</div>
        </div>
      </div>
    </AppCard>

    <div class="filters">
      <div class="tabs">
        <button v-for="t in tabs" :key="t.key" class="tabs__b" :class="{ on: tab === t.key }" @click="tab = t.key">
          {{ t.label }} <em>{{ t.count }}</em>
        </button>
      </div>
      <span class="filters__spacer"></span>
      <label class="filters__item"><span>通知方式</span>
        <select v-model="channel"><option>站内消息 + 短信</option><option>站内消息</option><option>企业微信 + 短信</option><option>电话通知</option></select>
      </label>
      <button class="btn btn--primary" @click="batchRemind">批量催办（{{ currentList.length }}）</button>
    </div>

    <AppCard :title="tabTitle" :extra="`数据口径：以计划完工日期判定超期`">
      <table class="rt">
        <thead>
          <tr>
            <th style="width:160px">工单号</th>
            <th style="width:150px">机位 / 风场</th>
            <th style="width:64px">等级</th>
            <th style="width:200px">作业内容</th>
            <th style="width:130px">执行班组 / 负责人</th>
            <th style="width:116px">计划完工</th>
            <th style="width:84px">超期天数</th>
            <th style="width:90px">已催办</th>
            <th style="width:130px">最近催办</th>
            <th style="width:90px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="o in currentList" :key="o.id" :class="{ hot: o.level === '危急' }" @click="open(o)">
            <td class="mono">{{ o.code }}</td>
            <td><b class="mono">{{ o.turbineCode }}</b><span class="muted" style="margin-left:6px">{{ o.farmName.replace('风电场', '') }}</span></td>
            <td><LevelTag :level="o.level" /></td>
            <td>{{ o.type }}</td>
            <td>{{ o.team || '未派单' }}{{ o.owner ? ' / ' + o.owner : '' }}</td>
            <td class="mono">{{ fmtDate(o.planEnd) }}</td>
            <td class="mono" :class="{ hotnum: daysOver(o) > 0 }">{{ daysOver(o) > 0 ? daysOver(o) : '—' }}</td>
            <td class="mono">{{ o.remindCount || 0 }}</td>
            <td class="mono muted">{{ o.lastRemindAt ? fmt(o.lastRemindAt) : '—' }}</td>
            <td><span class="link link--danger" @click.stop="remind(o)">催办</span></td>
          </tr>
          <tr v-if="!currentList.length"><td colspan="10" class="empty-state">当前分组无工单</td></tr>
        </tbody>
      </table>
    </AppCard>

    <AppDrawer v-model="drawer" :title="cur ? cur.code : ''" subtitle="催办对象与作业详情" :width="800">
      <template v-if="cur">
        <div class="sec-title">催办对象</div>
        <div class="notify">
          <div class="notify__row"><span>责任班组</span><b>{{ cur.team || '未派单' }}</b></div>
          <div class="notify__row"><span>工作负责人</span><b>{{ cur.owner || '待指派' }}</b></div>
          <div class="notify__row"><span>风场值班</span><b>{{ cur.farmName }} 中控室</b></div>
          <div class="notify__row"><span>通知方式</span><b>{{ channel }}</b></div>
        </div>
        <div class="sec-title" style="margin-top:16px">催办话术模板</div>
        <pre class="tmpl">{{ template }}</pre>
        <div class="sec-title" style="margin-top:16px">最近催办记录</div>
        <p v-if="cur.remindCount" class="muted">
          已催办 {{ cur.remindCount }} 次，最近一次 {{ fmt(cur.lastRemindAt) }}，状态：已送达（{{ channel }}）
        </p>
        <p v-else class="muted">尚无催办记录</p>
        <div class="sec-title" style="margin-top:16px">工单详情</div>
        <OrderDetail :order="cur" />
      </template>
      <template #footer>
        <button class="btn btn--primary btn--sm" @click="remind(cur)">发送催办</button>
        <button class="btn btn--sm" @click="remind(cur); drawer = false">催办并关闭</button>
        <span class="muted" style="margin-left:auto;font-size:11.5px">演示环境：操作仅写入前端内存数据</span>
      </template>
    </AppDrawer>

    <div v-if="toast" class="toast">{{ toast }}</div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import AppCard from '../../components/AppCard.vue';
import AppDrawer from '../../components/AppDrawer.vue';
import OrderDetail from '../../components/OrderDetail.vue';
import LevelTag from '../../components/LevelTag.vue';
import { orders } from '../../mock/order.js';

const tab = ref('overdue');
const channel = ref('站内消息 + 短信');
const drawer = ref(false);
const cur = ref(null);
const toast = ref('');
let timer = 0;

const openOrders = computed(() => orders.filter((o) => o.status !== '已闭环'));
const overdue = computed(() => openOrders.value.filter((o) => o.overdue)
  .sort((a, b) => new Date(a.planEnd) - new Date(b.planEnd)));
const soon = computed(() => openOrders.value.filter((o) => !o.overdue && daysOver(o) >= -3)
  .sort((a, b) => new Date(a.planEnd) - new Date(b.planEnd)));
const remindedList = computed(() => orders.filter((o) => o.remindCount > 0)
  .sort((a, b) => new Date(b.lastRemindAt) - new Date(a.lastRemindAt)));
const remindedTotal = computed(() => orders.reduce((s, o) => s + (o.remindCount || 0), 0));
const maxOverdueDays = computed(() => Math.max(0, ...overdue.value.map((o) => daysOver(o))));

const tabs = computed(() => [
  { key: 'overdue', label: '超期未闭环', count: overdue.value.length },
  { key: 'soon', label: '3 日内到期', count: soon.value.length },
  { key: 'reminded', label: '已催办记录', count: remindedList.value.length },
]);
const currentList = computed(() => ({ overdue: overdue.value, soon: soon.value, reminded: remindedList.value }[tab.value]));
const tabTitle = computed(() => ({ overdue: '超期工单', soon: '临期工单', reminded: '催办记录' }[tab.value]));

const template = computed(() => {
  const o = cur.value;
  if (!o) return '';
  return `【风电智慧养护平台 · 工单催办】
工单号：${o.code}（${o.category}）
设备：${o.farmName} ${o.turbineCode}（${o.model}）
作业内容：${o.type} — ${o.part}
缺陷等级：${o.level}
计划完工：${fmtDate(o.planEnd)}，已超期 ${Math.max(0, daysOver(o))} 天
安全要求：${o.needStop ? `需停机作业，停电窗口 ${o.powerOffWindow}，工作票 ${o.workPermit || '待签发'}` : '可在线处理'}
请责任人于 2 小时内反馈处理计划与预计完工时间。`;
});

function daysOver(o) {
  return Math.floor((Date.now() - new Date(o.planEnd)) / 86400000);
}
function fmt(d) {
  const x = new Date(d);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(x.getMonth() + 1)}-${p(x.getDate())} ${p(x.getHours())}:${p(x.getMinutes())}`;
}
function fmtDate(d) {
  const x = new Date(d);
  const p = (n) => String(n).padStart(2, '0');
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
}
function say(msg) {
  toast.value = msg;
  clearTimeout(timer);
  timer = setTimeout(() => { toast.value = ''; }, 2600);
}
function remind(o) {
  if (!o) return;
  o.remindCount = (o.remindCount || 0) + 1;
  o.lastRemindAt = new Date();
  if (cur.value?.id === o.id) cur.value = { ...o };
  say(`已通过「${channel.value}」向 ${o.team || '待派单班组'} 发送催办（第 ${o.remindCount} 次）`);
}
function batchRemind() {
  const list = currentList.value;
  if (!list.length) { say('当前分组没有需要催办的工单'); return; }
  for (const o of list) remind(o);
  say(`已批量催办 ${list.length} 张工单`);
}
function open(o) { cur.value = o; drawer.value = true; }
</script>

<style scoped>
.tabs { display: flex; gap: 6px; }
.tabs__b {
  height: 32px; padding: 0 14px; border-radius: 6px; cursor: pointer;
  border: 1px solid #dce3ec; background: #fff; color: #45566b; font-size: 12.5px;
}
.tabs__b em { font-style: normal; color: #98a6b7; margin-left: 4px; }
.tabs__b.on { background: #1668dc; border-color: #1668dc; color: #fff; }
.tabs__b.on em { color: rgba(255, 255, 255, 0.75); }

.rt { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.rt th { text-align: left; padding: 9px 10px; background: #f7f9fb; color: #6b7c93; font-weight: 500; border-bottom: 1px solid #eef2f5; }
.rt td { padding: 9px 10px; border-bottom: 1px solid #f2f5f8; color: #45566b; }
.rt tbody tr { cursor: pointer; }
.rt tbody tr:hover { background: #f7fafd; }
.rt tbody tr.hot { background: #fff8f8; }
.hotnum { color: #ff4d5e; font-weight: 600; }
.mono { font-variant-numeric: tabular-nums; }

.notify { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.notify__row { background: #f7fafc; border-radius: 8px; padding: 9px 12px; font-size: 12.5px; }
.notify__row span { display: block; font-size: 11.5px; color: #98a6b7; }
.notify__row b { color: #1f2d3d; }
.tmpl {
  margin: 0; background: #f7fafc; border: 1px dashed #dce3ec; border-radius: 8px;
  padding: 12px; font-size: 12.5px; color: #45566b; line-height: 1.8;
  white-space: pre-wrap; font-family: inherit;
}
.toast {
  position: fixed; left: 50%; bottom: 36px; transform: translateX(-50%);
  background: rgba(31, 45, 61, 0.94); color: #fff; font-size: 13px;
  padding: 10px 18px; border-radius: 8px; z-index: 1000; box-shadow: 0 6px 20px rgba(15, 28, 45, 0.25);
}
</style>
