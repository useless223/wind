<template>
  <div class="page">
    <!-- 指标 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">集群平均健康度</div>
          <div class="stat-tile__value" :class="avgClass">{{ h.avg }}<em>分</em></div>
          <div class="stat-tile__sub">按 {{ h.total }} 台机组加权</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">预警及以上</div>
          <div class="stat-tile__value stat-tile__value--red">{{ h.watch }}<em>台</em></div>
          <div class="stat-tile__sub">需专项检查或立即消缺</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">健康度低于 82 占比</div>
          <div class="stat-tile__value stat-tile__value--orange">{{ h.lowRate }}<em>%</em></div>
          <div class="stat-tile__sub">低于「良」的机组比例</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">存在在办缺陷</div>
          <div class="stat-tile__value">{{ h.withDefect }}<em>台</em></div>
          <div class="stat-tile__sub">平均 {{ avgOpen }} 项/台</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">平均可用率</div>
          <div class="stat-tile__value stat-tile__value--green">{{ h.availability }}<em>%</em></div>
          <div class="stat-tile__sub">SCADA 统计口径</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">最优 / 最差机组</div>
          <div class="stat-tile__value" style="font-size:17px">{{ h.best.id }} / {{ h.worst.id }}</div>
          <div class="stat-tile__sub">{{ h.best.score }} 分 / {{ h.worst.score }} 分</div>
        </div>
      </div>
    </AppCard>

    <!-- 分布 + 排行 -->
    <div class="cols cols--3">
      <AppCard title="健康度分档分布" extra="全集群机组">
        <div class="chart-box chart-box--sm"><Chart :option="bandOption" /></div>
      </AppCard>
      <AppCard title="风场健康度排行" extra="平均分（越高越好）">
        <div class="chart-box chart-box--sm"><Chart :option="farmOption" /></div>
      </AppCard>
      <AppCard title="机型（厂商）健康度" extra="按厂商平均分">
        <DataTable :columns="vendorColumns" :rows="vendorHealthRank" :total="vendorHealthRank.length" :page="1" :page-size="10" :show-pager="false">
          <template #cell-vendor="{ row }"><b>{{ row.vendor }}</b></template>
          <template #cell-avg="{ row }">
            <div class="bar"><i :style="{ width: row.avg + '%', background: scoreColor(row.avg) }"></i><span>{{ row.avg }}</span></div>
          </template>
        </DataTable>
      </AppCard>
    </div>

    <!-- 明细 -->
    <AppCard title="机组健康度明细" :extra="`共 ${filtered.length} 台 · 按分数升序，最差机位优先`">
      <div class="filters filters--inline">
        <label class="filters__item"><span>风场</span>
          <select v-model="f.farm">
            <option value="">全部</option>
            <option v-for="x in farmHealthRank" :key="x.farmId" :value="x.farmId">{{ x.name }}</option>
          </select>
        </label>
        <label class="filters__item"><span>健康等级</span>
          <select v-model="f.grade">
            <option value="">全部</option>
            <option v-for="g in grades" :key="g" :value="g">{{ g }}</option>
          </select>
        </label>
        <label class="filters__item"><span>机型</span>
          <select v-model="f.model">
            <option value="">全部</option>
            <option v-for="m in models" :key="m" :value="m">{{ m }}</option>
          </select>
        </label>
        <label class="filters__item">
          <input v-model="onlyWatch" type="checkbox" style="height:auto" />
          <span>仅看预警与劣化</span>
        </label>
        <span class="filters__spacer"></span>
        <button class="btn btn--sm" @click="exportCsv">导出 CSV</button>
        <span class="muted">{{ filtered.length }} 台</span>
      </div>
      <DataTable :columns="columns" :rows="paged" :total="filtered.length" :page="page" :page-size="12" clickable @update:page="page = $event" @row-click="open">
        <template #cell-code="{ row }">
          <b class="mono">{{ row.code }}</b>
          <span class="muted" style="margin-left:6px">{{ row.short }}</span>
        </template>
        <template #cell-score="{ row }">
          <div class="bar"><i :style="{ width: row.score + '%', background: scoreColor(row.score) }"></i><span>{{ row.score }}</span></div>
        </template>
        <template #cell-grade="{ row }">
          <span class="tag" :style="{ color: GRADE_META[row.grade].color, borderColor: GRADE_META[row.grade].color + '55', background: GRADE_META[row.grade].color + '14' }">{{ row.grade }}</span>
        </template>
        <template #cell-openDefects="{ row }">
          <b :class="{ bad: row.byLevel.危急 || row.byLevel.严重 }">{{ row.openDefects }}</b>
          <span class="muted" style="font-size:11.5px;margin-left:4px">危{{ row.byLevel.危急 }}/严{{ row.byLevel.严重 }}/一{{ row.byLevel.一般 }}</span>
        </template>
        <template #cell-vib="{ row }">
          <span :class="{ bad: row.vib > 4.5, warn: row.vib > 2.8 && row.vib <= 4.5 }">{{ row.vib }}</span>
        </template>
        <template #cell-ops="{ row }"><span class="link">机位档案 ›</span></template>
      </DataTable>
    </AppCard>

    <!-- 评分口径 -->
    <AppCard title="健康度评分口径" extra="可复核的计算规则">
      <div class="rule">
        <div><b>基础分 100</b>，按以下因子扣分后乘以可用率系数：</div>
        <ul>
          <li>未闭环缺陷：危急 −18/项（超 3 项部分减半）、严重 −8/项（超 4 项部分减半）、一般 −0.8/项（上限 −14）</li>
          <li>轴承振动：&gt; 4.5 mm/s（ISO 10816 报警区）−10；2.8~4.5 mm/s（注意区）−4</li>
          <li>齿轮箱油温：&gt; 72 ℃ −6</li>
          <li>机组状态：故障 −12、检修 −5、停机 −4</li>
          <li>可用率系数 = 0.85 + 0.15 × 可用率/100；总扣分上限 58 分，保证分数具备区分度</li>
        </ul>
        <div class="rule__grade">
          <span v-for="(m, g) in GRADE_META" :key="g" :style="{ color: m.color, borderColor: m.color + '55', background: m.color + '12' }">
            {{ g }} ≥ {{ m.min }} 分 · {{ m.desc }}
          </span>
        </div>
      </div>
    </AppCard>

    <!-- 机位档案 -->
    <AppDrawer v-model="drawer" :title="current ? `机位 ${current.code} · 健康度 ${current.score}` : ''" :subtitle="current ? `${current.farmName} · ${current.model} · ${current.grade}` : ''" :width="1000">
      <TurbineProfile v-if="current" :turbine-id="current.id" @open-defect="openDefect" @open-order="openOrder" />
    </AppDrawer>
    <AppDrawer v-model="defectDrawer" :title="curDefect ? `${curDefect.type} · ${curDefect.code}` : ''" subtitle="缺陷事件详情" :width="860">
      <DefectDetail :defect="curDefect" @open-order="onOpenOrderFromDefect" />
    </AppDrawer>
    <AppDrawer v-model="orderDrawer" :title="curOrder ? curOrder.code : ''" subtitle="检修工单详情" :width="760">
      <OrderDetail :order="curOrder" @open-defect="onOpenDefectFromOrder" />
    </AppDrawer>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import AppCard from '../../components/AppCard.vue';
