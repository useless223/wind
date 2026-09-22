<template>
  <div class="sf">
    <div
      v-for="(s, i) in steps" :key="s"
      class="sf__step"
      :class="{ done: idx > i, cur: idx === i }"
    >
      <span class="sf__dot">{{ idx > i ? '✓' : i + 1 }}</span>
      <span class="sf__label">{{ s }}</span>
      <span v-if="i < steps.length - 1" class="sf__line" />
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  steps: { type: Array, required: true },
  status: { type: String, required: true },
});

const idx = computed(() => {
  const i = props.steps.indexOf(props.status);
  return i < 0 ? 0 : i;
});
</script>

<style scoped>
.sf { display: flex; align-items: center; gap: 0; flex-wrap: wrap; }
.sf__step { display: flex; align-items: center; gap: 7px; position: relative; padding-right: 26px; }
.sf__dot {
  width: 22px; height: 22px; flex: none; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  font-size: 11px; font-variant-numeric: tabular-nums;
  background: #eef2f6; color: #98a6b7; border: 1px solid #e2e9f0;
  transition: all 0.2s;
}
.sf__label { font-size: 12.5px; color: #98a6b7; white-space: nowrap; }
.sf__line { position: absolute; right: 4px; top: 11px; width: 18px; height: 1px; background: #e2e9f0; }

.sf__step.done .sf__dot { background: #e8f5ee; color: #16a34a; border-color: #bfe5cf; }
.sf__step.done .sf__label { color: #45566b; }
.sf__step.done .sf__line { background: #bfe5cf; }
.sf__step.cur .sf__dot { background: #1668dc; color: #fff; border-color: #1668dc; box-shadow: 0 0 0 3px rgba(22, 104, 220, 0.14); }
.sf__step.cur .sf__label { color: #1668dc; font-weight: 600; }
</style>
