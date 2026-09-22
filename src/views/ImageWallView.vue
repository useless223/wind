<template>
  <div class="page">
    <div class="filters">
      <label class="filters__item"><span>风场</span>
        <select v-model="f.farm"><option value="">全部</option><option v-for="x in farms" :key="x.id" :value="x.id">{{ x.name }}</option></select>
      </label>
      <label class="filters__item"><span>巡检日期</span>
        <select v-model="f.day"><option value="">全部（近 30 天）</option><option v-for="d in days" :key="d.v" :value="d.v">{{ d.label }}</option></select>
      </label>
      <label class="filters__item"><span>部件</span>
        <select v-model="f.part"><option value="">全部</option><option v-for="p in PARTS" :key="p" :value="p">{{ p }}</option></select>
      </label>
      <label class="filters__item"><span>缺陷类型</span>
        <select v-model="f.type"><option value="">全部</option><option v-for="t in typeList" :key="t" :value="t">{{ t }}</option></select>
      </label>
      <label class="filters__item"><span>审核状态</span>
        <select v-model="f.audit"><option value="">全部</option><option value="已确认">已确认</option><option value="已驳回">已驳回</option><option value="none">无检出</option></select>
      </label>
      <label class="filters__item"><span>航线</span>
        <select v-model="f.route"><option value="">全部</option><option v-for="r in ROUTE_TEMPLATES" :key="r.id" :value="r.id">{{ r.name }}</option></select>
      </label>
      <button class="btn" @click="reset">重置</button>
      <span class="filters__spacer"></span>
      <span class="muted">命中 {{ filtered.length.toLocaleString() }} 张 / 全部 {{ images.length.toLocaleString() }} 张</span>
    </div>

    <AppCard title="巡检影像" :extra="`机队 ${DRONES.length} 架 · 近 30 天采集`">
      <template #actions>
        <label class="batch__check"><input type="checkbox" :checked="allChecked" @change="toggleAll" /> 全选本页</label>
        <button class="btn btn--sm">批量审核</button>
        <button class="btn btn--sm btn--danger">批量删除</button>
      </template>

      <div class="grid">
        <div v-for="img in paged" :key="img.id" class="shot">
          <label class="shot__check"><input v-model="checked" type="checkbox" :value="img.id" /></label>
          <DefectThumb
            class="shot__img"
            :part="img.aiPart"
            :box="img.box || undefined"
            :level-of="img.level"
            :label="img.aiType || undefined"
            :caption="`${img.turbineCode} · ${fmt(img.at)}`"
            :badge="badgeOf(img)"
            :dashed="img.auditStatus === '已驳回'"
          />
          <div class="shot__meta">
            <div class="shot__row">
              <b>{{ img.farmName.replace('风电场', '') }} {{ img.turbineCode }}</b>
              <span>{{ img.routeName }}</span>
            </div>
            <div class="shot__row shot__row--ops">
              <span class="muted">{{ img.device }}</span>
              <span v-if="img.hasDefect" class="mono muted">{{ img.aiConf.toFixed(2) }}</span>
            </div>
            <div class="shot__row shot__row--ops">
              <span class="muted" style="font-size:11.5px">{{ img.pos || '无检出区域，部位留档' }}</span>
              <span class="ops">
                <a v-if="eventOf(img)" @click="openDefect(img)">缺陷详情</a>
                <a v-else @click="openImage(img)">影像详情</a>
              </span>
            </div>
          </div>
        </div>
        <div v-if="!paged.length" class="empty-state" style="grid-column:1/-1">无匹配影像</div>
      </div>

      <div class="pager">
        <span>共 {{ filtered.length.toLocaleString() }} 条记录</span>
        <div class="pager__btns">
          <button class="btn btn--sm" :disabled="page <= 1" @click="page--">‹</button>
          <span class="mono" style="padding:0 8px">{{ page }} / {{ pageCount }}</span>
          <button class="btn btn--sm" :disabled="page >= pageCount" @click="page++">›</button>
        </div>
        <span>12 条/页</span>
      </div>
    </AppCard>

    <!-- 缺陷详情 -->
    <AppDrawer v-model="defectDrawer" :title="curEvent ? `${curEvent.type} · ${curEvent.turbineCode}` : ''" :subtitle="curEvent ? `${curEvent.code} · ${curEvent.farmName}` : ''" :width="860">
      <DefectDetail :defect="curEvent" @open-order="openOrder" />
    </AppDrawer>

    <AppDrawer v-model="orderDrawer" :title="curOrder ? curOrder.code : ''" subtitle="工单详情" :width="780">
      <OrderDetail :order="curOrder" />
    </AppDrawer>

    <!-- 无检出影像详情 -->
    <AppDrawer v-model="imageDrawer" :title="curImage ? `${curImage.turbineCode} 部位留档` : ''" :subtitle="curImage ? `${curImage.id} · ${curImage.routeName}` : ''" :width="720">
      <template v-if="curImage">
        <DefectThumb
          :part="curImage.aiPart"
          :caption="`${curImage.device} · ${fmt(curImage.at)} · 高度 ${curImage.alt}m`"
        />
        <dl class="kv" style="margin-top:14px">
          <div><dt>影像编号</dt><dd class="mono">{{ curImage.id }}</dd></div>
          <div><dt>所属架次</dt><dd class="mono">{{ curImage.sortieId }}</dd></div>
          <div><dt>风场 / 机位</dt><dd>{{ curImage.farmName }} {{ curImage.turbineCode }}</dd></div>
          <div><dt>航线模板</dt><dd>{{ curImage.routeName }}</dd></div>
          <div><dt>采集设备</dt><dd>{{ curImage.device }}</dd></div>
          <div><dt>拍摄高度</dt><dd class="mono">{{ curImage.alt }} m</dd></div>
          <div><dt>采集时间</dt><dd class="mono">{{ fmtFull(curImage.at) }}</dd></div>
          <div><dt>AI 识别</dt><dd>未检出缺陷</dd></div>
        </dl>
      </template>
    </AppDrawer>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import AppCard from '../components/AppCard.vue';