import AppDrawer from '../../components/AppDrawer.vue';
import DataTable from '../../components/DataTable.vue';
import DefectDetail from '../../components/DefectDetail.vue';
import OrderDetail from '../../components/OrderDetail.vue';
import TurbineProfile from '../../components/TurbineProfile.vue';
import Chart from '../../screen/Chart.vue';
import {
  healthSummary as h, healthList, healthBands, farmHealthRank, vendorHealthRank, GRADE_META,
} from '../../mock/analysis.js';
import { fmtYMD } from '../../mock/rng.js';

const grades = Object.keys(GRADE_META);
const models = [...new Set(healthList.map((x) => x.model))];
const avgOpen = (healthList.reduce((s, x) => s + x.openDefects, 0) / healthList.length).toFixed(2);
const avgClass = computed(() => (h.avg >= 90 ? 'stat-tile__value--green' : h.avg >= 74 ? '' : 'stat-tile__value--orange'));

const f = ref({ farm: '', grade: '', model: '' });
const onlyWatch = ref(false);

const filtered = computed(() => healthList.filter((x) => (!f.value.farm || x.farmId === f.value.farm)
  && (!f.value.grade || x.grade === f.value.grade)
  && (!f.value.model || x.model === f.value.model)
  && (!onlyWatch.value || ['预警', '劣化'].includes(x.grade))));

const page = ref(1);
const pageSize = 12;
watch([f, onlyWatch], () => { page.value = 1; }, { deep: true });
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize));

const columns = [
  { key: 'code', title: '机位', width: 140 },
  { key: 'model', title: '机型', width: 130 },
  { key: 'statusLabel', title: '机组状态', width: 92 },
  { key: 'score', title: '健康度评分', width: 190 },
  { key: 'grade', title: '等级', width: 80 },
  { key: 'openDefects', title: '在办缺陷', width: 190 },
  { key: 'vib', title: '振动 mm/s', width: 106, mono: true, align: 'right' },
  { key: 'gearboxTemp', title: '油温 ℃', width: 92, mono: true, align: 'right' },
  { key: 'availability', title: '可用率 %', width: 96, mono: true, align: 'right' },
  { key: 'power', title: '实时有功 MW', width: 116, mono: true, align: 'right' },
  { key: 'ops', title: '操作', width: 108 },
];
const vendorColumns = [
  { key: 'vendor', title: '厂商', width: 110 },
  { key: 'count', title: '台数', width: 60, mono: true, align: 'right' },
  { key: 'avg', title: '平均分', width: 130 },
  { key: 'watch', title: '预警+', width: 68, mono: true, align: 'right' },
  { key: 'defects', title: '在办缺陷', width: 82, mono: true, align: 'right' },
];

