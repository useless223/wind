<template>
  <div class="page">
    <!-- 指标 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--6">
        <div class="stat-tile">
          <div class="stat-tile__label">用户总数</div>
          <div class="stat-tile__value">{{ users.length }}<em>人</em></div>
          <div class="stat-tile__sub">覆盖 {{ departments.length }} 个部门</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">启用账号</div>
          <div class="stat-tile__value stat-tile__value--green">{{ us.enabled }}</div>
          <div class="stat-tile__sub">当前在线 {{ us.online }} 人</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">停用账号</div>
          <div class="stat-tile__value stat-tile__value--orange">{{ us.disabled }}</div>
          <div class="stat-tile__sub">离职或调岗后停用</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">锁定账号</div>
          <div class="stat-tile__value">{{ us.locked }}</div>
          <div class="stat-tile__sub">连续密码错误触发锁定</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">角色数量</div>
          <div class="stat-tile__value">{{ roles.length }}<em>个</em></div>
          <div class="stat-tile__sub">权限项 {{ rs.perms }} 项</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">今日登录</div>
          <div class="stat-tile__value">{{ todayLogin }}<em>人</em></div>
          <div class="stat-tile__sub">最近一条 {{ loginLogs[0].atText }}</div>
        </div>
      </div>
    </AppCard>

    <!-- 用户表 -->
    <AppCard title="用户列表" :extra="`共 ${filtered.length} 人`">
      <template #actions>
        <button class="btn btn--primary btn--sm" @click="showForm = !showForm">{{ showForm ? '取消新增' : '＋ 新增用户' }}</button>
      </template>

      <!-- 新增表单（前端内存写入，演示用） -->
      <div v-if="showForm" class="form">
        <label class="filters__item"><span>账号</span><input v-model.trim="draft.account" placeholder="如 zhangwei" /></label>
        <label class="filters__item"><span>姓名</span><input v-model.trim="draft.name" placeholder="真实姓名" /></label>
        <label class="filters__item"><span>部门</span>
          <select v-model="draft.deptId">
            <option v-for="d in departments" :key="d.id" :value="d.id">{{ d.name }}</option>
          </select>
        </label>
        <label class="filters__item"><span>角色</span>
          <select v-model="draft.roleId">
            <option v-for="r in roles" :key="r.id" :value="r.id">{{ r.name }}</option>
          </select>
        </label>
        <label class="filters__item"><span>手机号</span><input v-model.trim="draft.phone" placeholder="11 位手机号" /></label>
        <button class="btn btn--primary btn--sm" @click="submit">保存</button>
        <span class="muted" style="font-size:11.5px">演示环境：新增用户仅写入前端内存，刷新后重置</span>
      </div>

      <div class="filters filters--inline">
        <label class="filters__item"><span>部门</span>
          <select v-model="f.dept">
            <option value="">全部</option>
            <option v-for="d in departments" :key="d.id" :value="d.id">{{ d.name }}</option>
          </select>
        </label>
        <label class="filters__item"><span>角色</span>
          <select v-model="f.role">
            <option value="">全部</option>
            <option v-for="r in roles" :key="r.id" :value="r.id">{{ r.name }}</option>
          </select>
        </label>
        <label class="filters__item"><span>状态</span>
          <select v-model="f.status">
            <option value="">全部</option>
            <option v-for="s in ['启用', '停用', '锁定']" :key="s" :value="s">{{ s }}</option>
          </select>
        </label>
        <label class="filters__item"><span>关键字</span>
          <input v-model.trim="f.kw" placeholder="账号 / 姓名 / 手机号" style="width:180px" />
        </label>
        <button class="btn btn--sm" @click="reset">重置</button>
        <span class="filters__spacer"></span>
        <span class="muted">已筛选 {{ filtered.length }} 人</span>
      </div>

      <DataTable :columns="columns" :rows="paged" :total="filtered.length" :page="page" :page-size="12" clickable @update:page="page = $event" @row-click="open">
        <template #cell-account="{ row }">
          <b class="mono">{{ row.account }}</b>
          <span v-if="row.account === 'admin'" class="tag" style="margin-left:6px;color:#1668dc;border-color:#1668dc55;background:#1668dc14">内置</span>
        </template>
        <template #cell-name="{ row }">{{ row.name }}</template>
        <template #cell-roleName="{ row }">
          <span class="tag" :style="{ color: '#1668dc', borderColor: '#1668dc55', background: '#1668dc14' }">{{ row.roleName }}</span>
        </template>
        <template #cell-status="{ row }">
          <span class="tag" :style="statusStyle(row.status)">{{ row.status }}</span>
        </template>
        <template #cell-ops="{ row }">
          <span class="link" @click.stop="open(row)">详情</span>
          <span
            class="link" :class="{ 'link--danger': row.status === '启用' }"
            style="margin-left:10px" @click.stop="toggle(row)"
          >{{ row.status === '启用' ? '停用' : '启用' }}</span>
        </template>
      </DataTable>
    </AppCard>

    <!-- 登录日志 -->
    <AppCard title="最近登录记录" extra="近 12 条 · 含失败记录">
      <DataTable :columns="logColumns" :rows="loginLogs" :total="loginLogs.length" :page="1" :page-size="12" :show-pager="false">
        <template #cell-result="{ row }">
          <span class="tag" :style="row.result === '成功'
            ? { color: '#16a34a', borderColor: '#16a34a55', background: '#16a34a14' }
            : { color: '#ff4d5e', borderColor: '#ff4d5e55', background: '#ff4d5e14' }">{{ row.result }}</span>
        </template>
      </DataTable>
    </AppCard>

    <!-- 用户详情 -->
    <AppDrawer v-model="drawer" :title="current ? `${current.name}（${current.account}）` : ''" :subtitle="current ? `${current.deptName} · ${current.roleName}` : ''" :width="760">
      <template v-if="current">
        <div class="sec-title">账号信息</div>
        <dl class="kv">
          <div><dt>用户编号</dt><dd class="mono">{{ current.id }}</dd></div>
          <div><dt>登录账号</dt><dd class="mono">{{ current.account }}</dd></div>
          <div><dt>姓名</dt><dd>{{ current.name }}</dd></div>
          <div><dt>所属部门</dt><dd>{{ current.deptName }}</dd></div>
          <div><dt>角色</dt><dd>{{ current.roleName }}</dd></div>
          <div><dt>数据范围</dt><dd>{{ current.farmScope }}</dd></div>
          <div><dt>手机号</dt><dd class="mono">{{ current.phone }}</dd></div>
          <div><dt>邮箱</dt><dd class="mono">{{ current.email }}</dd></div>
          <div><dt>账号状态</dt><dd><span class="tag" :style="statusStyle(current.status)">{{ current.status }}</span></dd></div>
          <div><dt>累计登录</dt><dd class="mono">{{ current.loginCount }} 次</dd></div>
          <div><dt>最近登录</dt><dd class="mono">{{ current.lastLoginText }}</dd></div>
          <div><dt>最近登录 IP</dt><dd class="mono">{{ current.lastIp }}</dd></div>
          <div><dt>创建时间</dt><dd class="mono">{{ current.createdAt }}</dd></div>
        </dl>

        <div class="sec-title" style="margin-top:16px">该角色可用菜单（{{ rolePerms.length }} 项）</div>
        <div class="perms">
          <span v-for="p in rolePerms" :key="p.code">{{ p.name }}</span>
        </div>
      </template>
      <template #footer>
        <button class="btn btn--sm">重置密码</button>
        <button class="btn btn--sm" @click="toggle(current)">启用 / 停用</button>
        <button class="btn btn--sm btn--danger">解除锁定</button>
        <span class="muted" style="margin-left:auto;font-size:11.5px">密码策略：8~20 位，含大小写字母、数字与符号，90 天到期</span>
      </template>
    </AppDrawer>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import AppCard from '../../components/AppCard.vue';
