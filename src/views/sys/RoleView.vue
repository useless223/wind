<template>
  <div class="page">
    <!-- 指标 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">角色数量</div>
          <div class="stat-tile__value">{{ rs.total }}<em>个</em></div>
          <div class="stat-tile__sub">启用 {{ rs.enabled }} 个</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">关联用户</div>
          <div class="stat-tile__value">{{ rs.users }}<em>人</em></div>
          <div class="stat-tile__sub">平均 {{ (rs.users / rs.total).toFixed(1) }} 人/角色</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">权限项</div>
          <div class="stat-tile__value">{{ rs.perms }}<em>项</em></div>
          <div class="stat-tile__sub">{{ permissionGroups.length }} 个功能分组</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">数据范围类型</div>
          <div class="stat-tile__value">4<em>种</em></div>
          <div class="stat-tile__sub">全部 / 本公司 / 本场站 / 只读</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">最小权限角色</div>
          <div class="stat-tile__value" style="font-size:16px">{{ minRole.name }}</div>
          <div class="stat-tile__sub">仅 {{ minRole.perms.length }} 项菜单</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">最大权限角色</div>
          <div class="stat-tile__value" style="font-size:16px">{{ maxRole.name }}</div>
          <div class="stat-tile__sub">全 {{ maxRole.perms.length }} 项菜单</div>
        </div>
      </div>
    </AppCard>

    <div class="cols cols--1-2">
      <!-- 角色列表 -->
      <AppCard title="角色列表" extra="点击查看权限矩阵">
        <div class="rlist">
          <button v-for="r in roles" :key="r.id" class="ritem" :class="{ on: r.id === active.id }" @click="activeId = r.id">
            <div class="ritem__head">
              <b>{{ r.name }}</b>
              <span class="tag" :style="r.status === '启用'
                ? { color: '#16a34a', borderColor: '#16a34a55', background: '#16a34a14' }
                : { color: '#98a6b7', borderColor: '#98a6b755', background: '#98a6b714' }">{{ r.status }}</span>
            </div>
            <div class="ritem__code mono">{{ r.code }}</div>
            <div class="ritem__meta">
              <span>{{ r.count }} 人</span>
              <span>{{ r.perms.length }} 项权限</span>
              <span>{{ scopeLabel(r.dataScope) }}</span>
            </div>
          </button>
        </div>
      </AppCard>

      <!-- 权限矩阵 -->
      <div class="stack">
        <AppCard :title="`${active.name} · 权限矩阵`" :extra="`${active.code} · ${active.perms.length} / ${PERMISSIONS.length} 项`">
          <template #actions>
            <span class="muted" style="font-size:11.5px">{{ active.desc }}</span>
          </template>
          <div class="matrix">
            <div v-for="g in permissionGroups" :key="g.group" class="matrix__group">
              <div class="matrix__gt">
                <b>{{ g.group }}</b>
                <span class="muted">{{ g.list.filter((p) => active.perms.includes(p.code)).length }} / {{ g.list.length }}</span>
              </div>
              <div class="matrix__items">
                <label
                  v-for="p in g.list" :key="p.code"
                  class="perm" :class="{ on: active.perms.includes(p.code) }"
                >
                  <input type="checkbox" :checked="active.perms.includes(p.code)" disabled />
                  <span>{{ p.name }}</span>
                  <em class="mono">{{ p.code }}</em>
                </label>
              </div>
            </div>
          </div>
          <div class="muted" style="font-size:11.5px;margin-top:10px">
            演示环境：权限矩阵为只读展示，保存动作不会写入后端。
          </div>
        </AppCard>

        <AppCard title="角色信息">
          <dl class="kv kv--3">
            <div><dt>角色名称</dt><dd>{{ active.name }}</dd></div>
            <div><dt>角色编码</dt><dd class="mono">{{ active.code }}</dd></div>
            <div><dt>数据范围</dt><dd>{{ scopeLabel(active.dataScope) }}</dd></div>
            <div><dt>关联用户</dt><dd class="mono">{{ active.count }} 人</dd></div>
            <div><dt>权限项</dt><dd class="mono">{{ active.perms.length }} 项</dd></div>
            <div><dt>状态</dt><dd>{{ active.status }}</dd></div>
            <div><dt>创建时间</dt><dd class="mono">{{ active.createdAt }}</dd></div>
            <div><dt>角色说明</dt><dd>{{ active.desc }}</dd></div>
          </dl>
        </AppCard>
      </div>
    </div>

    <!-- 角色对比表 -->
    <AppCard title="角色权限对比" extra="按功能分组统计各角色可见菜单数">
      <DataTable :columns="columns" :rows="rows" :total="rows.length" :page="1" :page-size="10" :show-pager="false">
        <template #cell-name="{ row }">
          <b>{{ row.name }}</b>
          <span class="muted mono" style="margin-left:6px">{{ row.code }}</span>
        </template>
        <template #cell-perms="{ row }">
          <div class="bar"><i :style="{ width: (row.permCount / PERMISSIONS.length) * 100 + '%' }"></i><span>{{ row.permCount }} / {{ PERMISSIONS.length }}</span></div>
        </template>
        <template #cell-status="{ row }">
          <span class="tag" :style="row.status === '启用'
            ? { color: '#16a34a', borderColor: '#16a34a55', background: '#16a34a14' }
            : { color: '#98a6b7', borderColor: '#98a6b755', background: '#98a6b714' }">{{ row.status }}</span>
        </template>
        <template #cell-ops="{ row }"><span class="link" @click="activeId = row.id">查看权限</span></template>
      </DataTable>
    </AppCard>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import AppCard from '../../components/AppCard.vue';
