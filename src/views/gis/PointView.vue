<template>
  <div class="page">
    <!-- 指标 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">坐标点总数</div>
          <div class="stat-tile__value">{{ g.points }}<em>个</em></div>
          <div class="stat-tile__sub">覆盖 {{ g.farms }} 个风场</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">机位坐标</div>
          <div class="stat-tile__value">{{ g.turbinePoints }}<em>个</em></div>
          <div class="stat-tile__sub">含机组排布行列号</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">设施坐标</div>
          <div class="stat-tile__value">{{ g.extraPoints }}<em>个</em></div>
          <div class="stat-tile__sub">机场 / 升压站 / 测风塔 / 场界角点</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">校验状态</div>
          <div class="stat-tile__value stat-tile__value--green">{{ g.checked }}<em>个已校验</em></div>
          <div class="stat-tile__sub">RTK 实测与图纸复核一致</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">坐标系统</div>
          <div class="stat-tile__value" style="font-size:16px">CGCS2000</div>
          <div class="stat-tile__sub">大地坐标 · 经纬度十进制度</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">最近测绘</div>
          <div class="stat-tile__value" style="font-size:17px">{{ g.lastSurvey }}</div>
          <div class="stat-tile__sub">无人机 RTK + 地面控制点</div>
        </div>
      </div>
    </AppCard>

    <div class="cols cols--1-2">
      <!-- 布点总览 -->
      <AppCard title="集群布点总览" extra="按经纬度等比例投影 · 点击右侧行可定位">
        <div class="map">
          <svg viewBox="0 0 460 360">
            <g stroke="#eef3f8" stroke-width="1">
              <line v-for="i in 9" :key="'v' + i" :x1="i * 46" y1="0" :x2="i * 46" y2="360" />
              <line v-for="i in 7" :key="'h' + i" x1="0" :y1="i * 46" x2="460" :y2="i * 46" />
            </g>
            <!-- 风场围栏轮廓 -->
            <polygon v-for="f in fences" :key="f.id" :points="fencePath(f)" fill="rgba(22,104,220,0.04)" stroke="#9dc0e8" stroke-width="1.2" />
            <!-- 坐标点 -->
            <circle
              v-for="p in geoPoints" :key="p.id"
              :cx="proj(p).x" :cy="proj(p).y"
              :r="p.category === 'turbine' ? 2.4 : 4"
              :fill="COLOR[p.category]" :fill-opacity="p.id === highlight ? 1 : 0.75"
              :stroke="p.id === highlight ? '#1f2d3d' : 'none'" stroke-width="1.6"
            />
            <!-- 风场名 -->
            <text v-for="f in fences" :key="'t' + f.id" :x="proj({ lng: f.center.lng, lat: f.center.lat }).x" :y="proj({ lng: f.center.lng, lat: f.center.lat }).y - 34" class="map__label">{{ f.short }}</text>
          </svg>
          <div class="map__legend">
            <span><i :style="{ background: COLOR.turbine }"></i>机位</span>
            <span><i :style="{ background: COLOR.dock }"></i>自动机场</span>
            <span><i :style="{ background: COLOR.substation }"></i>升压站</span>
            <span><i :style="{ background: COLOR.mast }"></i>测风塔</span>
            <span><i :style="{ background: COLOR.corner }"></i>场界角点</span>
          </div>
        </div>
      </AppCard>

      <AppCard title="当前选中点" extra="点击左侧图中标记或右侧表格行">
        <div v-if="current" class="pinfo">
          <div class="pinfo__name">{{ current.name }}</div>
          <dl class="kv kv--3">
            <div><dt>类型</dt><dd>{{ current.type }}</dd></div>
            <div><dt>编号</dt><dd class="mono">{{ current.id }}</dd></div>
            <div><dt>风场</dt><dd>{{ current.farmName }}</dd></div>
            <div><dt>经度</dt><dd class="mono">{{ current.lng }}</dd></div>
            <div><dt>纬度</dt><dd class="mono">{{ current.lat }}</dd></div>
            <div><dt>海拔</dt><dd class="mono">{{ current.alt }} m</dd></div>
            <div><dt>机型</dt><dd>{{ current.model }}</dd></div>
            <div><dt>额定容量</dt><dd class="mono">{{ current.rated ? current.rated + ' MW' : '—' }}</dd></div>
            <div><dt>集电线路</dt><dd>{{ current.feeder }}</dd></div>
            <div><dt>排布</dt><dd class="mono">{{ current.row != null ? `第 ${current.row + 1} 行 / 第 ${current.col + 1} 列` : '—' }}</dd></div>
            <div><dt>校验状态</dt><dd class="green">{{ current.status }}</dd></div>
            <div><dt>测绘时间</dt><dd class="mono">{{ current.surveyAt }}</dd></div>
          </dl>
          <div v-if="current.note" class="pinfo__note">备注：{{ current.note }}</div>
          <div class="pinfo__acts">
            <button class="btn btn--sm" @click="copy(current)">复制坐标</button>
            <button v-if="current.category === 'turbine'" class="btn btn--sm" @click="goTurbine(current)">查看机位档案</button>
            <span v-if="copied" class="muted" style="font-size:11.5px">已复制到剪贴板</span>
          </div>
        </div>
        <div v-else class="empty-state">尚未选择坐标点</div>
      </AppCard>
    </div>

    <!-- 坐标表 -->
    <AppCard title="定点坐标台账" :extra="`共 ${filtered.length} 个点`">
      <div class="filters filters--inline">
        <label class="filters__item"><span>类型</span>
          <select v-model="f.type">
            <option value="">全部</option>
            <option v-for="t in types" :key="t" :value="t">{{ t }}</option>
          </select>
        </label>
        <label class="filters__item"><span>风场</span>
          <select v-model="f.farm">
            <option value="">全部</option>
            <option v-for="x in fences" :key="x.farmId" :value="x.farmId">{{ x.name }}</option>
          </select>
        </label>
        <label class="filters__item"><span>关键字</span>
          <input v-model.trim="f.kw" placeholder="机位编号 / 名称" style="width:170px" />
        </label>
        <button class="btn btn--sm" @click="reset">重置</button>
        <span class="filters__spacer"></span>
        <button class="btn btn--sm" @click="exportCsv">导出 CSV</button>
      </div>
      <DataTable :columns="columns" :rows="paged" :total="filtered.length" :page="page" :page-size="14" clickable @update:page="page = $event" @row-click="pick">
        <template #cell-name="{ row }">
          <b>{{ row.name }}</b>
          <span v-if="row.id === highlight" class="tag" style="margin-left:6px;color:#1668dc;border-color:#1668dc55;background:#1668dc14">已定位</span>
        </template>
        <template #cell-category="{ row }">
          <span class="dot" :style="{ background: COLOR[row.category] }"></span>{{ row.type }}
        </template>
        <template #cell-status="{ row }"><span class="green">{{ row.status }}</span></template>
      </DataTable>
    </AppCard>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import AppCard from '../../components/AppCard.vue';
