<template>
  <div class="page">
    <AppCard flat>
      <div class="stat-grid stat-grid--4">
        <div class="stat-tile">
          <div class="stat-tile__label">本周排班班次</div>
          <div class="stat-tile__value">{{ schedules.length }}</div>
          <div class="stat-tile__sub">7 天 × 3 个作业时段</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">计划巡检机位</div>
          <div class="stat-tile__value stat-tile__value--blue">{{ planTotal }}<em>台</em></div>
          <div class="stat-tile__sub">覆盖 {{ coveredFarms }} 个风场</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">已完成班次</div>
          <div class="stat-tile__value stat-tile__value--green">{{ doneCount }}</div>
          <div class="stat-tile__sub">执行中 {{ doingCount }} · 待执行 {{ planCount }}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">今日可飞窗口</div>
          <div class="stat-tile__value">{{ flightCondition.usableMinutes }}<em>min</em></div>
          <div class="stat-tile__sub">{{ flightCondition.weather }} · 风速 {{ flightCondition.todayWind }} m/s（限飞 {{ flightCondition.limit }}）</div>
        </div>
      </div>
    </AppCard>

    <AppCard title="巡检排班周视图" extra="周一至周五全天排班，周末保留应急值守">
      <div class="wk">
        <div class="wk__head">
          <span class="wk__slot-head">作业时段</span>
          <div v-for="d in weekDays" :key="d.date" class="wk__day-head" :class="{ today: d.today }">
            <b>{{ d.week }}</b>
            <span class="mono">{{ d.date.slice(5) }}</span>
          </div>
        </div>
        <div v-for="slot in slots" :key="slot" class="wk__row">
          <span class="wk__slot mono">{{ slot }}</span>
          <div
            v-for="d in weekDays" :key="d.date + slot"
            class="wk__cell" :class="{ empty: !cellOf(d.date, slot) }"
          >
            <template v-if="cellOf(d.date, slot)">
              <div class="chip" :class="statusCls(cellOf(d.date, slot).status)">
                <b>{{ cellOf(d.date, slot).team }}</b>
                <span>{{ cellOf(d.date, slot).farmName.replace('风电场', '') }}</span>
                <span class="muted">{{ cellOf(d.date, slot).routeName }}</span>
                <span class="mono muted">{{ cellOf(d.date, slot).droneId }} · {{ cellOf(d.date, slot).pilot }}</span>
                <span class="chip__plan mono">计划 {{ cellOf(d.date, slot).plan }} 台</span>
              </div>
            </template>
            <span v-else class="muted" style="font-size:11.5px">—</span>
          </div>
        </div>
      </div>
    </AppCard>

    <div class="cols cols--3">
      <AppCard title="班组负荷" extra="本周班次与计划机位">
        <div v-for="t in teamLoad" :key="t.team" class="load">
          <div class="load__head"><b>{{ t.team }}</b><span class="mono">{{ t.shifts }} 班 · {{ t.plan }} 台</span></div>
          <div class="load__bar"><i :style="{ width: (t.plan / maxPlan) * 100 + '%' }"></i></div>
        </div>
      </AppCard>

      <AppCard title="无人机排班" extra="按可用状态分配">
        <div v-for="d in droneLoad" :key="d.id" class="load">
          <div class="load__head">
            <b>{{ d.id }}</b>
            <span class="mono">{{ d.shifts }} 班 · {{ d.plan }} 台</span>
          </div>
          <div class="load__bar"><i :style="{ width: (d.plan / maxDronePlan) * 100 + '%' }"></i></div>
        </div>
        <p class="muted" style="font-size:12px;margin:10px 0 0">
          UAV-04 处于离线状态（待返厂标定），本周未安排班次。
        </p>
      </AppCard>

      <AppCard title="周计划汇总">
        <dl class="kv" style="grid-template-columns:1fr">
          <div><dt>计划总机位</dt><dd class="mono">{{ planTotal }} 台</dd></div>
          <div><dt>覆盖风场</dt><dd>{{ coveredFarms }} 个</dd></div>
          <div><dt>叶片航线</dt><dd class="mono">{{ routeCount['RT-BLADE'] }} 班</dd></div>
          <div><dt>塔筒航线</dt><dd class="mono">{{ routeCount['RT-TOWER'] }} 班</dd></div>
          <div><dt>机舱航线</dt><dd class="mono">{{ routeCount['RT-NACELLE'] }} 班</dd></div>
          <div><dt>日均强度</dt><dd class="mono">{{ (planTotal / 5).toFixed(1) }} 台/工作日</dd></div>
        </dl>
      </AppCard>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import AppCard from '../../components/AppCard.vue';
