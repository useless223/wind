<template>
  <span class="lv" :class="`lv--${cls}`">{{ level }}</span>
</template>

<script setup>
import { computed } from 'vue';
const props = defineProps({ level: String });
const cls = computed(() => ({ 危急: 'critical', 严重: 'severe', 一般: 'normal' }[props.level] || 'normal'));
</script>

<style scoped>
.lv {
  display: inline-block; padding: 1px 8px; border-radius: 10px; border: 1px solid;
  font-size: 11.5px; line-height: 18px; white-space: nowrap;
}
.lv--critical { color: #d92b3d; background: #fdeef0; border-color: #f8c3c9; }
.lv--severe { color: #c67c00; background: #fdf5e6; border-color: #f6ddb0; }
.lv--normal { color: #5b6b80; background: #f2f5f8; border-color: #dfe6ee; }
</style>
