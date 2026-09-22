<template>
  <div class="page">
    <!-- 指标 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--5">
        <div class="stat-tile">
          <div class="stat-tile__label">公告总数</div>
          <div class="stat-tile__value">{{ ns.total }}<em>条</em></div>
          <div class="stat-tile__sub">已发布 {{ ns.published }} · 草稿 {{ ns.draft }}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">紧急公告</div>
          <div class="stat-tile__value stat-tile__value--red">{{ ns.urgent }}<em>条</em></div>
          <div class="stat-tile__sub">重大缺陷与安全事件通报</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">平均阅读率</div>
          <div class="stat-tile__value stat-tile__value--green">{{ ns.readRate }}<em>%</em></div>
          <div class="stat-tile__sub">按在册 46 人统计</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">公告类型</div>
          <div class="stat-tile__value">{{ types.length }}<em>类</em></div>
          <div class="stat-tile__sub">{{ types.join(' / ') }}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">最近发布</div>
          <div class="stat-tile__value" style="font-size:16px">{{ latest.title.slice(0, 14) }}…</div>
          <div class="stat-tile__sub">{{ latest.publisher }} · {{ fmt(latest.publishAt) }}</div>
        </div>
      </div>
    </AppCard>

    <!-- 公告列表 -->
    <AppCard title="通知公告" :extra="`共 ${filtered.length} 条`">
      <template #actions>
        <button class="btn btn--primary btn--sm" @click="showForm = !showForm">{{ showForm ? '取消' : '＋ 新建公告' }}</button>
      </template>

      <div v-if="showForm" class="form">
        <label class="filters__item"><span>标题</span><input v-model.trim="draft.title" placeholder="公告标题" style="width:300px" /></label>
        <label class="filters__item"><span>类型</span>
          <select v-model="draft.type"><option v-for="t in types" :key="t" :value="t">{{ t }}</option></select>
        </label>
        <label class="filters__item"><span>级别</span>
          <select v-model="draft.level"><option v-for="l in ['普通', '重要', '紧急']" :key="l" :value="l">{{ l }}</option></select>
        </label>
        <label class="filters__item"><span>发布范围</span>
          <select v-model="draft.scope"><option>全体用户</option><option>全部风场</option><option>检修中心 / 各运维站</option></select>
        </label>
        <input v-model.trim="draft.content" class="form__content" placeholder="公告正文（摘要）" />
        <button class="btn btn--primary btn--sm" @click="submit">保存为草稿</button>
      </div>

      <div class="filters filters--inline">
        <label class="filters__item"><span>类型</span>
          <select v-model="f.type"><option value="">全部</option><option v-for="t in types" :key="t" :value="t">{{ t }}</option></select>
        </label>
        <label class="filters__item"><span>级别</span>
          <select v-model="f.level"><option value="">全部</option><option v-for="l in ['普通', '重要', '紧急']" :key="l" :value="l">{{ l }}</option></select>
        </label>
        <label class="filters__item"><span>状态</span>
          <select v-model="f.status"><option value="">全部</option><option v-for="s in ['已发布', '草稿']" :key="s" :value="s">{{ s }}</option></select>
        </label>
        <span class="filters__spacer"></span>
        <span class="muted">已筛选 {{ filtered.length }} 条</span>
      </div>

      <DataTable :columns="columns" :rows="filtered" :total="filtered.length" :page="1" :page-size="12" :show-pager="false" clickable @row-click="open">
        <template #cell-title="{ row }">
          <b>{{ row.title }}</b>
        </template>
        <template #cell-level="{ row }">
          <span class="tag" :style="levelStyle(row.level)">{{ row.level }}</span>
        </template>
        <template #cell-status="{ row }">
          <span class="tag" :style="row.status === '已发布'
            ? { color: '#16a34a', borderColor: '#16a34a55', background: '#16a34a14' }
            : { color: '#98a6b7', borderColor: '#98a6b755', background: '#98a6b714' }">{{ row.status }}</span>
        </template>
        <template #cell-publishAt="{ row }">{{ fmt(row.publishAt) }}</template>
        <template #cell-read="{ row }">
          <div class="bar">
            <i :style="{ width: (row.readCount / row.total) * 100 + '%' }"></i>
            <span>{{ row.readCount }} / {{ row.total }}（{{ ((row.readCount / row.total) * 100).toFixed(0) }}%）</span>
          </div>
        </template>
        <template #cell-ops="{ row }">
          <span class="link" @click.stop="open(row)">查看</span>
          <span class="link" style="margin-left:10px" @click.stop="togglePublish(row)">{{ row.status === '已发布' ? '撤回' : '发布' }}</span>
        </template>
      </DataTable>
    </AppCard>

    <!-- 公告详情 -->
    <AppDrawer v-model="drawer" :title="current ? current.title : ''" :subtitle="current ? `${current.type} · ${current.level} · ${current.publisher} · ${fmt(current.publishAt)}` : ''" :width="720">
      <template v-if="current">
        <div class="notice">
          <div class="notice__meta">
            <span class="tag" :style="levelStyle(current.level)">{{ current.level }}</span>
            <span class="tag" :style="current.status === '已发布'
              ? { color: '#16a34a', borderColor: '#16a34a55', background: '#16a34a14' }
              : { color: '#98a6b7', borderColor: '#98a6b755', background: '#98a6b714' }">{{ current.status }}</span>
            <span class="muted">发布范围：{{ current.scope }}</span>
            <span class="muted">阅读 {{ current.readCount }} / {{ current.total }} 人</span>
          </div>
          <div class="notice__body">{{ current.content }}</div>
          <div class="notice__foot">
            发布人：{{ current.publisher }} · 发布时间：{{ fmt(current.publishAt) }}
          </div>
        </div>
      </template>
      <template #footer>
        <button class="btn btn--sm" @click="togglePublish(current)">{{ current && current.status === '已发布' ? '撤回公告' : '立即发布' }}</button>
        <button class="btn btn--sm">编辑</button>
        <span class="muted" style="margin-left:auto;font-size:11.5px">演示环境：发布与撤回仅改变前端状态</span>
      </template>
    </AppDrawer>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import AppCard from '../../components/AppCard.vue';
