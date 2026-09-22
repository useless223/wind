<template>
  <div class="page">
    <!-- 指标 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">部门数量</div>
          <div class="stat-tile__value">{{ departments.length }}<em>个</em></div>
          <div class="stat-tile__sub">三级运维体系：公司 → 部室 → 班组</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">在编人数</div>
          <div class="stat-tile__value">{{ totalPeople }}<em>人</em></div>
          <div class="stat-tile__sub">全部为风电场运维人员</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">最大部门</div>
          <div class="stat-tile__value" style="font-size:16px">{{ biggest.name }}</div>
          <div class="stat-tile__sub">{{ biggest.count }} 人</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">一线班组</div>
          <div class="stat-tile__value">{{ frontline }}<em>个</em></div>
          <div class="stat-tile__sub">检修中心与运维站点</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">系统账号</div>
          <div class="stat-tile__value">{{ users.length }}<em>个</em></div>
          <div class="stat-tile__sub">账号与人员基本一对一</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">覆盖风场</div>
          <div class="stat-tile__value">{{ farmCount }}<em>个</em></div>
          <div class="stat-tile__sub">由运维站分别负责</div>
        </div>
      </div>
    </AppCard>

    <div class="cols cols--1-2">
      <!-- 部门树 -->
      <AppCard title="组织架构" extra="点击选择部门">
        <div class="tree">
          <template v-for="root in deptTree" :key="root.id">
            <button class="tnode" :class="{ on: root.id === active.id }" @click="activeId = root.id">
              <span class="tnode__name">🏢 {{ root.name }}</span>
              <span class="tnode__num">{{ root.count }} 人</span>
            </button>
            <template v-for="lv2 in root.children" :key="lv2.id">
              <button class="tnode tnode--lv2" :class="{ on: lv2.id === active.id }" @click="activeId = lv2.id">
                <span class="tnode__name">{{ lv2.name }}</span>
                <span class="tnode__num">{{ lv2.count }} 人</span>
              </button>
              <template v-for="lv3 in lv2.children" :key="lv3.id">
                <button
                  class="tnode tnode--lv3" :class="{ on: lv3.id === active.id }" @click="activeId = lv3.id"
                >
                  <span class="tnode__name">{{ lv3.name }}</span>
                  <span class="tnode__num">{{ lv3.count }} 人</span>
                </button>
                <button
                  v-for="lv4 in lv3.children" :key="lv4.id"
                  class="tnode tnode--lv4" :class="{ on: lv4.id === active.id }" @click="activeId = lv4.id"
                >
                  <span class="tnode__name">{{ lv4.name }}</span>
                  <span class="tnode__num">{{ lv4.count }} 人</span>
                </button>
              </template>
            </template>
          </template>
        </div>
      </AppCard>

      <!-- 部门详情 -->
      <div class="stack">
        <AppCard :title="active.name" :extra="`${active.count} 人`">
          <dl class="kv kv--3">
            <div><dt>部门编号</dt><dd class="mono">{{ active.id }}</dd></div>
            <div><dt>部门负责人</dt><dd>{{ active.leader }}</dd></div>
            <div><dt>联系电话</dt><dd class="mono">{{ active.phone }}</dd></div>
            <div><dt>上级部门</dt><dd>{{ parentName }}</dd></div>
            <div><dt>在编人数</dt><dd class="mono">{{ active.count }} 人</dd></div>
            <div><dt>下级部门</dt><dd class="mono">{{ children.length }} 个</dd></div>
          </dl>
        </AppCard>

        <AppCard title="部门成员" :extra="`共 ${members.length} 人（系统账号）`">
          <DataTable :columns="memberColumns" :rows="members" :total="members.length" :page="1" :page-size="8" :show-pager="false" empty-text="该系统部门下暂无账号">
            <template #cell-roleName="{ row }">
              <span class="tag" :style="{ color: '#1668dc', borderColor: '#1668dc55', background: '#1668dc14' }">{{ row.roleName }}</span>
            </template>
            <template #cell-status="{ row }">
              <span class="tag" :style="row.status === '启用'
                ? { color: '#16a34a', borderColor: '#16a34a55', background: '#16a34a14' }
                : { color: '#98a6b7', borderColor: '#98a6b755', background: '#98a6b714' }">{{ row.status }}</span>
            </template>
          </DataTable>
        </AppCard>
      </div>
    </div>

    <!-- 部门表 -->
    <AppCard title="部门列表" extra="按层级与排序号展示">
      <DataTable :columns="columns" :rows="rows" :total="rows.length" :page="1" :page-size="10" :show-pager="false" clickable @row-click="(r) => activeId = r.id">
        <template #cell-name="{ row }">
          <span :style="{ paddingLeft: (row.depth * 16) + 'px' }">{{ row.depth ? '└ ' : '' }}<b>{{ row.name }}</b></span>
        </template>
        <template #cell-parent="{ row }">{{ row.parentName }}</template>
        <template #cell-count="{ row }">
          <div class="bar"><i :style="{ width: (row.count / totalPeople) * 100 * 3 + '%' }"></i><span>{{ row.count }} 人</span></div>
        </template>
      </DataTable>
    </AppCard>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import AppCard from '../../components/AppCard.vue';
