<template>
  <div ref="el" class="chart"></div>
</template>

<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue';
import * as echarts from 'echarts';

const props = defineProps({ option: { type: Object, required: true } });
const emit = defineEmits(['chart-click']);
const el = ref(null);
let chart = null;

onMounted(() => {
  chart = echarts.init(el.value);
  chart.setOption(props.option);
  chart.on('click', (p) => emit('chart-click', p));
  window.addEventListener('resize', resize);
});
watch(() => props.option, (o) => chart && chart.setOption(o, true), { deep: true });
function resize() { chart && chart.resize(); }
onBeforeUnmount(() => {
  window.removeEventListener('resize', resize);
  chart && chart.dispose();
});
</script>

<style scoped>
.chart { width: 100%; height: 100%; }
</style>