import AppDrawer from '../components/AppDrawer.vue';
import DefectThumb from '../components/DefectThumb.vue';
import DefectDetail from '../components/DefectDetail.vue';
import OrderDetail from '../components/OrderDetail.vue';
import { images, events, PARTS, DEFECT_RULES, typesByPart } from '../mock/defect.js';
import { ROUTE_TEMPLATES, DRONES } from '../mock/patrol.js';
import { farms } from '../mock/farm.js';
import { fmtYMD } from '../mock/rng.js';

const f = ref({ farm: '', day: '', part: '', type: '', audit: '', route: '' });
const page = ref(1);
const pageSize = 12;
const checked = ref([]);

const days = Array.from({ length: 30 }, (_, i) => {
  const d = new Date(Date.now() - i * 86400000);
  return { v: fmtYMD(d), label: fmtYMD(d) };
});
const typeList = computed(() => (f.value.part ? typesByPart[f.value.part] : DEFECT_RULES.map((r) => r.type)));

watch(f, () => { page.value = 1; }, { deep: true });

const filtered = computed(() => images.filter((i) =>
  (!f.value.farm || i.farmId === f.value.farm)
  && (!f.value.day || fmtYMD(new Date(i.at)) === f.value.day)
  && (!f.value.part || i.aiPart === f.value.part)
  && (!f.value.type || i.aiType === f.value.type)
  && (!f.value.route || i.routeId === f.value.route)
  && (!f.value.audit
    || (f.value.audit === 'none' ? !i.hasDefect : i.auditStatus === f.value.audit))));

const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize)));
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize));
const allChecked = computed(() => paged.value.length > 0 && paged.value.every((i) => checked.value.includes(i.id)));

function toggleAll() {
  const ids = paged.value.map((i) => i.id);
  checked.value = allChecked.value
    ? checked.value.filter((id) => !ids.includes(id))
    : [...new Set([...checked.value, ...ids])];
}

const defectDrawer = ref(false);
const orderDrawer = ref(false);
const imageDrawer = ref(false);
const curEvent = ref(null);
const curOrder = ref(null);
const curImage = ref(null);

function badgeOf(img) {
  if (!img.hasDefect) return null;
  return img.auditStatus || '待审核';
}
function eventOf(img) { return img.eventId ? events.find((e) => e.id === img.eventId) : null; }
function openDefect(img) { curEvent.value = eventOf(img); defectDrawer.value = true; }
function openImage(img) { curImage.value = img; imageDrawer.value = true; }
function openOrder(o) { curOrder.value = o; orderDrawer.value = true; }
function reset() { f.value = { farm: '', day: '', part: '', type: '', audit: '', route: '' }; }

function p(n) { return String(n).padStart(2, '0'); }
function fmt(d) {
  const x = new Date(d);
  return `${p(x.getMonth() + 1)}-${p(x.getDate())} ${p(x.getHours())}:${p(x.getMinutes())}`;
}
function fmtFull(d) {
  const x = new Date(d);
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())} ${p(x.getHours())}:${p(x.getMinutes())}`;
}
</script>

<style scoped>
.batch__check { display: flex; align-items: center; gap: 5px; font-size: 12.5px; color: #45566b; cursor: pointer; }
.batch__check input { accent-color: #1668dc; }

.grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
.shot { position: relative; border: 1px solid #eef2f5; border-radius: 8px; overflow: hidden; background: #fff; }
.shot__check { position: absolute; top: 8px; left: 8px; z-index: 3; }
.shot__check input { width: 15px; height: 15px; accent-color: #1668dc; cursor: pointer; }
.shot__img { display: block; }
.shot__meta { padding: 8px 10px; }
.shot__row { display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: #98a6b7; gap: 8px; }
.shot__row b { color: #1f2d3d; font-size: 12.5px; }
.shot__row--ops { margin-top: 5px; }
.ops a { color: #1668dc; cursor: pointer; font-size: 12px; }
.mono { font-variant-numeric: tabular-nums; }
.pager { display: flex; align-items: center; gap: 14px; margin-top: 14px; font-size: 12.5px; color: #6b7c93; }
.pager__btns { margin-left: auto; display: flex; align-items: center; }
@media (max-width: 1400px) { .grid { grid-template-columns: repeat(3, 1fr); } }
@media (max-width: 1100px) { .grid { grid-template-columns: repeat(2, 1fr); } }
</style>