import DataTable from '../../components/DataTable.vue';
import { departments, deptTree, deptById, users } from '../../mock/sys.js';
import { farms } from '../../mock/farm.js';

const activeId = ref('D05');
const active = computed(() => deptById[activeId.value] || departments[0]);
const parentName = computed(() => (active.value.parent ? deptById[active.value.parent]?.name : '—'));
const children = computed(() => departments.filter((d) => d.parent === active.value.id));
const members = computed(() => users.filter((u) => u.deptId === active.value.id));

const totalPeople = departments.reduce((s, d) => s + d.count, 0);
const biggest = [...departments].sort((a, b) => b.count - a.count)[0];
const frontline = departments.filter((d) => /班组|运维站|检修中心/.test(d.name)).length;
const farmCount = farms.length;

const depthOf = (d) => (d.parent ? (depthOf(deptById[d.parent]) + 1) : 0);
const rows = computed(() => departments.map((d) => ({ ...d, depth: depthOf(d), parentName: d.parent ? deptById[d.parent]?.name : '—' })));

const columns = [
  { key: 'name', title: '部门名称', width: 300 },
  { key: 'id', title: '编号', width: 76, mono: true },
  { key: 'parent', title: '上级部门', width: 220 },
  { key: 'leader', title: '负责人', width: 100 },
  { key: 'phone', title: '联系电话', width: 150, mono: true },
  { key: 'count', title: '在编人数', width: 190 },
];
const memberColumns = [
  { key: 'account', title: '账号', width: 130, mono: true },
  { key: 'name', title: '姓名', width: 90 },
  { key: 'roleName', title: '角色', width: 130 },
  { key: 'phone', title: '手机号', width: 130, mono: true },
  { key: 'status', title: '状态', width: 88 },
  { key: 'lastLoginText', title: '最近登录', width: 150, mono: true },
];
</script>

<style scoped>
.stack { display: flex; flex-direction: column; gap: 14px; }
.tree { display: flex; flex-direction: column; gap: 4px; }
.tnode {
  display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; cursor: pointer;
  border: 1px solid transparent; background: #fff; border-radius: 6px; padding: 7px 10px;
  font-size: 12.5px; color: #45566b;
}
.tnode:hover { background: #f5f9fd; }
.tnode.on { background: #f2f7fe; border-color: #1668dc; color: #1668dc; font-weight: 600; }
.tnode--lv2 { margin-left: 16px; }
.tnode--lv3 { margin-left: 32px; }
.tnode--lv4 { margin-left: 48px; }
.tnode__name { flex: 1; }
.tnode__num { font-size: 11.5px; color: #98a6b7; font-variant-numeric: tabular-nums; }
.bar { position: relative; height: 16px; background: #f0f4f8; border-radius: 8px; overflow: hidden; }
.bar i { position: absolute; left: 0; top: 0; bottom: 0; background: linear-gradient(90deg, #1668dc, #35c6de); }
.bar span { position: absolute; left: 8px; top: 0; line-height: 16px; font-size: 11px; color: #1f2d3d; }
</style>