import { schedules, flightCondition } from '../../mock/patrol.js';

const slots = ['08:30–11:30', '13:00–16:00', '16:00–18:00'];

const weekDays = computed(() => {
  const seen = [];
  for (const s of schedules) {
    if (!seen.find((x) => x.date === s.date)) {
      seen.push({ date: s.date, week: s.week, today: new Date(s.date).toDateString() === new Date().toDateString() });
    }
  }
  return seen;
});

function cellOf(date, slot) { return schedules.find((s) => s.date === date && s.slot === slot); }

const planTotal = computed(() => schedules.reduce((s, x) => s + x.plan, 0));
const coveredFarms = computed(() => new Set(schedules.map((s) => s.farmId)).size);
const doneCount = computed(() => schedules.filter((s) => s.status === '已完成').length);
const doingCount = computed(() => schedules.filter((s) => s.status === '执行中').length);
const planCount = computed(() => schedules.filter((s) => s.status === '待执行').length);

const teamLoad = computed(() => {
  const m = new Map();
  for (const s of schedules) {
    const g = m.get(s.team) || { team: s.team, shifts: 0, plan: 0 };
    g.shifts++; g.plan += s.plan;
    m.set(s.team, g);
  }
  return [...m.values()].sort((a, b) => b.plan - a.plan);
});
const droneLoad = computed(() => {
  const m = new Map();
  for (const s of schedules) {
    const g = m.get(s.droneId) || { id: s.droneId, shifts: 0, plan: 0 };
    g.shifts++; g.plan += s.plan;
    m.set(s.droneId, g);
  }
  return [...m.values()].sort((a, b) => b.plan - a.plan);
});
const routeCount = computed(() => {
  const m = { 'RT-BLADE': 0, 'RT-TOWER': 0, 'RT-NACELLE': 0 };
  for (const s of schedules) m[s.routeId] = (m[s.routeId] || 0) + 1;
  return m;
});
const maxPlan = computed(() => Math.max(...teamLoad.value.map((t) => t.plan), 1));
const maxDronePlan = computed(() => Math.max(...droneLoad.value.map((t) => t.plan), 1));

function statusCls(s) {
  return { 已完成: 'chip--done', 执行中: 'chip--doing', 待执行: 'chip--plan' }[s] || 'chip--plan';
}
</script>

<style scoped>
.wk { border: 1px solid #eef2f5; border-radius: 10px; overflow: hidden; }
.wk__head, .wk__row { display: grid; grid-template-columns: 96px repeat(7, 1fr); }
.wk__head { background: #f7f9fb; }
.wk__slot-head { padding: 8px 10px; font-size: 12px; color: #6b7c93; }
.wk__day-head { padding: 8px 10px; border-left: 1px solid #eef2f5; display: flex; flex-direction: column; gap: 2px; }
.wk__day-head b { font-size: 12.5px; color: #1f2d3d; }
.wk__day-head span { font-size: 11.5px; color: #98a6b7; }
.wk__day-head.today { background: #eaf2fd; }
.wk__day-head.today b { color: #1668dc; }
.wk__row { border-top: 1px solid #eef2f5; }
.wk__slot { padding: 10px; font-size: 11.5px; color: #6b7c93; background: #fbfdfe; }
.wk__cell { padding: 8px; border-left: 1px solid #eef2f5; min-height: 96px; }

.chip { border-radius: 8px; padding: 8px 10px; display: flex; flex-direction: column; gap: 2px; border: 1px solid; height: 100%; }
.chip b { font-size: 12.5px; }
.chip span { font-size: 11.5px; }
.chip__plan { margin-top: auto; font-size: 11.5px; }
.chip--done { background: #f2faf5; border-color: #c6e9d3; color: #14532d; }
.chip--done b { color: #16a34a; }
.chip--doing { background: #f5f9ff; border-color: #c4dcf8; color: #1e3a5f; }
.chip--doing b { color: #1668dc; }
.chip--plan { background: #fbfbfc; border-color: #e8edf2; color: #45566b; }
.chip .muted { color: #98a6b7; }

.load { margin-bottom: 12px; }
.load__head { display: flex; align-items: center; justify-content: space-between; font-size: 12.5px; color: #45566b; margin-bottom: 5px; }
.load__head b { color: #1f2d3d; }
.load__bar { height: 8px; border-radius: 4px; background: #eef2f5; overflow: hidden; }
.load__bar i { display: block; height: 100%; background: linear-gradient(90deg, #1668dc, #35c6de); }
.mono { font-variant-numeric: tabular-nums; }
</style>
