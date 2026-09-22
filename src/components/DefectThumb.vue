<template>
  <div class="thumb" :class="`thumb--${variant}`">
    <svg class="thumb__svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient :id="uid('sky')" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#8fb6d9" />
          <stop offset="55%" stop-color="#c3d6e6" />
          <stop offset="100%" stop-color="#e3ecf2" />
        </linearGradient>
        <linearGradient :id="uid('ground')" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#8d9a6a" />
          <stop offset="100%" stop-color="#5d6b45" />
        </linearGradient>
        <linearGradient :id="uid('blade')" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stop-color="#eef3f8" />
          <stop offset="45%" stop-color="#dbe4ec" />
          <stop offset="100%" stop-color="#b7c4d2" />
        </linearGradient>
        <linearGradient :id="uid('tower')" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#9aa8b6" />
          <stop offset="28%" stop-color="#e8eef4" />
          <stop offset="62%" stop-color="#cdd8e2" />
          <stop offset="100%" stop-color="#8b99a7" />
        </linearGradient>
        <linearGradient :id="uid('nace')" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#eef3f8" />
          <stop offset="100%" stop-color="#aebbc9" />
        </linearGradient>
        <linearGradient :id="uid('vign')" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="rgba(0,0,0,0)" />
          <stop offset="100%" stop-color="rgba(0,0,0,0.18)" />
        </linearGradient>
      </defs>

      <!-- 背景 -->
      <rect width="320" height="200" :fill="`url(#${uid('sky')})`" />

      <!-- 叶片：无人机近距绕飞视角 -->
      <template v-if="variant === 'blade'">
        <path d="M0 152 L58 140 L120 152 L196 138 L268 150 L320 142 L320 200 L0 200 Z" :fill="`url(#${uid('ground')})`" opacity="0.9" />
        <path d="M0 152 L58 140 L120 152 L196 138 L268 150 L320 142" fill="none" stroke="#6e7a52" stroke-width="1" opacity="0.6" />
        <polygon points="31,134 277,15 283,25 49,166" :fill="`url(#${uid('blade')})`" />
        <line x1="34" y1="132" x2="279" y2="13" stroke="#ffffff" stroke-width="1.4" opacity="0.85" />
        <polygon points="49,166 283,25 288,44 60,182" fill="#9fadbc" opacity="0.5" />
        <circle cx="30" cy="158" r="16" fill="#cfd8e2" stroke="#a7b4c2" />
        <circle cx="30" cy="158" r="6" fill="#8f9dad" />
        <polygon points="30,158 96,182 104,196 44,176" fill="#c8d3de" opacity="0.75" />
      </template>

      <!-- 塔筒：竖扫视角 -->
      <template v-else-if="variant === 'tower'">
        <path d="M0 168 L52 158 L128 168 L214 156 L280 166 L320 160 L320 200 L0 200 Z" :fill="`url(#${uid('ground')})`" opacity="0.85" />
        <polygon points="128,0 192,0 206,176 114,176" :fill="`url(#${uid('tower')})`" />
        <line x1="146" y1="0" x2="132" y2="176" stroke="#ffffff" stroke-width="1" opacity="0.6" />
        <rect x="112" y="172" width="96" height="10" rx="2" fill="#93a1af" />
        <g stroke="#7f8d9b" stroke-width="0.8" opacity="0.5">
          <line x1="118" y1="42" x2="202" y2="42" />
          <line x1="120" y1="86" x2="200" y2="86" />
          <line x1="122" y1="130" x2="198" y2="130" />
        </g>
        <rect x="132" y="-6" width="56" height="14" rx="3" fill="#dde5ed" stroke="#aab7c4" />
      </template>

      <!-- 机舱：顶视 / 侧视 -->
      <template v-else-if="variant === 'nacelle'">
        <rect y="128" width="320" height="72" :fill="`url(#${uid('ground')})`" opacity="0.8" />
        <rect x="34" y="58" width="252" height="72" rx="10" :fill="`url(#${uid('nace')})`" stroke="#9dabb9" />
        <rect x="46" y="70" width="86" height="20" rx="4" fill="#c4d0db" stroke="#a3b0bd" />
        <rect x="150" y="68" width="122" height="10" rx="3" fill="#b9c6d2" />
        <rect x="150" y="86" width="122" height="10" rx="3" fill="#b9c6d2" />
        <rect x="150" y="104" width="122" height="10" rx="3" fill="#b9c6d2" />
        <circle cx="262" cy="52" r="7" fill="#e6edf4" stroke="#a3b0bd" />
        <line x1="262" y1="45" x2="262" y2="30" stroke="#a3b0bd" stroke-width="1.4" />
        <circle cx="262" cy="28" r="3.4" fill="#8fa0b1" />
        <polygon points="96,130 106,152 86,152" fill="#aab7c4" />
      </template>

      <!-- 基础环 -->
      <template v-else>
        <rect y="120" width="320" height="80" :fill="`url(#${uid('ground')})`" />
        <ellipse cx="160" cy="150" rx="96" ry="30" fill="#b6b0a4" stroke="#8f8a80" />
        <ellipse cx="160" cy="146" rx="70" ry="21" fill="#cdc7ba" stroke="#a8a296" />
        <ellipse cx="160" cy="144" rx="44" ry="13" fill="#8d8a84" />
        <g fill="#6f6c66">
          <circle v-for="i in 16" :key="i" :cx="160 + 82 * Math.cos((i / 16) * 6.283)" :cy="146 + 25 * Math.sin((i / 16) * 6.283)" r="2.6" />
        </g>
        <rect x="118" y="40" width="84" height="104" :fill="`url(#${uid('tower')})`" opacity="0.95" />
      </template>

      <rect width="320" height="200" :fill="`url(#${uid('vign')})`" />

      <!-- AI 检测框 -->
      <g v-if="box">
        <rect
          :x="box[0] * 320" :y="box[1] * 200" :width="box[2] * 320" :height="box[3] * 200"
          :stroke="boxColor" stroke-width="1.6" fill="none" :class="{ dash: dashed }"
        />
        <g v-if="box[0] * 320 > 62" >
          <rect :x="box[0] * 320" :y="box[1] * 200 - 13" :width="labelW" height="13" :fill="boxColor" />
          <text :x="box[0] * 320 + 4" :y="box[1] * 200 - 3.5" font-size="9" fill="#fff">{{ label }}</text>
        </g>
        <g v-else>
          <rect :x="box[0] * 320 + box[2] * 320 - labelW" :y="box[1] * 200 - 13" :width="labelW" height="13" :fill="boxColor" />
          <text :x="box[0] * 320 + box[2] * 320 - labelW + 4" :y="box[1] * 200 - 3.5" font-size="9" fill="#fff">{{ label }}</text>
        </g>
        <g :stroke="boxColor" stroke-width="2">
          <line :x1="box[0] * 320 - 5" :y1="box[1] * 200" :x2="box[0] * 320 + 3" :y2="box[1] * 200" />
          <line :x1="box[0] * 320" :y1="box[1] * 200 - 5" :x2="box[0] * 320" :y2="box[1] * 200 + 3" />
        </g>
      </g>
    </svg>

    <span v-if="caption" class="thumb__caption">{{ caption }}</span>
    <span v-if="badge" class="thumb__badge" :class="{ wait: badge === '待审核' }">{{ badge }}</span>
    <slot />
  </div>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  part: { type: String, default: '叶片' },
  type: String,
  box: Array,
  label: String,
  caption: String,
  badge: String,
  levelOf: String, // 缺陷等级，决定检测框配色
  conf: Number,
  dashed: Boolean,
});