import AppDrawer from '../../components/AppDrawer.vue';
import DataTable from '../../components/DataTable.vue';
import { users, userSummary as us, roles, roleSummary as rs, departments, deptById, loginLogs, PERMISSIONS } from '../../mock/sys.js';

const todayLogin = 11;
const columns = [
  { key: 'account', title: '登录账号', width: 150 },
  { key: 'name', title: '姓名', width: 90 },
  { key: 'deptName', title: '所属部门', width: 180 },
  { key: 'roleName', title: '角色', width: 130 },
  { key: 'farmScope', title: '数据范围', width: 130 },
  { key: 'phone', title: '手机号', width: 120, mono: true },
  { key: 'status', title: '状态', width: 84 },
  { key: 'lastLoginText', title: '最近登录', width: 140, mono: true },
  { key: 'lastIp', title: '登录 IP', width: 118, mono: true },
  { key: 'loginCount', title: '登录次数', width: 96, mono: true, align: 'right' },
  { key: 'ops', title: '操作', width: 130 },
];
const logColumns = [
  { key: 'account', title: '账号', width: 130, mono: true },
  { key: 'name', title: '姓名', width: 90 },
  { key: 'ip', title: 'IP 地址', width: 130, mono: true },
  { key: 'device', title: '客户端', width: 200 },
  { key: 'result', title: '结果', width: 90 },
  { key: 'atText', title: '登录时间', width: 140, mono: true },
];

