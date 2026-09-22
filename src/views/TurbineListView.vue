<template>
  <div class="page">
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">机组总数</div>
          <div class="stat-tile__value">{{ turbines.length }}<em>台</em></div>
          <div class="stat-tile__sub">{{ farms.length }} 个风场 · 装机 {{ cluster.capacity }} MW</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">运行中</div>
          <div class="stat-tile__value stat-tile__value--green">{{ byStatus.run }}</div>
          <div class="stat-tile__sub">可用率 {{ ((byStatus.run / turbines.length) * 100).toFixed(1) }}%</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">故障停机</div>
          <div class="stat-tile__value stat-tile__value--red">{{ byStatus.fault }}</div>
          <div class="stat-tile__sub">需故障抢修工单</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">检修中</div>
          <div class="stat-tile__value stat-tile__value--orange">{{ byStatus.maintain }}</div>
          <div class="stat-tile__sub">计划性作业占用</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">停机备用</div>
          <div class="stat-tile__value">{{ byStatus.stop }}</div>
          <div class="stat-tile__sub">电网调度 / 限电</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">年设计利用小时</div>
          <div class="stat-tile__value">{{ cluster.avgDesignHours }}<em>h</em></div>
          <div class="stat-tile__sub">集群平均风速 {{ cluster.avgWind }} m/s</div>
        </div>
      </div>
    </AppCard>

    <div class="filters">
      <label class="filters__item"><span>所属风场</span>
        <select v-model="farm"><option value="">全部</option><option v-for="x in farms" :key="x.id" :value="x.id">{{ x.name }}</option></select>
      </label>
      <label class="filters__item"><span>机型</span>
        <select v-model="model"><option value="">全部</option><option v-for="m in modelList" :key="m" :value="m">{{ m }}</option></select>
      </label>
      <label class="filters__item"><span>运行状态</span>
        <select v-model="status"><option value="">全部</option><option v-for="(m, k) in statusMeta" :key="k" :value="k">{{ m.label }}</option></select>
      </label>
      <label class="filters__item"><span>机位编号</span>
        <input v-model.trim="kw" placeholder="输入机位编号，如 F12" style="width:180px" />
      </label>
      <button class="btn" @click="reset">重置</button>
      <span class="filters__spacer"></span>
      <span class="muted">共 {{ filtered.length }} 台机组</span>
      <button class="btn btn--primary">＋ 新增机位</button>
    </div>

    <AppCard title="机组台账" extra="机型参数取自厂商公开样本，机位坐标按场区实际排布">
      <DataTable
        :columns="columns" :rows="paged" :total="filtered.length" :page="page" :page-size="pageSize"
        clickable @update:page="page = $event" @row-click="open"
      >
        <template #cell-code="{ row }"><b class="mono">{{ row.code }}</b></template>
        <template #cell-model="{ row }">
          {{ row.model }}<div class="muted" style="font-size:11.5px">{{ row.vendor }}</div>
        </template>
        <template #cell-rated="{ row }"><span class="mono">{{ row.rated }} MW</span></template>
        <template #cell-farmName="{ row }">{{ row.farmName }}</template>
        <template #cell-hub="{ row }"><span class="mono">{{ row.hub }} / {{ row.rotor }} m</span></template>
        <template #cell-status="{ row }">
          <span class="tag" :style="tagStyle(row.status)">{{ statusMeta[row.status].label }}</span>
        </template>
        <template #cell-defects="{ row }">
          <span v-if="defectsOf(row.id)" class="mono" :class="{ warn: defectsOf(row.id) > 3 }">{{ defectsOf(row.id) }}</span>
          <span v-else class="muted">0</span>
        </template>
        <template #cell-ops="{ row }"><span class="link">详情</span></template>
      </DataTable>
    </AppCard>

    <!-- 机位详情 -->
    <AppDrawer
      v-model="drawer"
      :title="cur ? `机位 ${cur.turbine.code} · ${cur.turbine.farmName}` : ''"
      :subtitle="cur ? `${cur.turbine.serial} · ${cur.turbine.model} · ${cur.turbine.vendor}` : ''"
      :width="900"
    >
      <template v-if="cur">
        <div class="tstat">
          <div v-for="o in cur.overview" :key="o.label" class="tstat__cell">
            <b :class="{ warn: o.label.includes('危急') && o.value > 0 }">{{ o.value }}</b>
            <span>{{ o.label }}</span>
          </div>
        </div>

        <div class="sec-title">实时遥测（SCADA / CMS）</div>
        <dl class="kv kv--3">
          <div><dt>运行状态</dt><dd><span class="tag" :style="tagStyle(cur.turbine.status)">{{ statusMeta[cur.turbine.status].label }}</span></dd></div>
          <div><dt>风速</dt><dd class="mono">{{ cur.turbine.wind }} m/s</dd></div>
          <div><dt>有功功率</dt><dd class="mono">{{ cur.turbine.power }} MW / {{ cur.turbine.rated }} MW</dd></div>
          <div><dt>转速</dt><dd class="mono">{{ cur.turbine.rpm }} rpm</dd></div>
          <div><dt>桨距角</dt><dd class="mono">{{ cur.turbine.pitch }}°</dd></div>
          <div><dt>偏航角</dt><dd class="mono">{{ cur.turbine.yaw }}°</dd></div>
          <div><dt>齿轮箱油温</dt><dd class="mono">{{ cur.turbine.gearboxTemp }} ℃</dd></div>
          <div><dt>发电机轴承温度</dt><dd class="mono">{{ cur.turbine.bearingTemp }} ℃</dd></div>
          <div><dt>轴承振动</dt><dd class="mono">{{ cur.turbine.vib }} mm/s</dd></div>
          <div><dt>当日发电量</dt><dd class="mono">{{ cur.turbine.todayGen }} MWh</dd></div>
          <div><dt>可利用率</dt><dd class="mono">{{ cur.turbine.availability }}%</dd></div>
          <div><dt>设计年利用小时</dt><dd class="mono">{{ cur.turbine.designHours }} h</dd></div>
        </dl>

        <div class="sec-title" style="margin-top:16px">近 24 小时功率与风速</div>
        <div class="chart-box chart-box--sm"><Chart :option="chartOption" /></div>

        <div class="sec-title" style="margin-top:16px">机组档案</div>
        <dl class="kv kv--3">
          <div><dt>机位编号</dt><dd class="mono">{{ cur.turbine.code }}</dd></div>
          <div><dt>集电线路</dt><dd class="mono">{{ cur.turbine.feeder }}</dd></div>
          <div><dt>经纬度</dt><dd class="mono">{{ cur.turbine.lng }}, {{ cur.turbine.lat }}</dd></div>
          <div><dt>轮毂高度</dt><dd class="mono">{{ cur.turbine.hub }} m</dd></div>
          <div><dt>叶轮直径</dt><dd class="mono">{{ cur.turbine.rotor }} m</dd></div>
          <div><dt>传动形式</dt><dd>{{ cur.turbine.gen }}</dd></div>
          <div><dt>投运日期</dt><dd class="mono">{{ cur.turbine.commissioned }}</dd></div>
          <div><dt>整机序列号</dt><dd class="mono">{{ cur.turbine.serial }}</dd></div>
          <div><dt>本月巡检</dt><dd class="mono">{{ cur.sorties.length }} 架次</dd></div>
        </dl>

        <div class="sec-title" style="margin-top:16px">缺陷记录（{{ cur.events.length }}）</div>
        <table class="lut">
          <thead><tr><th style="width:130px">编号</th><th style="width:130px">类型</th><th style="width:70px">等级</th><th>位置</th><th style="width:110px">发现时间</th><th style="width:80px">状态</th><th style="width:60px"></th></tr></thead>
          <tbody>
            <tr v-for="e in cur.events.slice(0, 12)" :key="e.id">
              <td class="mono">{{ e.id }}</td>
              <td>{{ e.type }}</td>
              <td><LevelTag :level="e.level" /></td>
              <td class="muted">{{ e.pos }}</td>
              <td class="mono">{{ fmt(e.foundAt) }}</td>
              <td>{{ e.status }}</td>
              <td><span class="link" @click="openDefect(e)">详情</span></td>
            </tr>
            <tr v-if="!cur.events.length"><td colspan="7" class="empty-state">该机位无缺陷记录</td></tr>
          </tbody>
        </table>

        <div class="sec-title" style="margin-top:16px">工单记录（{{ cur.orders.length }}）</div>
        <table class="lut">
          <thead><tr><th style="width:150px">工单号</th><th style="width:110px">类别</th><th>作业内容</th><th style="width:100px">班组</th><th style="width:110px">计划完工</th><th style="width:80px">状态</th></tr></thead>
          <tbody>
            <tr v-for="o in cur.orders.slice(0, 10)" :key="o.id">
              <td class="mono">{{ o.code }}</td>
              <td>{{ o.category }}</td>
              <td>{{ o.type }}</td>
              <td>{{ o.team || '—' }}</td>
              <td class="mono">{{ fmtDate(o.planEnd) }}</td>
              <td>{{ o.status }}</td>
            </tr>
            <tr v-if="!cur.orders.length"><td colspan="6" class="empty-state">该机位无工单记录</td></tr>
          </tbody>
        </table>

        <div class="sec-title" style="margin-top:16px">巡检记录</div>
        <table class="lut">
          <thead><tr><th style="width:110px">架次号</th><th style="width:120px">航线</th><th style="width:80px">设备</th><th style="width:70px">飞手</th><th style="width:120px">起飞时间</th><th style="width:70px">时长</th><th style="width:60px">影像</th></tr></thead>
          <tbody>
            <tr v-for="s in cur.sorties.slice(0, 8)" :key="s.id">
              <td class="mono">{{ s.id }}</td>
              <td>{{ s.routeName }}</td>
              <td>{{ s.droneId }}</td>
              <td>{{ s.pilot }}</td>
              <td class="mono">{{ fmt(s.at) }}</td>
              <td class="mono">{{ s.minutes }} min</td>
              <td class="mono">{{ s.photos }}</td>
            </tr>
            <tr v-if="!cur.sorties.length"><td colspan="7" class="empty-state">本月暂无巡检记录</td></tr>
          </tbody>
        </table>
      </template>
    </AppDrawer>

    <AppDrawer v-model="defectDrawer" :title="curDefect ? `${curDefect.type} · ${curDefect.turbineCode}` : ''" subtitle="缺陷详情" :width="860">
      <DefectDetail :defect="curDefect" />
    </AppDrawer>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import AppCard from '../components/AppCard.vue';
