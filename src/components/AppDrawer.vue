<template>
  <div v-if="modelValue" class="drawer" :class="`drawer--${theme}`" @click.self="close">
    <div class="drawer__mask" @click="close"></div>
    <aside class="drawer__panel" :style="{ width: width + 'px' }">
      <header class="drawer__head">
        <div class="drawer__titles">
          <h3 class="drawer__title">{{ title }}</h3>
          <p v-if="subtitle" class="drawer__subtitle">{{ subtitle }}</p>
        </div>
        <slot name="head" />
        <button class="drawer__close" @click="close">✕</button>
      </header>
      <div class="drawer__body">
        <slot />
      </div>
      <footer v-if="$slots.footer" class="drawer__foot">
        <slot name="footer" />
      </footer>
    </aside>
  </div>
</template>

<script setup>
const props = defineProps({
  modelValue: Boolean,
  title: String,
  subtitle: String,
  width: { type: Number, default: 720 },
  theme: { type: String, default: 'light' }, // light | dark
});
const emit = defineEmits(['update:modelValue', 'close']);
function close() {
  emit('update:modelValue', false);
  emit('close');
}
void props;
</script>

<style scoped>
.drawer { position: fixed; inset: 0; z-index: 900; }
.drawer__mask { position: absolute; inset: 0; background: rgba(15, 28, 45, 0.35); }
.drawer__panel {
  position: absolute; top: 0; right: 0; bottom: 0;
  max-width: 96vw;
  display: flex; flex-direction: column;
  background: #fff;
  box-shadow: -12px 0 36px rgba(15, 28, 45, 0.18);
  animation: slideIn 0.28s cubic-bezier(0.22, 0.7, 0.3, 1);
}
@keyframes slideIn { from { transform: translateX(36px); opacity: 0.4; } to { transform: none; opacity: 1; } }

.drawer__head {
  display: flex; align-items: flex-start; gap: 10px;
  padding: 16px 18px 12px; border-bottom: 1px solid #eef2f5;
}
.drawer__titles { min-width: 0; }
.drawer__title { margin: 0; font-size: 16px; font-weight: 600; color: #1f2d3d; }
.drawer__subtitle { margin: 4px 0 0; font-size: 12px; color: #98a6b7; }
.drawer__close {
  margin-left: auto; width: 28px; height: 28px; flex: none;
  border: 1px solid #e8edf2; background: #fff; border-radius: 6px;
  color: #98a6b7; cursor: pointer; font-size: 13px;
}
.drawer__close:hover { color: #ff4d5e; border-color: #ffccd1; }
.drawer__body { flex: 1; overflow: auto; padding: 14px 18px; }
.drawer__foot {
  flex: none; padding: 12px 18px; border-top: 1px solid #eef2f5;
  display: flex; gap: 10px; align-items: center; background: #fafcfd;
}

/* 深色（驾驶舱大屏） */
.drawer--dark .drawer__mask { background: rgba(2, 8, 16, 0.55); }
.drawer--dark .drawer__panel {
  background: linear-gradient(180deg, rgba(10, 34, 56, 0.98), rgba(6, 18, 31, 0.98));
  border-left: 1px solid rgba(53, 224, 230, 0.35);
  box-shadow: -16px 0 48px rgba(53, 224, 230, 0.18);
}
.drawer--dark .drawer__head { border-bottom-color: rgba(53, 224, 230, 0.2); }
.drawer--dark .drawer__title { color: #d8f6ff; text-shadow: 0 0 10px rgba(53, 224, 230, 0.5); }
.drawer--dark .drawer__subtitle { color: #6fa9c4; }
.drawer--dark .drawer__close {
  background: rgba(10, 34, 56, 0.6); border-color: rgba(53, 224, 230, 0.3); color: #6fa9c4;
}
.drawer--dark .drawer__close:hover { color: #ff6b77; border-color: rgba(255, 107, 119, 0.5); }
.drawer--dark .drawer__foot { background: rgba(6, 18, 31, 0.6); border-top-color: rgba(53, 224, 230, 0.2); }
</style>