const f = ref({ dept: '', role: '', status: '', kw: '' });
const page = ref(1);
const showForm = ref(false);
const draft = ref({ account: '', name: '', deptId: departments[1].id, roleId: roles[3].id, phone: '' });

const filtered = computed(() => users.filter((u) => (!f.value.dept || u.deptId === f.value.dept)
  && (!f.value.role || u.roleId === f.value.role)
  && (!f.value.status || u.status === f.value.status)
  && (!f.value.kw || u.account.includes(f.value.kw) || u.name.includes(f.value.kw) || u.phone.includes(f.value.kw))));

watch(f, () => { page.value = 1; }, { deep: true });
const paged = computed(() => filtered.value.slice((page.value - 1) * 12, page.value * 12));

const drawer = ref(false);
const current = ref(null);
const rolePerms = computed(() => {
  const r = roles.find((x) => x.id === current.value?.roleId);
  if (!r) return [];
  return PERMISSIONS.filter((p) => r.perms.includes(p.code));
});

function open(row) { current.value = row; drawer.value = true; }
function toggle(row) {
  row.status = row.status === '启用' ? '停用' : '启用';
}
function submit() {
  const d = draft.value;
  if (!d.account || !d.name) return;
  const role = roles.find((r) => r.id === d.roleId);
  const dept = deptById[d.deptId];
  users.push({
    id: `U${String(users.length + 1).padStart(3, '0')}`,
    account: d.account,
    name: d.name,
    deptId: dept.id,
    deptName: dept.name,
    roleId: role.id,
    roleName: role.name,
    farmScope: role.dataScope === 'all' ? '全部风场' : role.dataScope === 'company' ? '全部风场' : '待分配',
    phone: d.phone || '—',
    email: `${d.account}@wind-om.cn`,
    status: '启用',
    lastLogin: new Date(),
    lastLoginText: '—',
    lastIp: '—',
    createdAt: '2026-09-20',
    loginCount: 0,
  });
  showForm.value = false;
  draft.value = { account: '', name: '', deptId: departments[1].id, roleId: roles[3].id, phone: '' };
}
function reset() { f.value = { dept: '', role: '', status: '', kw: '' }; }
function statusStyle(s) {
  const c = { 启用: '#16a34a', 停用: '#98a6b7', 锁定: '#ff4d5e' }[s] || '#98a6b7';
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
.perms { display: flex; flex-wrap: wrap; gap: 8px; }
.perms span {
  font-size: 11.5px; color: #45566b; background: #f5f8fb;
  border: 1px solid #e8eef4; border-radius: 6px; padding: 3px 10px;
}
</style>
