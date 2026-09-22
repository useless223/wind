<template>
  <section class="panel">
    <header class="panel__header">
      <span class="panel__arrow"></span>
      <span class="panel__title">{{ title }}</span>
      <span
        v-if="extra"
        class="panel__extra"
        :class="{ 'panel__extra--link': drillable }"
        @click="drillable && $emit('drill')"
      >{{ extra }}<em v-if="drillable">›</em></span>
      <slot name="actions" />
    </header>
    <div class="panel__body">
      <slot />
    </div>
  </section>
</template>

<script setup>
defineProps({ title: String, extra: String, drillable: Boolean });
defineEmits(['drill']);
</script>

<style scoped>
.panel {
  position: relative;
  background: linear-gradient(180deg, rgba(10, 34, 56, 0.55), rgba(6, 18, 31, 0.35));
  border: 1px solid rgba(53, 224, 230, 0.22);
  box-shadow: inset 0 0 24px rgba(30, 98, 141, 0.25);
  backdrop-filter: blur(2px);
  clip-path: polygon(0 0, calc(100% - 14px) 0, 100% 14px, 100% 100%, 14px 100%, 0 calc(100% - 14px));
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.panel::before, .panel::after {
  content: '';
  position: absolute;
  width: 26px; height: 26px;
  border: 2px solid #35e0e6;
  pointer-events: none;
}
.panel::before { top: -1px; left: -1px; border-right: none; border-bottom: none; }
.panel::after { bottom: -1px; right: -1px; border-left: none; border-top: none; }
.panel__header {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 12px;
  background: linear-gradient(90deg, rgba(46, 159, 185, 0.35), transparent 70%);
  border-bottom: 1px solid rgba(53, 224, 230, 0.18);
  flex: none;
}
.panel__arrow {
  width: 0; height: 0;
  border-top: 5px solid transparent;
  border-bottom: 5px solid transparent;
  border-left: 8px solid #35e0e6;
  filter: drop-shadow(0 0 4px #35e0e6);
}
.panel__title {
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 2px;
  color: #d8f6ff;
  text-shadow: 0 0 8px rgba(53, 224, 230, 0.6);
}
.panel__extra {
  margin-left: auto;
  font-size: 11px;
  color: #6fa9c4;
  letter-spacing: 1px;
}
.panel__extra--link { cursor: pointer; color: #35e0e6; pointer-events: auto; }
.panel__extra--link:hover { color: #acf1ff; text-shadow: 0 0 8px rgba(53, 224, 230, 0.8); }
.panel__extra em { font-style: normal; margin-left: 2px; }
.panel__body { flex: 1; min-height: 0; padding: 8px 12px; }
</style>
