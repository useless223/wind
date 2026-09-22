<template>
  <div class="cloud">
    <!-- 左列 -->
    <div class="cloud__left">
      <div class="cfilters">
        <div class="cfilters__item"><span>2026-08-05</span> — <span>2026-09-05</span> 📅</div>
        <div class="cfilters__item">全部无人机 ▾</div>
        <div class="cfilters__item">全部风场 ▾</div>
      </div>
      <Panel title="巡检概况">
        <div class="csum">
          <div class="csum__cell"><b>{{ cloudSummary.flights }}</b><span>巡检架次</span></div>
          <div class="csum__cell"><b>{{ cloudSummary.onlineHours }}<em>h</em></b><span>在线时长</span></div>
          <div class="csum__cell"><b>{{ cloudSummary.defects.toLocaleString() }}</b><span>缺陷事件</span></div>
        </div>
      </Panel>
      <Panel title="实时心跳数据" class="c-heart">
        <table class="ctable">
          <thead><tr><th>终端设备</th><th>载荷</th><th>速度</th><th>采集时间</th></tr></thead>
          <tbody>
            <tr v-for="h in heartbeat" :key="h.dev">
              <td>{{ h.dev }}</td><td>{{ h.cam }}</td><td>{{ h.speed }}</td><td>{{ h.time }}</td>
            </tr>
          </tbody>
        </table>
      </Panel>
    </div>

    <!-- 中央实时画面 -->
    <div class="cloud__center">
      <div class="cview">
        <header class="cview__head">
          <i class="cview__badge"></i>
          <span class="cview__title">叶片裂纹</span>
          <span class="cview__pos">张北坝头一场 F12 叶片2</span>
          <span class="cview__live">● 实时巡检中</span>
        </header>
        <canvas ref="feed" class="cview__canvas" width="640" height="360"></canvas>
        <div class="cview__controls">
          <span>⏮</span><span class="pause">⏸</span><span>⏭</span>
        </div>
      </div>
    </div>

    <!-- 右列缺陷列表 -->
    <div class="cloud__right">
      <Panel title="缺陷列表" extra="全部缺陷类型 ▾">
        <table class="ctable ctable--list">
          <thead><tr><th>缺陷类型</th><th>位置</th><th>时间</th></tr></thead>
          <tbody>
            <tr v-for="d in cloudDefectList" :key="d.id" :class="{ hot: d.level === '危急' }">
              <td><i class="cdot" :class="{ danger: d.level === '危急', warn: d.level === '严重' }"></i>{{ d.type }}</td>
              <td>{{ d.pos }}</td>
              <td>{{ d.time }}</td>
            </tr>
          </tbody>
        </table>
        <div class="cpage">共 3,207 条 <span class="cur">1</span> 2 3 … 161 › &nbsp;20条/页</div>
      </Panel>
    </div>
  </div>
</template>

<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue';
import Panel from './Panel.vue';
import { cloudSummary, cloudDefectList, heartbeat } from '../mock/data.js';

const feed = ref(null);
let raf = 0;

