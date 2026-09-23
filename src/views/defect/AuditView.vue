<template>
  <div class="page">
    <FlowBar current="collect" />

    <!-- 指标 -->
    <AppCard flat>
      <div class="stat-grid stat-grid--5">
        <div class="stat-tile">
          <div class="stat-tile__label">待人工复核</div>
          <div class="stat-tile__value stat-tile__value--orange">{{ queue.length }}</div>
          <div class="stat-tile__sub">今日 AI 检出，等待定级确认</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">本次已复核</div>
          <div class="stat-tile__value">{{ done }}</div>
          <div class="stat-tile__sub">通过 {{ passed }} · 驳回 {{ rejected }}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">复核通过率</div>
          <div class="stat-tile__value">{{ done ? ((passed / done) * 100).toFixed(1) : '—' }}<em>%</em></div>
          <div class="stat-tile__sub">历史均值 85.1%</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">当前 AI 模型</div>
          <div class="stat-tile__value" style="font-size:15px">Blade-LEP v2.3</div>
          <div class="stat-tile__sub">叶片前缘腐蚀 mAP 0.91</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile__label">驳回主因</div>
          <div class="stat-tile__value" style="font-size:15px">误检（反光/阴影）</div>
          <div class="stat-tile__sub">占比约 42%</div>
        </div>
      </div>
    </AppCard>

    <div class="audit">
      <!-- 左：待审核队列 -->
      <AppCard class="audit__queue" title="待审核队列" :extra="`${queue.length} 条`" tight>
        <div class="qlist">
          <button
            v-for="im in queue" :key="im.id"
            class="qitem" :class="{ on: cur?.id === im.id }" @click="cur = im"
          >
            <div class="qitem__thumb">
              <DefectThumb :part="im.aiPart" :box="im.box" :level-of="im.level" :label="im.aiType" :dashed="true" />
            </div>
            <div class="qitem__meta">
              <b>{{ im.aiType }}</b>
              <span class="muted">{{ im.turbineCode }} · {{ im.farmName.replace('风电场', '') }}</span>
              <span class="muted mono">{{ fmt(im.at) }} · 置信度 {{ im.aiConf.toFixed(2) }}</span>
            </div>
          </button>
          <div v-if="!queue.length" class="empty-state">队列已清空，本批次影像全部复核完毕</div>
        </div>
      </AppCard>

      <!-- 右：审核区 -->
      <div class="audit__main">
        <AppCard v-if="cur" title="人工复核" :extra="`${cur.id} · ${cur.device}`">
          <div class="rev">
            <div class="rev__view">
              <DefectThumb
                :part="aiPart" :box="cur.box" :level-of="level" :label="`${type} ${cur.aiConf.toFixed(2)}`"
                :caption="`${fmt(cur.at)} · ${cur.turbineCode} · 高度 ${cur.alt}m · ${cur.routeName}`"
              />
              <div class="rev__exif">
                <span>影像编号 <b class="mono">{{ cur.id }}</b></span>
                <span>架次 <b class="mono">{{ cur.sortieId }}</b></span>
                <span>航线 <b>{{ cur.routeName }}</b></span>
                <span>设备 <b>{{ cur.device }}</b></span>
                <span>原始尺寸 <b class="mono">5472 × 3648</b></span>
                <span>拍摄高度 <b class="mono">{{ cur.alt }} m</b></span>
              </div>
            </div>

            <div class="rev__panel">
              <div class="sec-title">AI 识别结果</div>
              <dl class="kv">
                <div><dt>识别类型</dt><dd>{{ cur.aiType }}</dd></div>
                <div><dt>所属部件</dt><dd>{{ aiPart }}</dd></div>
                <div><dt>置信度</dt><dd class="mono">{{ cur.aiConf.toFixed(3) }}</dd></div>
                <div><dt>建议等级</dt><dd><LevelTag :level="cur.level" /></dd></div>
                <div><dt>识别模型</dt><dd>{{ cur.model }}</dd></div>
                <div><dt>复核状态</dt><dd class="muted">待人工确认</dd></div>
              </dl>
              <div class="rev__crit">
                <div class="sec-title">建议等级判定口径</div>
                <table class="lut">
                  <thead><tr><th>等级</th><th>判定口径</th><th>时限</th></tr></thead>
                  <tbody>
                    <tr v-for="l in levelOptions" :key="l.level" :class="{ on: l.level === cur.level }">
                      <td><LevelTag :level="l.level" /></td>
                      <td>{{ l.criterion }}</td>
                      <td class="mono">{{ l.deadline }} 天</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div class="sec-title" style="margin-top:16px">复核结论</div>
              <div class="rev__form">
                <label class="filters__item"><span>缺陷类型</span>
                  <select v-model="type">
                    <option v-for="t in partTypes" :key="t" :value="t">{{ t }}</option>
                  </select>
                </label>
                <label class="filters__item"><span>确认等级</span>
                  <select v-model="level">
                    <option v-for="l in levelOptions" :key="l.level" :value="l.level">{{ l.level }}</option>
                  </select>
                </label>
                <label class="filters__item"><span>驳回原因</span>
                  <select v-model="reason">
                    <option v-for="r in REJECT_REASON_OPTIONS" :key="r" :value="r">{{ r }}</option>
                  </select>
                </label>
                <label class="filters__item" style="flex:1">
                  <span>复核备注</span>
                  <input v-model.trim="note" placeholder="如：叶尖后缘可见 420mm 裂纹，建议停机制定修复方案" style="flex:1" />
                </label>
              </div>
              <div class="rev__ops">
                <button class="btn btn--primary" @click="confirm">确认并生成缺陷事件</button>
                <button class="btn btn--danger" @click="reject">驳回（误检）</button>
                <button class="btn" @click="next">跳过</button>
                <span class="filters__spacer"></span>
                <span class="muted">快捷键：Enter 确认 / Backspace 驳回</span>
              </div>
            </div>
          </div>
        </AppCard>
        <AppCard v-else title="人工复核">
          <div class="empty-state">没有待复核影像，队列已清空</div>
        </AppCard>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import AppCard from '../../components/AppCard.vue';
