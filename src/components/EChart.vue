<template>
  <div ref="el" class="echart"></div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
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
watch(() => props.option, (o) => { if (chart && o) chart.setOption(o, true); }, { deep: true });
function resize() { if (chart) chart.resize(); }
onBeforeUnmount(() => {
  window.removeEventListener('resize', resize);
  if (chart) chart.dispose();
});
</script>

<style scoped>
.echart { width: 100%; height: 100%; min-height: 180px; }
</style>
