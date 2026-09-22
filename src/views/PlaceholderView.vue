<template>
  <div class="todo card">
    <div class="todo__icon">🧭</div>
    <div class="todo__name">{{ moduleName }}</div>
    <div class="todo__desc">未找到该页面。请从左侧菜单进入具体模块，或返回分析页重新导航。</div>
    <button class="btn" @click="goHome">返回分析页</button>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';

const route = useRoute();
const router = useRouter();

// 路由形如 /todo/{分组}/{模块}；重复通配符 pathMatch 是数组
const moduleName = computed(() => {
  const p = route.params.pathMatch;
  const seg = (Array.isArray(p) ? p : String(p || '').split('/')).filter(Boolean);
  return seg[0] === 'todo' ? seg.slice(1).join(' · ') || '功能模块' : seg.join(' · ') || '功能模块';
});

function goHome() { router.push('/home'); }
</script>

<style scoped>
.card { background: #fff; border-radius: 10px; box-shadow: 0 1px 3px rgba(31,45,61,0.05); }
.todo {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  min-height: 60vh; gap: 10px; text-align: center; padding: 40px;
}
.todo__icon { font-size: 44px; }
.todo__name { font-size: 18px; font-weight: 600; color: #1f2d3d; }
.todo__desc { font-size: 13px; color: #98a6b7; max-width: 420px; line-height: 1.7; }
.btn {
  margin-top: 8px; height: 32px; padding: 0 18px; border-radius: 6px; font-size: 12.5px;
  cursor: pointer; border: 1px solid #1668dc; background: #1668dc; color: #fff;
}
</style>
