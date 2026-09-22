<template>
  <div class="page">
    <div class="filters">
      <label class="filters__item"><span>部件</span>
        <select v-model="part">
          <option value="">全部</option>
          <option v-for="p in PARTS" :key="p" :value="p">{{ p }}</option>
        </select>
      </label>
      <label class="filters__item"><span>关键词</span>
        <input v-model.trim="kw" placeholder="类型 / 模型名 / 规则编号" style="width:220px" />
      </label>
      <span class="filters__spacer"></span>
      <span class="muted">共 {{ list.length }} 条规则 · AI 模型 mAP 均值 {{ avgMap }}</span>
      <button class="btn">＋ 新增规则</button>
    </div>

    <AppCard title="缺陷规则字典" extra="部件 × 类型 × 分级阈值 × AI 模型">
      <table class="rule">
        <thead>
          <tr>
            <th style="width:120px">规则编号</th>
            <th style="width:70px">部件</th>
            <th style="width:130px">缺陷类型</th>
            <th style="width:56px">编码</th>
            <th style="width:150px">识别模型</th>
            <th style="width:64px">mAP</th>
            <th>建议处理措施</th>
            <th style="width:96px">最高时限</th>
            <th style="width:70px">操作</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="r in list" :key="r.id">
            <tr class="rule__row" @click="toggle(r.id)">
              <td class="mono">{{ r.id }}</td>
              <td>{{ r.part }}</td>
              <td><b>{{ r.type }}</b></td>
              <td class="mono">{{ r.code }}</td>
              <td>{{ r.model }}</td>
              <td class="mono">{{ r.mAP.toFixed(2) }}</td>
              <td class="muted">{{ r.action }}</td>
              <td class="mono">{{ r.levels[r.levels.length - 1].deadline }} 天</td>
              <td><span class="link">{{ open === r.id ? '收起' : '分级阈值' }}</span></td>
            </tr>
            <tr v-if="open === r.id" class="rule__detail">
              <td colspan="9">
                <div class="rule__box">
                  <div class="rule__box-head">
                    <span class="sec-title" style="margin:0">{{ r.type }} · 分级判定阈值</span>
                    <span class="muted">数据来源：{{ r.source }}</span>
                  </div>
                  <table class="lvtable">
                    <thead><tr><th style="width:80px">等级</th><th>判定口径</th><th style="width:100px">处理时限</th><th style="width:110px">样本占比</th></tr></thead>
                    <tbody>
                      <tr v-for="(l, i) in r.levels" :key="l.level">
                        <td><LevelTag :level="l.level" /></td>
                        <td>{{ l.criterion }}</td>
                        <td class="mono">{{ l.deadline }} 天</td>
                        <td class="mono">{{ r.levelWeights[i] }}%</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </td>
            </tr>
          </template>
          <tr v-if="!list.length"><td colspan="9" class="empty-state">无匹配规则</td></tr>
        </tbody>
      </table>
    </AppCard>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import AppCard from '../../components/AppCard.vue';
import LevelTag from '../../components/LevelTag.vue';
import { DEFECT_RULES, PARTS } from '../../mock/defect.js';

const part = ref('');
const kw = ref('');
const open = ref('RULE-BL-01');

const list = computed(() => DEFECT_RULES.filter((r) =>
  (!part.value || r.part === part.value)
  && (!kw.value || [r.type, r.model, r.id, r.code].some((x) => x.toLowerCase().includes(kw.value.toLowerCase()))),
));
const avgMap = computed(() => (DEFECT_RULES.reduce((s, r) => s + r.mAP, 0) / DEFECT_RULES.length).toFixed(3));
function toggle(id) { open.value = open.value === id ? '' : id; }
</script>

<style scoped>
.rule { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.rule th { text-align: left; padding: 9px 10px; background: #f7f9fb; color: #6b7c93; font-weight: 500; border-bottom: 1px solid #eef2f5; }
.rule td { padding: 9px 10px; border-bottom: 1px solid #f2f5f8; color: #45566b; vertical-align: top; }
.rule__row { cursor: pointer; }
.rule__row:hover { background: #f7fafd; }
.rule__detail td { background: #f9fbfd; padding: 0 10px 12px; }
.rule__box { border: 1px solid #e6ecf2; border-radius: 8px; background: #fff; padding: 12px; }
.rule__box-head { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
.rule__box-head > .muted { margin-left: auto; font-size: 12px; }
.lvtable { width: 100%; border-collapse: collapse; font-size: 12px; }
.lvtable th { text-align: left; color: #98a6b7; font-weight: 400; padding: 6px 8px; background: #f7f9fb; }
.lvtable td { padding: 7px 8px; border-bottom: 1px solid #f2f5f8; }
.mono { font-variant-numeric: tabular-nums; }
</style>