const myId = `t${Math.random().toString(36).slice(2, 8)}`;
function uid(k) { return `${myId}-${k}`; }

const variant = computed(() => ({ 叶片: 'blade', 塔筒: 'tower', 机舱: 'nacelle', 基础: 'foundation' }[props.part] || 'blade'));
const boxColor = computed(() => ({ 危急: '#ff4d5e', 严重: '#ffb020', 一般: '#35c6de' }[props.levelOf] || '#6fa9c4'));
const labelW = computed(() => Math.max(52, (props.label || '').length * 6.4 + 10));
</script>

<style scoped>
.thumb { position: relative; aspect-ratio: 16 / 10; overflow: hidden; background: #c3d6e6; }
.thumb__svg { display: block; width: 100%; height: 100%; }
.dash { stroke-dasharray: 5 3; }
.thumb__caption {
  position: absolute; left: 6px; bottom: 6px;
  background: rgba(15, 28, 45, 0.62); color: #eaf3fa;
  font-size: 10.5px; padding: 1px 6px; border-radius: 3px;
  font-variant-numeric: tabular-nums;
}
.thumb__badge {
  position: absolute; right: 6px; top: 6px;
  background: rgba(22, 104, 220, 0.92); color: #fff; font-size: 10.5px;
  padding: 2px 7px; border-radius: 4px;
}
.thumb__badge.wait { background: rgba(255, 176, 32, 0.94); }
</style>
