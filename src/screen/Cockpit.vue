<template>
  <div class="cockpit">
    <!-- 3D 场景层 -->
    <div ref="sceneEl" class="cockpit__scene"></div>
    <div ref="labelEl" class="cockpit__labels"></div>

    <!-- 顶栏 -->
    <header class="cockpit__header">
      <div class="cockpit__title-wrap">
        <h1 class="cockpit__title">风电智慧养护云平台</h1>
        <p class="cockpit__subtitle">WIND POWER SMART MAINTENANCE CLOUD PLATFORM</p>
      </div>
      <div class="cockpit__clock">{{ now }}</div>
      <button class="cockpit__logout" title="退出登录" @click="logout">⏻ 退出</button>
    </header>

    <!-- 顶部中央统计（可点击下钻） -->
    <div v-if="mode !== 'cloud'" class="cockpit__summary">
      <button class="sum" @click="drillSummary('hours')">
        <i class="sum__icon">⏱</i>
        <div><span>本月已巡时长</span><b>{{ monthSummary.patrolHours }} <em>h</em></b></div>
      </button>
      <button class="sum" @click="drillSummary('turbines')">
        <i class="sum__icon">✈</i>
        <div><span>本月累计已巡</span><b>{{ monthSummary.patrolTurbines }} <em>机位</em></b></div>
      </button>
      <button class="sum" @click="drillSummary('defect')">
        <i class="sum__icon">⚠</i>
        <div><span>确认缺陷事件</span><b>{{ defectStats.confirmed.toLocaleString() }} <em>项</em></b></div>
      </button>
      <button class="sum" @click="drillSummary('order')">
        <i class="sum__icon">🛠</i>
        <div><span>在办工单</span><b>{{ openOrders }} <em>单</em></b></div>
      </button>
    </div>

    <!-- 两侧面板（云巡检模式隐藏，由 CloudPatrol 接管） -->
    <template v-if="mode !== 'cloud'">
      <aside class="cockpit__left">
        <LeftPanels :farm-id="farmId" @drill="pushDrill" />
      </aside>
      <aside class="cockpit__right">
        <RightPanels @drill="pushDrill" />
      </aside>

      <!-- 场站切换 -->
      <div class="cockpit__farms">
        <button
          v-for="f in cockpitFarms" :key="f.id"
          class="fchip" :class="{ on: f.id === farmId }"
          @click="switchFarm(f.id)"
        >
          <b>{{ f.short }}</b>
          <span>{{ f.count }} 台 · {{ f.capacity }} MW</span>
        </button>
      </div>

      <!-- 3D 场景操作提示 -->
      <div class="cockpit__hint">
        <span>🖱 拖拽旋转 · 滚轮缩放</span>
        <span>👆 点击风机查看机位档案</span>
        <span>📊 点击任一面板/图元下钻明细</span>
      </div>
    </template>
    <CloudPatrol v-else />

    <!-- 底部中央：地名 + 模式切换 -->
    <footer class="cockpit__footer">
      <div v-if="mode !== 'cloud'" class="cockpit__place">
        <b>{{ currentFarm.name }}</b>
        <span>
          {{ currentFarm.county }} · {{ currentFarm.count }} 台机组 · {{ currentFarm.capacity }} MW ·
          设计年利用小时 {{ currentFarm.designHours }} h
        </span>
      </div>
      <nav class="tabs">
        <span class="tabs__arrow">‹</span>
        <button
          v-for="m in modes" :key="m.key"
          class="tabs__btn" :class="{ on: mode === m.key }"
          @click="switchMode(m.key)"
        >{{ m.label }}</button>
        <span class="tabs__arrow">›</span>
      </nav>
      <div class="cockpit__radar"><i></i></div>
    </footer>

    <!-- 下钻浮层 -->
    <DrillLayer
      :item="drillItem"
      :can-back="drillStack.length > 1"
      @push="pushDrill"
      @back="backDrill"
      @close="closeDrill"
      @goto-admin="gotoAdmin"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue';
