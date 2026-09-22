// 巡检报告图表：网页版与 Word 版共用同一套 ECharts 配置，保证两份报告图形一致。
//
// 配色遵循中国电力行业报告习惯：缺陷等级采用「红—橙—蓝」暖到冷的分级色，
// 与平台内 LevelTag 组件的配色保持统一。

export const LEVEL_COLOR = { 危急: '#ff4d5e', 严重: '#f59e0b', 一般: '#1668dc' };
const PALETTE = ['#1668dc', '#35c6de', '#f59e0b', '#7c3aed', '#16a34a', '#ff4d5e', '#0d9488', '#98a6b7'];

/** 缺陷等级分布（环形图） */
export function levelPieOption(report) {
  const c = report.stats.byLevelCount;
  return {
    color: [LEVEL_COLOR.危急, LEVEL_COLOR.严重, LEVEL_COLOR.一般],
    tooltip: { trigger: 'item', formatter: '{b}：{c} 处（{d}%）' },
    legend: { bottom: 0, itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11, color: '#45566b' } },
    series: [{
      type: 'pie',
      radius: ['46%', '68%'],
      center: ['50%', '45%'],
      avoidLabelOverlap: true,
      label: { formatter: '{b}\n{c} 处', fontSize: 11, color: '#1f2d3d', lineHeight: 15 },
      labelLine: { length: 10, length2: 8 },
      data: [
        { name: '危急', value: c.危急 },
        { name: '严重', value: c.严重 },
        { name: '一般', value: c.一般 },
      ].filter((d) => d.value > 0),
    }],
  };
}

/** 缺陷类型分布（横向条形图，便于放长类型名） */
export function typeBarOption(report) {
  const list = report.stats.byType.slice(0, 8).slice().reverse();
  return {
    grid: { left: 90, right: 46, top: 12, bottom: 18 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: { type: 'value', splitLine: { lineStyle: { color: '#eef2f5' } }, axisLabel: { fontSize: 10, color: '#98a6b7' } },
    yAxis: {
      type: 'category',
      data: list.map((t) => t.type),
      axisLine: { lineStyle: { color: '#e8edf2' } },
      axisTick: { show: false },
      axisLabel: { fontSize: 11, color: '#45566b' },
    },
    series: [{
      type: 'bar',
      barWidth: '58%',
      label: { show: true, position: 'right', fontSize: 10, color: '#6b7c93', formatter: '{c} 处' },
      itemStyle: { color: '#1668dc', borderRadius: [0, 3, 3, 0] },
      data: list.map((t) => t.count),
    }],
  };
}

/** 缺陷部件分布（分组条形图：按等级堆叠） */
export function partBarOption(report) {
  const parts = report.stats.byPart.map((p) => p.name);
  const byPartLevel = {};
  for (const d of report.defects) {
    byPartLevel[d.part] = byPartLevel[d.part] || { 危急: 0, 严重: 0, 一般: 0 };
    byPartLevel[d.part][d.level]++;
  }
  return {
    color: [LEVEL_COLOR.危急, LEVEL_COLOR.严重, LEVEL_COLOR.一般],
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { top: 0, itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11, color: '#45566b' } },
    grid: { left: 46, right: 20, top: 34, bottom: 24 },
    xAxis: {
      type: 'category',
      data: parts,
      axisLine: { lineStyle: { color: '#e8edf2' } },
      axisTick: { show: false },
      axisLabel: { fontSize: 11, color: '#45566b' },
    },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: '#eef2f5' } }, axisLabel: { fontSize: 10, color: '#98a6b7' } },
    series: ['一般', '严重', '危急'].map((lv) => ({
      name: lv,
      type: 'bar',
      stack: 'total',
      barWidth: '46%',
      label: { show: true, fontSize: 10, color: '#fff', formatter: (p) => (p.value > 0 ? p.value : '') },
      data: parts.map((p) => byPartLevel[p]?.[lv] || 0),
    })),
  };
}

/** 各风场缺陷密度对比（仅集群任务使用） */
export function farmDensityOption(defects) {
  const m = new Map();
  for (const d of defects) {
    if (!m.has(d.farmName)) m.set(d.farmName, { n: 0, t: new Set() });
    m.get(d.farmName).n++;
    m.get(d.farmName).t.add(d.turbineId);
  }
  const rows = [...m.entries()]
    .map(([name, v]) => ({ name: name.replace('风电场', ''), value: v.n }))
    .sort((a, b) => b.value - a.value);
  return {
    grid: { left: 82, right: 46, top: 12, bottom: 18 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: { type: 'value', splitLine: { lineStyle: { color: '#eef2f5' } }, axisLabel: { fontSize: 10, color: '#98a6b7' } },
    yAxis: { type: 'category', data: rows.map((r) => r.name).reverse(), axisTick: { show: false }, axisLine: { lineStyle: { color: '#e8edf2' } }, axisLabel: { fontSize: 11, color: '#45566b' } },
    series: [{
      type: 'bar', barWidth: '56%',
      label: { show: true, position: 'right', fontSize: 10, color: '#6b7c93', formatter: '{c} 处' },
      itemStyle: { color: '#35c6de', borderRadius: [0, 3, 3, 0] },
      data: rows.map((r) => r.value).reverse(),
    }],
  };
}

export function chartOptionOf(kind, report) {
  if (kind === 'levelPie') return levelPieOption(report);
  if (kind === 'typeBar') return typeBarOption(report);
  if (kind === 'partBar') return partBarOption(report);
  if (kind === 'farmDensity') return farmDensityOption(report.defects);
  return null;
}

/* =========================================================================
 * 离屏渲染：ECharts option → PNG base64
 * 用于把网页版图表原样嵌入 Word 报告。
 * ======================================================================= */

let echartsMod = null;

async function getEcharts() {
  if (!echartsMod) echartsMod = await import('echarts');
  return echartsMod;
}

/**
 * 把 ECharts 配置渲染为 PNG base64（不含 data URI 前缀）。
 * 通过离屏容器渲染，不干扰页面布局。
 */
export async function chartToPngBase64(option, { width = 900, height = 460, pixelRatio = 2 } = {}) {
  const echarts = await getEcharts();
  const box = document.createElement('div');
  box.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}px;height:${height}px;background:#fff;`;
  document.body.appendChild(box);
  let chart = null;
  try {
    chart = echarts.init(box, null, { renderer: 'canvas', width, height });
    chart.setOption({ animation: false, backgroundColor: '#ffffff', ...option });
    const url = chart.getDataURL({ type: 'png', pixelRatio, backgroundColor: '#ffffff' });
    return url.replace(/^data:image\/png;base64,/, '');
  } catch (e) {
    console.warn('[report] 图表渲染失败：', e);
    return null;
  } finally {
    if (chart) chart.dispose();
    box.remove();
  }
}