import DataTable from '../../components/DataTable.vue';
import { geoPoints, gisSummary as g, fences } from '../../mock/gis.js';

const router = useRouter();
const COLOR = { turbine: '#21E6A1', dock: '#1668dc', substation: '#f59e0b', mast: '#7c3aed', corner: '#98a6b7' };
const types = [...new Set(geoPoints.map((p) => p.type))];

/* 全集群经纬度包围盒 → 画布投影 */
const box = computed(() => {
  const lngs = geoPoints.map((p) => p.lng);
  const lats = geoPoints.map((p) => p.lat);
  return {
    minLng: Math.min(...lngs), maxLng: Math.max(...lngs),
    minLat: Math.min(...lats), maxLat: Math.max(...lats),
  };
});
function proj(p) {
  const b = box.value;
  const pad = 26;
  const w = 460 - pad * 2;
  const h = 360 - pad * 2;
  const k = Math.min(w / (b.maxLng - b.minLng), h / (b.maxLat - b.minLat));
  return {
    x: pad + (p.lng - b.minLng) * k + (w - (b.maxLng - b.minLng) * k) / 2,
    y: 360 - pad - (p.lat - b.minLat) * k - (h - (b.maxLat - b.minLat) * k) / 2,
  };
}
function fencePath(f) {
  return f.points.map((p) => { const q = proj(p); return `${q.x.toFixed(1)},${q.y.toFixed(1)}`; }).join(' ');
}