import LeftPanels from './LeftPanels.vue';
import RightPanels from './RightPanels.vue';
import CloudPatrol from './CloudPatrol.vue';
import DrillLayer from './DrillLayer.vue';
import { WindFarmScene } from '../three/WindFarmScene.js';
import {
  monthSummary, defectStats, orderStats, cockpitFarms, farmById, DEFAULT_FARM,
} from '../mock/data.js';
import { api } from '../api.js';

const sceneEl = ref(null);
const labelEl = ref(null);
const mode = ref('overview');
const farmId = ref(DEFAULT_FARM);
const now = ref('');

const modes = [
  { key: 'overview', label: '全局概览' },
  { key: 'patrol', label: '智慧巡检' },
  { key: 'cloud', label: '云巡检' },
];

const currentFarm = computed(() => farmById[farmId.value] || farmById[DEFAULT_FARM]);
const openOrders = computed(() => orderStats.total - (orderStats.byStatus['已闭环'] || 0));

/* ---------------- 下钻栈 ---------------- */
const drillStack = ref([]);
const drillItem = computed(() => (drillStack.value.length ? drillStack.value[drillStack.value.length - 1] : null));

function pushDrill(item) {
  if (!item) return;
  drillStack.value.push(item);
}
function backDrill() {
  drillStack.value.pop();
}
function closeDrill() {
  drillStack.value = [];
  scene?.resetView();
}

/** 顶栏统计卡 → 对应明细面板 */
function drillSummary(kind) {
  if (kind === 'hours') {
    pushDrill({ kind: 'image-layer', title: '本月巡检影像明细', subtitle: `${monthSummary.sorties} 架次 · ${monthSummary.patrolHours} 小时飞行`, params: { range: '本月' } });
  } else if (kind === 'turbines') {
    pushDrill({ kind: 'cover-farm', title: '本月机位巡检覆盖明细', subtitle: `已巡 ${monthSummary.patrolTurbines} 台 · 按最近巡检日期排序`, params: { farmId: farmId.value } });
  } else if (kind === 'defect') {
    pushDrill({ kind: 'event-layer', title: '确认缺陷事件明细', subtitle: `全集群 ${defectStats.confirmed.toLocaleString()} 项，其中严重及以上 ${defectStats.byLevel.危急 + defectStats.byLevel.严重} 项` });
  } else {
    pushDrill({ kind: 'order-layer', title: '在办工单明细', subtitle: `全集群 ${orderStats.total} 单，已闭环 ${orderStats.byStatus['已闭环']} 单` });
  }
}

/* ---------------- 下钻 → 管理端深链 ---------------- */
function gotoAdmin({ path, query }) {
  const qs = new URLSearchParams(Object.entries(query || {}).filter(([, v]) => v)).toString();
  window.open(qs ? `${path}?${qs}` : path, '_blank');
}

/* ---------------- 场站切换 ---------------- */
function switchFarm(id) {
  if (id === farmId.value) return;
  farmId.value = id;
  closeDrill();
  scene?.setFarm(id);
}

/* ---------------- 时钟 ---------------- */
let timer = 0;
function tick() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  now.value = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

let scene = null;

function switchMode(m) {
  mode.value = m;
  scene?.setMode(m);
  closeDrill();
}

async function logout() {
  try { await api.logout(); } catch { /* 忽略网络异常 */ }
  location.href = '/login';
}

onMounted(() => {
  tick();
  timer = setInterval(tick, 1000);
  scene = new WindFarmScene(sceneEl.value, labelEl.value, {
    farmId: farmId.value,
    onSelect: (t, group) => {
      if (t) {
        scene.focusTurbine(group);
        pushDrill({
          kind: 'turbine-detail',
          title: `机位 ${t.id} · 机组档案`,
          subtitle: `${t.farmName} · ${t.model} · ${t.vendor} · 额定 ${t.rated} MW`,
          params: { turbineId: t.fullId },
        });
      } else {
        closeDrill();
      }
    },
  });
});

onBeforeUnmount(() => {
  clearInterval(timer);
  scene?.dispose();
});
</script>