import FlowBar from '../../components/FlowBar.vue';
import DefectThumb from '../../components/DefectThumb.vue';
import LevelTag from '../../components/LevelTag.vue';
import { pendingAudit, confirmImage, rejectImage, REJECT_REASON_OPTIONS, ruleByType, typesByPart } from '../../mock/defect.js';

const queue = ref(pendingAudit());
const cur = ref(queue.value[0] || null);
const type = ref('');
const level = ref('');
const reason = ref(REJECT_REASON_OPTIONS[0]);
const note = ref('');
const done = ref(0);
const passed = ref(0);
const rejected = ref(0);

const aiPart = computed(() => cur.value?.aiPart || '叶片');
const partTypes = computed(() => typesByPart[aiPart.value] || []);
const levelOptions = computed(() => ruleByType[type.value]?.levels || []);

watch(cur, (c) => {
  if (!c) return;
  type.value = c.aiType;
  level.value = c.level || '一般';
  note.value = '';
});

function fmt(d) {
  const x = new Date(d);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(x.getMonth() + 1)}-${p(x.getDate())} ${p(x.getHours())}:${p(x.getMinutes())}`;
}

function next() {
  if (!cur.value) return;
  const i = queue.value.findIndex((x) => x.id === cur.value.id);
  cur.value = queue.value[i + 1] || queue.value[i - 1] || null;
}
function confirm() {
  if (!cur.value) return;
  confirmImage(cur.value, { type: type.value, level: level.value, operator: 'admin' });
  queue.value = queue.value.filter((x) => x.id !== cur.value.id);
  done.value++; passed.value++;
  next();
}
function reject() {
  if (!cur.value) return;
  rejectImage(cur.value, reason.value, 'admin');
  queue.value = queue.value.filter((x) => x.id !== cur.value.id);
  done.value++; rejected.value++;
  next();
}
function onKey(e) {
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  if (e.key === 'Enter') { e.preventDefault(); confirm(); }
  if (e.key === 'Backspace') { e.preventDefault(); reject(); }
}
onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
</script>

<style scoped>
.audit { display: flex; gap: 14px; align-items: flex-start; }
.audit__queue { width: 340px; flex: none; }
.audit__main { flex: 1; min-width: 0; }
.qlist { max-height: 74vh; overflow-y: auto; padding: 0 10px 10px; }
.qitem {
  display: flex; gap: 10px; width: 100%; text-align: left; cursor: pointer;
  border: 1px solid #eef2f5; border-radius: 8px; padding: 8px; margin-bottom: 8px; background: #fff;
}
.qitem:hover { border-color: #c4dcf8; }
.qitem.on { border-color: #1668dc; background: #f5f9ff; box-shadow: 0 0 0 2px rgba(22, 104, 220, 0.12); }
.qitem__thumb { width: 96px; flex: none; border-radius: 6px; overflow: hidden; }
.qitem__meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.qitem__meta b { font-size: 12.5px; color: #1f2d3d; }
.qitem__meta span { font-size: 11.5px; }

.rev { display: flex; gap: 16px; align-items: flex-start; }
.rev__view { flex: 1.25; min-width: 0; }
.rev__panel { flex: 1; min-width: 0; }
.rev :deep(.thumb) { border-radius: 8px; border: 1px solid #eef2f5; }
.rev__exif { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; margin-top: 10px; font-size: 12px; color: #6b7c93; }
.rev__exif b { color: #1f2d3d; }
.rev__crit { margin-top: 14px; }
.lut { width: 100%; border-collapse: collapse; font-size: 12px; }
.lut th { text-align: left; color: #98a6b7; font-weight: 400; padding: 6px 8px; background: #f7f9fb; }
.lut td { padding: 6px 8px; border-bottom: 1px solid #f2f5f8; color: #45566b; }
.lut tr.on td { background: #fdfaf2; color: #1f2d3d; }
.rev__form { display: flex; flex-direction: column; gap: 10px; }
.rev__form .filters__item { width: 100%; }
.rev__form .filters__item select, .rev__form .filters__item input { flex: 1; }
.rev__ops { display: flex; align-items: center; gap: 10px; margin-top: 14px; flex-wrap: wrap; }
</style>
