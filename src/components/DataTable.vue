<template>
  <div class="dt" :class="[`dt--${theme}`, { 'dt--clickable': clickable }]">
    <div class="dt__scroll">
      <table class="dt__table">
        <thead>
          <tr>
            <th v-if="index" style="width:52px">序号</th>
            <th
              v-for="c in columns" :key="c.key"
              :style="{ width: c.width ? c.width + 'px' : undefined, textAlign: c.align || 'left' }"
            >{{ c.title }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="!rows.length">
            <td :colspan="columns.length + (index ? 1 : 0)" class="dt__empty">{{ emptyText }}</td>
          </tr>
          <tr
            v-for="(row, i) in rows" :key="row[rowKey] ?? i"
            @click="clickable && $emit('row-click', row)"
          >
            <td v-if="index" class="dt__idx">{{ (page - 1) * pageSize + i + 1 }}</td>
            <td
              v-for="c in columns" :key="c.key"
              :style="{ textAlign: c.align || 'left' }"
              :class="[c.class, { mono: c.mono }]"
            >
              <slot :name="`cell-${c.key}`" :row="row" :value="row[c.key]">
                {{ row[c.key] ?? '—' }}
              </slot>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="showPager" class="dt__pager">
      <span class="dt__total">共 {{ total }} 条记录</span>
      <div class="dt__btns">
        <button class="dt__btn" :disabled="page <= 1" @click="setPage(page - 1)">‹</button>
        <button
          v-for="p in pages" :key="p"
          class="dt__btn" :class="{ on: p === page }" @click="setPage(p)"
        >{{ p }}</button>
        <button class="dt__btn" :disabled="page >= pageCount" @click="setPage(page + 1)">›</button>
      </div>
      <span class="dt__size">{{ pageSize }} 条/页</span>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  columns: { type: Array, required: true },
  rows: { type: Array, default: () => [] },
  rowKey: { type: String, default: 'id' },
  total: { type: Number, default: 0 },
  page: { type: Number, default: 1 },
  pageSize: { type: Number, default: 10 },
  index: { type: Boolean, default: true },
  clickable: { type: Boolean, default: false },
  showPager: { type: Boolean, default: true },
  emptyText: { type: String, default: '暂无数据' },
  theme: { type: String, default: 'light' },
});
const emit = defineEmits(['update:page', 'update:pageSize', 'row-click']);

const pageCount = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)));
const pages = computed(() => {
  const n = pageCount.value;
  const cur = props.page;
  const out = [];
  let s = Math.max(1, cur - 2);
  const e = Math.min(n, s + 4);
  s = Math.max(1, e - 4);
  for (let i = s; i <= e; i++) out.push(i);
  return out;
});
function setPage(p) {
  if (p < 1 || p > pageCount.value || p === props.page) return;
  emit('update:page', p);
}
</script>

<style scoped>
.dt { display: flex; flex-direction: column; min-width: 0; }
.dt__scroll { overflow-x: auto; }
.dt__table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.dt__table th {
  text-align: left; padding: 10px 12px; background: #f7f9fb; color: #6b7c93;
  font-weight: 500; border-bottom: 1px solid #eef2f5; white-space: nowrap;
}
.dt__table td {
  padding: 9px 12px; border-bottom: 1px solid #f2f5f8; color: #45566b;
  white-space: nowrap; vertical-align: middle;
}
.dt--clickable tbody tr { cursor: pointer; }
.dt__table tbody tr:hover { background: #f7fafd; }
.dt__idx { color: #98a6b7; font-variant-numeric: tabular-nums; }
.dt__empty { text-align: center; color: #98a6b7; padding: 32px 0; }
.mono { font-variant-numeric: tabular-nums; color: #1f2d3d; }

.dt__pager { display: flex; align-items: center; gap: 14px; margin-top: 12px; font-size: 12.5px; color: #6b7c93; }
.dt__btns { display: flex; gap: 6px; margin-left: auto; }
.dt__btn {
  min-width: 28px; height: 28px; padding: 0 6px; border: 1px solid #dce3ec; border-radius: 6px;
  background: #fff; color: #45566b; cursor: pointer; font-size: 12.5px;
}
.dt__btn.on { background: #1668dc; border-color: #1668dc; color: #fff; }
.dt__btn:disabled { opacity: 0.4; cursor: not-allowed; }

/* 深色（驾驶舱浮层） */
.dt--dark .dt__table th { background: rgba(53, 224, 230, 0.07); color: #6fa9c4; border-bottom-color: rgba(53, 224, 230, 0.2); }
.dt--dark .dt__table td { color: #c4e6f5; border-bottom-color: rgba(53, 224, 230, 0.1); }
.dt--dark .dt__table tbody tr:hover { background: rgba(53, 224, 230, 0.06); }
.dt--dark .mono { color: #acf1ff; }
.dt--dark .dt__idx { color: #5f8ca6; }
.dt--dark .dt__empty { color: #6fa9c4; }
.dt--dark .dt__pager { color: #6fa9c4; }
.dt--dark .dt__btn {
  background: rgba(10, 34, 56, 0.6); border-color: rgba(53, 224, 230, 0.28); color: #9fd8ec;
}
.dt--dark .dt__btn.on { background: linear-gradient(90deg, #1e628d, #2e9fb9); border-color: #35e0e6; color: #eafcff; }
</style>