import AppDrawer from '../../components/AppDrawer.vue';
import DataTable from '../../components/DataTable.vue';
import { notices, noticeSummary as ns } from '../../mock/sys.js';

const types = [...new Set(notices.map((n) => n.type))];
const latest = [...notices].sort((a, b) => b.publishAt - a.publishAt)[0];
const p2 = (n) => String(n).padStart(2, '0');
function fmt(d) {
  const x = new Date(d);
  return `${p2(x.getMonth() + 1)}-${p2(x.getDate())} ${p2(x.getHours())}:${p2(x.getMinutes())}`;
}

const columns = [
  { key: 'title', title: '公告标题', width: 420 },
  { key: 'type', title: '类型', width: 110 },
  { key: 'level', title: '级别', width: 84 },
  { key: 'publisher', title: '发布部门', width: 130 },
  { key: 'scope', title: '发布范围', width: 190 },
  { key: 'publishAt', title: '发布时间', width: 130, mono: true },
  { key: 'read', title: '阅读情况', width: 200 },
  { key: 'status', title: '状态', width: 88 },
  { key: 'ops', title: '操作', width: 120 },
];

const f = ref({ type: '', level: '', status: '' });
const filtered = computed(() => notices.filter((n) => (!f.value.type || n.type === f.value.type)
  && (!f.value.level || n.level === f.value.level)
  && (!f.value.status || n.status === f.value.status)));

const drawer = ref(false);
const current = ref(null);
const showForm = ref(false);
const draft = ref({ title: '', type: '系统通知', level: '普通', scope: '全体用户', content: '' });

function open(row) { current.value = row; drawer.value = true; }
function togglePublish(row) {
  if (!row) return;
  row.status = row.status === '已发布' ? '草稿' : '已发布';
  if (row.status === '已发布' && !row.readCount) row.readCount = 0;
}
function submit() {
  const d = draft.value;
  if (!d.title) return;
  notices.unshift({
    id: `N${String(notices.length + 1).padStart(3, '0')}`,
    title: d.title, type: d.type, level: d.level,
    publisher: '系统管理员', publishAt: new Date(), status: '草稿',
    readCount: 0, total: 46, scope: d.scope, content: d.content || '（待补充正文）',
  });
  showForm.value = false;
  draft.value = { title: '', type: '系统通知', level: '普通', scope: '全体用户', content: '' };
}
function levelStyle(level) {
  const c = { 紧急: '#ff4d5e', 重要: '#f59e0b', 普通: '#1668dc' }[level] || '#98a6b7';
  return { color: c, borderColor: c + '55', background: c + '14' };
}
</script>

<style scoped>
.filters--inline { box-shadow: none; background: #fafcfd; border: 1px solid #eef2f5; padding: 10px 12px; margin-bottom: 10px; }
.form {
  display: flex; flex-wrap: wrap; align-items: center; gap: 12px;
  background: #f2f7fe; border: 1px solid #d6e6fb; border-radius: 8px;
  padding: 12px; margin-bottom: 12px;
}
.form input { height: 32px; border: 1px solid #dce3ec; border-radius: 6px; padding: 0 10px; font-size: 12.5px; }
.form select { height: 32px; border: 1px solid #dce3ec; border-radius: 6px; font-size: 12.5px; }
.form__content { flex: 1; min-width: 260px; }
.notice__meta { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 14px; font-size: 12px; }
.notice__body { font-size: 13.5px; color: #1f2d3d; line-height: 2; background: #fafcfd; border: 1px solid #eef2f5; border-radius: 8px; padding: 16px 18px; }
.notice__foot { margin-top: 14px; font-size: 12px; color: #98a6b7; text-align: right; }
.bar { position: relative; height: 16px; background: #f0f4f8; border-radius: 8px; overflow: hidden; }
.bar i { position: absolute; left: 0; top: 0; bottom: 0; background: linear-gradient(90deg, #1666dc, #35c6de); }
.bar span { position: absolute; left: 8px; top: 0; line-height: 16px; font-size: 11px; color: #1f2d3d; }
</style>
