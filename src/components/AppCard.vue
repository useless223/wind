<template>
  <section class="card" :class="{ 'card--flat': flat }">
    <header v-if="title || $slots.head || $slots.actions" class="card__head">
      <b v-if="title">{{ title }}</b>
      <slot name="head" />
      <div class="card__right">
        <slot name="actions" />
        <span v-if="extra" class="card__extra">{{ extra }}</span>
      </div>
    </header>
    <div class="card__body" :class="{ 'card__body--tight': tight }">
      <slot />
    </div>
  </section>
</template>

<script setup>
defineProps({
  title: String,
  extra: String,
  flat: Boolean,
  tight: Boolean,
});
</script>

<style scoped>
.card {
  background: #fff;
  border-radius: 10px;
  box-shadow: 0 1px 3px rgba(31, 45, 61, 0.05);
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.card--flat { box-shadow: none; border: 1px solid #eef2f5; }
.card + .card { margin-top: 14px; }
.card__head {
  display: flex; align-items: center; gap: 10px;
  padding: 14px 16px 10px;
}
.card__head b { font-size: 15px; color: #1f2d3d; }
.card__right { margin-left: auto; display: flex; align-items: center; gap: 10px; }
.card__extra { font-size: 12px; color: #98a6b7; }
.card__body { padding: 0 16px 16px; }
.card__body--tight { padding: 0; }
</style>