import AppDrawer from '../components/AppDrawer.vue';
import DataTable from '../components/DataTable.vue';
import DefectDetail from '../components/DefectDetail.vue';
import LevelTag from '../components/LevelTag.vue';
import Chart from '../screen/Chart.vue';
import { turbines, farms, statusMeta, clusterSummary as cluster } from '../mock/farm.js';
import { turbines as sceneTurbines, turbineProfile } from '../mock/data.js';
import { defectCountByTurbine } from '../mock/defect.js';
import { turbineSeries } from '../mock/scada.js';

const farm = ref('');
const model = ref('');
const status = ref('');
const kw = ref('');
const page = ref(1);
const pageSize = 12;
const drawer = ref(false);
const cur = ref(null);
const defectDrawer = ref(false);
const curDefect = ref(null);

const modelList = [...new Set(turbines.map((t) => t.model))];
const byStatus = computed(() => ({
  run: turbines.filter((t) => t.status === 'run').length,
  fault: turbines.filter((t) => t.status === 'fault').length,
  maintain: turbines.filter((t) => t.status === 'maintain').length,
  stop: turbines.filter((t) => t.status === 'stop').length,
}));
const filtered = computed(() => turbines.filter((t) =>
  (!farm.value || t.farmId === farm.value)
  && (!model.value || t.model === model.value)
  && (!status.value || t.status === status.value)
  && (!kw.value || t.code.toLowerCase().includes(kw.value.toLowerCase()) || t.id.toLowerCase().includes(kw.value.toLowerCase())),
));
watch([farm, model, status, kw], () => { page.value = 1; });
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize));

