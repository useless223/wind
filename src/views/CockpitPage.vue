<template>
  <div class="shell">
    <div class="stage" :style="stageStyle">
      <Cockpit />
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue';
import Cockpit from '../screen/Cockpit.vue';

// 1920×1080 基准分辨率整体缩放（与原系统 --scale-ratio 方案一致）
const scale = ref(1);
function update() {
  scale.value = Math.min(window.innerWidth / 1920, window.innerHeight / 1080, 1.6);
}
onMounted(() => {
  update();
  window.addEventListener('resize', update);
});
onBeforeUnmount(() => window.removeEventListener('resize', update));

const stageStyle = computed(() => ({ transform: `translate(-50%, -50%) scale(${scale.value})` }));
</script>

<style scoped>
.shell { position: fixed; inset: 0; background: #020810; overflow: hidden; }
.stage {
  position: absolute; left: 50%; top: 50%;
  width: 1920px; height: 1080px;
  transform-origin: center center;
  user-select: none;
}
</style>