function scoreColor(v) {
  if (v >= 90) return '#16a34a';
  if (v >= 82) return '#0d9488';
  if (v >= 74) return '#f59e0b';
  if (v >= 66) return '#f97316';
  return '#ff4d5e';
}

const bandOption = computed(() => ({
  grid: { left: 76, right: 26, top: 12, bottom: 24 },
  tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
  xAxis: { type: 'value', axisLabel: { color: '#98a6b7', fontSize: 10 }, splitLine: { lineStyle: { color: '#f2f5f8' } } },
  yAxis: {
    type: 'category', data: healthBands.map((x) => x.name).reverse(),
    axisLabel: { color: '#6b7c93', fontSize: 11 }, axisLine: { lineStyle: { color: '#eef2f5' } }, axisTick: { show: false },
  },
  series: [{
    type: 'bar', data: healthBands.map((x) => x.value).reverse(), barWidth: '52%',
    label: { show: true, position: 'right', color: '#45566b', fontSize: 11, formatter: '{c} 台' },
    itemStyle: {
      borderRadius: [0, 3, 3, 0],
      color: (p) => ['#ff4d5e', '#f97316', '#f59e0b', '#0d9488', '#16a34a'][p.dataIndex],
    },
  }],
}));

const farmOption = computed(() => ({
  grid: { left: 76, right: 30, top: 12, bottom: 24 },
  tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
  xAxis: { type: 'value', min: 60, max: 100, axisLabel: { color: '#98a6b7', fontSize: 10 }, splitLine: { lineStyle: { color: '#f2f5f8' } } },
  yAxis: {
    type: 'category', data: farmHealthRank.map((x) => x.short).reverse(),
    axisLabel: { color: '#6b7c93', fontSize: 11 }, axisLine: { lineStyle: { color: '#eef2f5' } }, axisTick: { show: false },
  },
  series: [{
    type: 'bar', data: farmHealthRank.map((x) => x.avg).reverse(), barWidth: '52%',
    label: { show: true, position: 'right', color: '#45566b', fontSize: 11, formatter: '{c} 分' },
    itemStyle: { borderRadius: [0, 3, 3, 0], color: (p) => scoreColor(p.value) },
  }],
}));

const drawer = ref(false);
const defectDrawer = ref(false);
const orderDrawer = ref(false);
const current = ref(null);
const curDefect = ref(null);
const curOrder = ref(null);
function open(row) { current.value = row; drawer.value = true; }
function openDefect(row) { curDefect.value = row; defectDrawer.value = true; }
function openOrder(row) { curOrder.value = row; orderDrawer.value = true; }
function onOpenOrderFromDefect(o) { defectDrawer.value = false; curOrder.value = o; orderDrawer.value = true; }
function onOpenDefectFromOrder(d) { orderDrawer.value = false; curDefect.value = d; defectDrawer.value = true; }

function exportCsv() {
  const head = ['机位', '风场', '机型', '机组状态', '健康度', '等级', '在办缺陷', '危急', '严重', '一般', '振动mm/s', '油温℃', '可用率%'].join(',');
  const body = filtered.value.map((r) => [r.code, r.farmName, r.model, r.statusLabel, r.score, r.grade, r.openDefects, r.byLevel.危急, r.byLevel.严重, r.byLevel.一般, r.vib, r.gearboxTemp, r.availability].join(',')).join('\n');
  const blob = new Blob([`\uFEFF${head}\n${body}`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `机组健康度_${fmtYMD(new Date())}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
</script>

<style scoped>
.filters--inline { box-shadow: none; background: #fafcfd; border: 1px solid #eef2f5; padding: 10px 12px; margin-bottom: 10px; }
.bar { position: relative; height: 16px; background: #f0f4f8; border-radius: 8px; overflow: hidden; }
.bar i { position: absolute; left: 0; top: 0; bottom: 0; }
.bar span { position: absolute; left: 8px; top: 0; line-height: 16px; font-size: 11px; color: #1f2d3d; }
.bad { color: #ff4d5e; }
.warn { color: #f59e0b; }
.rule { font-size: 12.5px; color: #45566b; line-height: 1.9; }
.rule ul { margin: 6px 0 10px; padding-left: 20px; }
.rule__grade { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }
.rule__grade span { font-size: 11.5px; padding: 4px 10px; border: 1px solid; border-radius: 6px; }
</style>