const f = ref({ type: '', farm: '', kw: '' });
const page = ref(1);
const highlight = ref(null);
const current = ref(null);
const copied = ref(false);

const filtered = computed(() => geoPoints.filter((p) => (!f.value.type || p.type === f.value.type)
  && (!f.value.farm || p.farmId === f.value.farm)
  && (!f.value.kw || p.name.includes(f.value.kw) || p.code.toLowerCase().includes(f.value.kw.toLowerCase())
    || String(p.lng).includes(f.value.kw) || String(p.lat).includes(f.value.kw))));

watch(f, () => { page.value = 1; }, { deep: true });
const paged = computed(() => filtered.value.slice((page.value - 1) * 14, page.value * 14));

const columns = [
  { key: 'id', title: '点位编号', width: 118, mono: true },
  { key: 'name', title: '点位名称', width: 250 },
  { key: 'category', title: '类型', width: 118 },
  { key: 'farmName', title: '所属风场', width: 170 },
  { key: 'lng', title: '经度', width: 108, mono: true },
  { key: 'lat', title: '纬度', width: 108, mono: true },
  { key: 'alt', title: '海拔 m', width: 86, mono: true, align: 'right' },
  { key: 'model', title: '机型 / 设备', width: 140 },
  { key: 'feeder', title: '集电线路', width: 92, mono: true },
  { key: 'status', title: '校验状态', width: 98 },
  { key: 'surveyAt', title: '测绘时间', width: 110, mono: true },
];

function pick(row) { current.value = row; highlight.value = row.id; copied.value = false; }
function reset() { f.value = { type: '', farm: '', kw: '' }; }
function goTurbine(p) { router.push({ path: '/iot/turbines', query: { turbine: p.id } }); }
async function copy(p) {
  try {
    await navigator.clipboard.writeText(`${p.lng}, ${p.lat}`);
    copied.value = true;
  } catch {
    copied.value = false;
  }
}
function exportCsv() {
  const head = ['点位编号', '点位名称', '类型', '风场', '经度', '纬度', '海拔m', '机型', '集电线路', '校验状态', '测绘时间'].join(',');
  const body = filtered.value.map((r) => [r.id, r.name, r.type, r.farmName, r.lng, r.lat, r.alt, r.model, r.feeder, r.status, r.surveyAt].join(',')).join('\n');
  const blob = new Blob([`\uFEFF${head}\n${body}`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `定点坐标_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
</script>

<style scoped>
.map svg { width: 100%; height: auto; max-height: 420px; cursor: crosshair; }
.map__label { font-size: 10px; fill: #6b7c93; text-anchor: middle; }
.map__legend { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; font-size: 11.5px; color: #98a6b7; margin-top: 6px; }
.map__legend i { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 4px; vertical-align: middle; }
.pinfo__name { font-size: 15px; font-weight: 600; color: #1f2d3d; margin-bottom: 10px; }
.pinfo__note { font-size: 12px; color: #98a6b7; margin-top: 8px; }
.pinfo__acts { display: flex; align-items: center; gap: 10px; margin-top: 12px; }
.green { color: #16a34a; }
.dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 6px; }
.filters--inline { box-shadow: none; background: #fafcfd; border: 1px solid #eef2f5; padding: 10px 12px; margin-bottom: 10px; }
</style>