import DataTable from '../../components/DataTable.vue';
import { roles, roleSummary as rs, PERMISSIONS, permissionGroups } from '../../mock/sys.js';

const activeId = ref(roles[1].id);
const active = computed(() => roles.find((r) => r.id === activeId.value) || roles[0]);
const minRole = [...roles].sort((a, b) => a.perms.length - b.perms.length)[0];
const maxRole = [...roles].sort((a, b) => b.perms.length - a.perms.length)[0];

const rows = computed(() => roles.map((r) => ({ ...r, permCount: r.perms.length })));
const columns = [
  { key: 'name', title: '角色', width: 240 },
  { key: 'scope', title: '数据范围', width: 150 },
  { key: 'count', title: '关联用户', width: 100, mono: true, align: 'right' },
  { key: 'perms', title: '可见菜单', width: 220 },
  { key: 'status', title: '状态', width: 90 },
  { key: 'createdAt', title: '创建时间', width: 120, mono: true },
  { key: 'desc', title: '说明', width: 380 },
  { key: 'ops', title: '操作', width: 110 },
];

function scopeLabel(s) {
  return { all: '全部数据', company: '本公司全部风场', farm: '所属风场', readonly: '只读演示数据' }[s] || s;
}
</script>

<style scoped>
.stack { display: flex; flex-direction: column; gap: 14px; }
.rlist { display: flex; flex-direction: column; gap: 8px; }
.ritem { text-align: left; cursor: pointer; border: 1px solid #eef2f5; background: #fff; border-radius: 8px; padding: 10px 12px; transition: all 0.15s; }
.ritem:hover { border-color: #1668dc; }
.ritem.on { border-color: #1668dc; background: #f2f7fe; box-shadow: 0 2px 8px rgba(22, 104, 220, 0.1); }
.ritem__head { display: flex; align-items: center; gap: 8px; }
.ritem__head b { font-size: 13.5px; color: #1f2d3d; }
.ritem__head .tag { margin-left: auto; }
.ritem__code { font-size: 11px; color: #98a6b7; margin: 3px 0 5px; }
.ritem__meta { display: flex; gap: 12px; font-size: 11.5px; color: #6b7c93; }

.matrix { display: flex; flex-direction: column; gap: 14px; }
.matrix__gt { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; font-size: 13px; color: #1f2d3d; }
.matrix__gt span { font-size: 11.5px; }
.matrix__items { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.perm {
  display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: #98a6b7;
  border: 1px solid #f0f4f8; background: #fafcfd; border-radius: 6px; padding: 7px 10px;
}
.perm.on { color: #1668dc; border-color: #d6e6fb; background: #f2f7fe; }
.perm input { accent-color: #1668dc; }
.perm em { font-style: normal; font-size: 10.5px; color: #b6c2cf; margin-left: auto; }
.bar { position: relative; height: 16px; background: #f0f4f8; border-radius: 8px; overflow: hidden; }
.bar i { position: absolute; left: 0; top: 0; bottom: 0; background: linear-gradient(90deg, #1668dc, #35c6de); }
.bar span { position: absolute; left: 8px; top: 0; line-height: 16px; font-size: 11px; color: #1f2d3d; }
</style>