onMounted(() => {
  const cv = feed.value;
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const boxes = [
    { x: 0.30, y: 0.42, w: 0.13, h: 0.12, label: '叶片裂纹 0.92', color: '#ff4d5e', phase: 0 },
    { x: 0.52, y: 0.55, w: 0.11, h: 0.10, label: '前缘腐蚀 0.87', color: '#ffb020', phase: 2 },
    { x: 0.68, y: 0.30, w: 0.09, h: 0.09, label: '污渍 0.74', color: '#35e0e6', phase: 4 },
  ];
  const draw = (t) => {
    // 天空
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0a2036');
    sky.addColorStop(1, '#123a55');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // 远景地面
    ctx.fillStyle = '#0d2c42';
    ctx.fillRect(0, H * 0.78, W, H * 0.22);
    // 叶片（斜向缓缓移动）
    ctx.save();
    ctx.translate(W * 0.42 + Math.sin(t / 1800) * 8, H * 0.15);
    ctx.rotate(0.5);
    const blade = ctx.createLinearGradient(0, 0, 0, H);
    blade.addColorStop(0, '#dfe8f0');
    blade.addColorStop(1, '#8fa4b5');
    ctx.fillStyle = blade;
    ctx.beginPath();
    ctx.moveTo(-14, 0); ctx.lineTo(14, 0); ctx.lineTo(5, H); ctx.lineTo(-5, H); ctx.closePath();
    ctx.fill();
    ctx.restore();
    // 扫描线
    const sy = (t / 12) % (H * 1.4) - H * 0.2;
    const sg = ctx.createLinearGradient(0, sy - 30, 0, sy);
    sg.addColorStop(0, 'transparent');
    sg.addColorStop(1, 'rgba(53,224,230,0.25)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, sy - 30, W, 30);
    // 检测框（闪烁）
    for (const b of boxes) {
      const a = 0.55 + 0.45 * Math.sin(t / 300 + b.phase);
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = a;
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x * W, b.y * H, b.w * W, b.h * H);
      ctx.font = '11px sans-serif';
      ctx.fillStyle = b.color;
      ctx.globalAlpha = Math.min(1, a + 0.3);
      ctx.fillText(b.label, b.x * W, b.y * H - 5);
      ctx.globalAlpha = 1;
    }
    // 时间戳
    ctx.fillStyle = 'rgba(216,246,255,0.85)';
    ctx.font = '12px monospace';
    ctx.fillText('2026-09-05 15:28:' + String(Math.floor(t / 1000) % 60).padStart(2, '0') + '  UAV-01  云台俯仰 -32°', 10, 18);
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
});

onBeforeUnmount(() => cancelAnimationFrame(raf));
</script>

<style scoped>
.cloud {
  position: absolute;
  inset: 84px 0 90px 0;
  display: flex;
  gap: 12px;
  padding: 0 16px;
  z-index: 20;
  pointer-events: none;
}
.cloud > * { pointer-events: auto; }
.cloud__left { width: 300px; display: flex; flex-direction: column; gap: 12px; }
.cloud__right { width: 380px; display: flex; flex-direction: column; }
.cloud__center { flex: 1; display: flex; align-items: center; justify-content: center; }

.cfilters { display: flex; flex-direction: column; gap: 8px; }
.cfilters__item {
  height: 34px; line-height: 34px; padding: 0 12px;
  background: rgba(10, 34, 56, 0.7); border: 1px solid rgba(53,224,230,0.3);
  color: #9fd8ec; font-size: 12px; letter-spacing: 1px;
}
.csum { display: flex; height: 100%; align-items: center; }
.csum__cell { flex: 1; text-align: center; }
.csum__cell b { font-size: 22px; color: #acf1ff; font-family: 'DIN Alternate', 'Bahnschrift', sans-serif; text-shadow: 0 0 10px rgba(53,224,230,0.6); }
.csum__cell em { font-style: normal; font-size: 12px; }
.csum__cell span { display: block; font-size: 11px; color: #6fa9c4; margin-top: 2px; }
.c-heart { flex: 1; min-height: 0; }

.cview {
  width: 640px;
  background: rgba(6, 18, 31, 0.85);
  border: 1px solid rgba(53,224,230,0.35);
  box-shadow: 0 0 40px rgba(53,224,230,0.15);
  padding: 10px;
}
.cview__head { display: flex; align-items: center; gap: 8px; padding-bottom: 8px; }
.cview__badge { width: 14px; height: 14px; border-radius: 50%; background: radial-gradient(circle, #ff4d5e, #7a1020); box-shadow: 0 0 8px #ff4d5e; }
.cview__title { color: #ff8f9b; font-weight: 600; letter-spacing: 1px; }
.cview__pos { color: #9fd8ec; font-size: 12px; }
.cview__live { margin-left: auto; color: #ff4d5e; font-size: 12px; animation: blink 1.2s infinite; }
@keyframes blink { 50% { opacity: 0.35; } }
.cview__canvas { width: 100%; display: block; background: #0a2036; }
.cview__controls { display: flex; justify-content: center; gap: 26px; padding-top: 8px; color: #9fd8ec; font-size: 18px; }
.cview__controls .pause { color: #acf1ff; text-shadow: 0 0 8px rgba(53,224,230,0.8); }

.ctable { width: 100%; border-collapse: collapse; font-size: 12px; color: #c4e6f5; }
.ctable th { color: #6fa9c4; font-weight: 400; text-align: left; padding: 4px 6px; border-bottom: 1px solid rgba(53,224,230,0.2); }
.ctable td { padding: 5px 6px; border-bottom: 1px dashed rgba(53,224,230,0.1); }
.ctable--list tr.hot td { color: #ffb3ba; background: rgba(255,77,94,0.07); }
.cdot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: #35e0e6; margin-right: 6px; box-shadow: 0 0 5px #35e0e6; }
.cdot.warn { background: #ffb020; box-shadow: 0 0 5px #ffb020; }
.cdot.danger { background: #ff4d5e; box-shadow: 0 0 5px #ff4d5e; }
.cpage { padding: 8px 4px 2px; font-size: 12px; color: #6fa9c4; text-align: right; }
.cpage .cur { color: #02131c; background: #35e0e6; padding: 0 6px; margin: 0 4px; }
</style>