<style scoped>
.cockpit { position: absolute; inset: 0; overflow: hidden; background: radial-gradient(ellipse at 50% 42%, #0a2036 0%, #06121f 55%, #020810 100%); }
.cockpit__scene, .cockpit__labels { position: absolute; inset: 0; }
.cockpit__labels { pointer-events: none; z-index: 5; }

/* 顶栏 */
.cockpit__header {
  position: absolute; top: 0; left: 0; right: 0; height: 84px; z-index: 10;
  display: flex; align-items: flex-start; justify-content: center;
  background: linear-gradient(180deg, rgba(6,18,31,0.9), transparent);
  pointer-events: none;
}
.cockpit__header::before {
  content: ''; position: absolute; top: 0; left: 50%; transform: translateX(-50%);
  width: 760px; height: 84px;
  background: linear-gradient(90deg, transparent, rgba(46,159,185,0.25), transparent);
  clip-path: polygon(0 0, 100% 0, 92% 100%, 8% 100%);
  border-bottom: 1px solid rgba(53,224,230,0.3);
}
.cockpit__title-wrap { text-align: center; padding-top: 10px; position: relative; }
.cockpit__title {
  margin: 0; font-size: 34px; letter-spacing: 12px; font-weight: 700;
  background: linear-gradient(180deg, #eafcff, #35e0e6);
  -webkit-background-clip: text; background-clip: text; color: transparent;
  text-shadow: 0 0 26px rgba(53,224,230,0.45);
}
.cockpit__subtitle { margin: 2px 0 0; font-size: 11px; letter-spacing: 6px; color: #6fa9c4; }
.cockpit__clock {
  position: absolute; right: 22px; top: 14px;
  font-family: 'DIN Alternate', 'Bahnschrift', monospace; font-size: 15px; color: #9fd8ec; letter-spacing: 1px;
}
.cockpit__logout {
  position: absolute; right: 22px; top: 42px; pointer-events: auto;
  height: 24px; padding: 0 10px; font-size: 11px; letter-spacing: 1px;
  color: #6fa9c4; background: rgba(10, 30, 50, 0.5);
  border: 1px solid rgba(53, 224, 230, 0.25); border-radius: 4px; cursor: pointer;
}
.cockpit__logout:hover { color: #ff6b77; border-color: rgba(255, 107, 119, 0.5); }

/* 顶部统计（可点击） */
.cockpit__summary {
  position: absolute; top: 96px; left: 50%; transform: translateX(-50%);
  display: flex; gap: 0; z-index: 9;
}
.sum {
  display: flex; align-items: center; gap: 10px; padding: 0 26px;
  background: none; border: none; border-right: 1px solid rgba(53, 224, 230, 0.18);
  cursor: pointer; transition: all 0.2s;
}
.sum:last-child { border-right: none; }
.sum:hover { background: rgba(53, 224, 230, 0.08); }
.sum__icon {
  width: 34px; height: 34px; display: flex; align-items: center; justify-content: center;
  border: 1px solid rgba(53,224,230,0.5); color: #35e0e6; font-style: normal;
  transform: rotate(45deg); font-size: 14px;
  box-shadow: 0 0 12px rgba(53,224,230,0.3), inset 0 0 8px rgba(53,224,230,0.15);
}
.sum span { display: block; font-size: 12px; color: #9fd8ec; letter-spacing: 2px; text-align: left; }
.sum b { font-size: 24px; color: #acf1ff; font-family: 'DIN Alternate', 'Bahnschrift', sans-serif; text-shadow: 0 0 12px rgba(53,224,230,0.6); }
.sum em { font-style: normal; font-size: 12px; color: #6fa9c4; }

/* 两侧面板 */
.cockpit__left, .cockpit__right {
  position: absolute; top: 96px; bottom: 92px; width: 372px; z-index: 10;
}
.cockpit__left { left: 16px; animation: slideL 0.8s ease 0.4s both; }
.cockpit__right { right: 16px; animation: slideR 0.8s ease 0.4s both; }
@keyframes slideL { from { opacity: 0; transform: translateX(-40px); } to { opacity: 1; transform: none; } }
@keyframes slideR { from { opacity: 0; transform: translateX(40px); } to { opacity: 1; transform: none; } }

/* 场站切换 */
.cockpit__farms {
  position: absolute; left: 16px; bottom: 14px; width: 372px; z-index: 10;
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px;
}
.fchip {
  display: flex; flex-direction: column; align-items: flex-start; gap: 2px;
  padding: 6px 9px; cursor: pointer;
  background: rgba(10, 34, 56, 0.6);
  border: 1px solid rgba(53, 224, 230, 0.22);
  border-radius: 4px; transition: all 0.2s;
}
.fchip b { font-size: 12px; color: #c4e6f5; letter-spacing: 1px; }
.fchip span { font-size: 10px; color: #5f8ca6; font-family: 'DIN Alternate', 'Bahnschrift', sans-serif; }
.fchip:hover { border-color: rgba(53, 224, 230, 0.6); background: rgba(30, 98, 141, 0.45); }
.fchip.on {
  background: linear-gradient(135deg, rgba(30, 98, 141, 0.85), rgba(46, 159, 185, 0.55));
  border-color: #35e0e6; box-shadow: 0 0 14px rgba(53, 224, 230, 0.4);
}
.fchip.on b { color: #eafcff; }
.fchip.on span { color: #acf1ff; }

/* 操作提示 */
.cockpit__hint {
  position: absolute; left: 50%; transform: translateX(-50%); bottom: 96px; z-index: 9;
  display: flex; gap: 18px; font-size: 11px; color: #4d7d96; letter-spacing: 1px; pointer-events: none;
}

/* 底部 */
.cockpit__footer {
  position: absolute; left: 0; right: 0; bottom: 0; height: 92px; z-index: 10;
  display: flex; align-items: flex-end; justify-content: center;
  background: linear-gradient(0deg, rgba(6,18,31,0.9), transparent);
  pointer-events: none;
}
.cockpit__footer > * { pointer-events: auto; }
.cockpit__place { position: absolute; left: 50%; transform: translateX(-50%); bottom: 44px; text-align: center; pointer-events: none; }
.cockpit__place b {
  display: block; font-size: 40px; letter-spacing: 18px; font-weight: 700; padding-left: 18px;
  background: linear-gradient(180deg, #ffffff, #7fd4de);
  -webkit-background-clip: text; background-clip: text; color: transparent;
  text-shadow: 0 0 30px rgba(53,224,230,0.35);
}
.cockpit__place span { font-size: 10px; letter-spacing: 2px; color: #4d7d96; }

.tabs { display: flex; align-items: center; gap: 6px; margin-bottom: 12px; }
.tabs__arrow { color: #2e9fb9; font-size: 20px; padding: 0 8px; }
.tabs__btn {
  border: 1px solid rgba(53,224,230,0.35);
  background: rgba(10,34,56,0.6);
  color: #9fd8ec; font-size: 14px; letter-spacing: 4px; padding: 7px 22px 7px 26px;
  cursor: pointer;
  clip-path: polygon(12px 0, 100% 0, calc(100% - 12px) 100%, 0 100%);
  transition: all 0.25s;
}
.tabs__btn.on {
  background: linear-gradient(90deg, #1e628d, #2e9fb9);
  color: #eafcff; font-weight: 700;
  box-shadow: 0 0 18px rgba(53,224,230,0.5);
}

/* 右下罗盘 */
.cockpit__radar {
  position: absolute; right: 404px; bottom: 18px; width: 52px; height: 52px;
  border: 1px solid rgba(53,224,230,0.4); border-radius: 50%;
  box-shadow: 0 0 16px rgba(53,224,230,0.25), inset 0 0 12px rgba(53,224,230,0.15);
  overflow: hidden;
}
.cockpit__radar i {
  position: absolute; inset: 0; border-radius: 50%;
  background: conic-gradient(from 0deg, rgba(53,224,230,0.7), transparent 60deg);
  animation: radar 3s linear infinite;
}
@keyframes radar { to { transform: rotate(360deg); } }
</style>