const columns = [
  { key: 'code', title: '机位', width: 70 },
  { key: 'model', title: '机型', width: 150 },
  { key: 'rated', title: '额定容量', width: 96 },
  { key: 'farmName', title: '所属风场', width: 140 },
  { key: 'hub', title: '塔筒 / 叶轮', width: 120 },
  { key: 'feeder', title: '集电线路', width: 90 },
  { key: 'commissioned', title: '投运日期', width: 96 },
  { key: 'status', title: '状态', width: 84 },
  { key: 'windSpeed', title: '风速', width: 90 },
  { key: 'power', title: '有功功率', width: 96 },
  { key: 'defects', title: '在办缺陷', width: 90 },
  { key: 'ops', title: '操作', width: 70 },
];

const chartOption = computed(() => {
  const t = cur.value?.turbine;
  if (!t) return {};
  // 用场景机组对象驱动时序（含 modelSpec）
  const scene = sceneTurbines.find((x) => x.fullId === t.id) || { id: t.code, modelSpec: null };
  const full = turbines.find((x) => x.id === t.id);
  const data = turbineSeries({ ...full, id: full.id }, { hours: 24, stepMin: 30 });
  return {
    grid: { left: 44, right: 44, top: 28, bottom: 24 },
    tooltip: { trigger: 'axis' },
    legend: { data: ['风速 m/s', '有功 MW'], textStyle: { color: '#6b7c93', fontSize: 11 }, top: 0 },
    xAxis: {
      type: 'category',
      data: data.map((d) => `${String(d.t.getHours()).padStart(2, '0')}:${String(d.t.getMinutes()).padStart(2, '0')}`),
      axisLabel: { color: '#98a6b7', fontSize: 10, interval: 5 },
      axisLine: { lineStyle: { color: '#dfe6ee' } },
      axisTick: { show: false },
    },
    yAxis: [
      { type: 'value', name: 'm/s', nameTextStyle: { color: '#98a6b7', fontSize: 10 }, splitLine: { lineStyle: { color: '#eef2f5' } }, axisLabel: { color: '#98a6b7', fontSize: 10 } },
      { type: 'value', name: 'MW', nameTextStyle: { color: '#98a6b7', fontSize: 10 }, splitLine: { show: false }, axisLabel: { color: '#98a6b7', fontSize: 10 } },
    ],
    series: [
      { name: '风速 m/s', type: 'line', smooth: true, symbol: 'none', data: data.map((d) => d.wind), lineStyle: { color: '#7c3aed', width: 1.6 } },
      { name: '有功 MW', type: 'line', smooth: true, symbol: 'none', yAxisIndex: 1, data: data.map((d) => d.power), lineStyle: { color: '#1668dc', width: 2 }, areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(22,104,220,0.22)' }, { offset: 1, color: 'rgba(22,104,220,0.01)' }] } } },
    ],
  };
});

function defectsOf(id) { return defectCountByTurbine[id] || 0; }
function tagStyle(s) {
  const c = statusMeta[s].color;
  return { color: c, background: c + '1a', borderColor: c + '55' };
}
function fmt(d) {
  const x = new Date(d);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(x.getMonth() + 1)}-${p(x.getDate())} ${p(x.getHours())}:${p(x.getMinutes())}`;
}
function fmtDate(d) {
  const x = new Date(d);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(x.getMonth() + 1)}-${p(x.getDate())}`;
}
function open(row) {
  cur.value = turbineProfile(row.id);
  drawer.value = true;
}
function openDefect(e) { curDefect.value = e; defectDrawer.value = true; }
function reset() { farm.value = ''; model.value = ''; status.value = ''; kw.value = ''; page.value = 1; }
</script>

<style scoped>
.tstat { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 16px; }
.tstat__cell { background: #f7fafc; border-radius: 8px; padding: 12px; text-align: center; }
.tstat__cell b { display: block; font-size: 22px; color: #1668dc; font-family: 'DIN Alternate', 'Bahnschrift', sans-serif; }
.tstat__cell b.warn { color: #ff4d5e; }
.tstat__cell span { font-size: 11.5px; color: #98a6b7; }
.lut { width: 100%; border-collapse: collapse; font-size: 12px; }
.lut th { text-align: left; color: #98a6b7; font-weight: 400; padding: 6px 8px; background: #f7f9fb; }
.lut td { padding: 7px 8px; border-bottom: 1px solid #f2f5f8; color: #45566b; }
.mono { font-variant-numeric: tabular-nums; }
.warn { color: #f59e0b; font-weight: 600; }
</style>
