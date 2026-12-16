<script setup lang="ts">
import { computed, ref } from 'vue'
import { useAppStore } from '../stores/app'
import { ledger } from '../services/ledger.service'
import { plans } from '../services/plans'
import { type Plan } from '../db/schema'
const app = useAppStore(),
  d = computed(() => app.data!)
const defaultId = computed(() => d.value.settings.find((s) => s.key === 'defaultPlanId')?.value)
const stressPlan = ref<Plan | null>(null),
  loss = ref(1000),
  shockMonth = ref('')
function stress(p: Plan) {
  stressPlan.value = p
  shockMonth.value = p.baselineMonth
  loss.value = 1000
}
async function derive() {
  const p = stressPlan.value
  if (
    p &&
    (await app.run(
      () => plans.copy(p.id, { lossBps: loss.value, month: shockMonth.value }),
      '压力方案已创建',
    ))
  )
    stressPlan.value = null
}
async function setDefault(p: Plan) {
  await app.run(
    () => ledger.setting('defaultPlanId', defaultId.value === p.id ? null : p.id),
    '默认方案已更新',
  )
}
async function copy(p: Plan) {
  await app.run(() => plans.copy(p.id), '方案已复制')
}
async function remove(p: Plan) {
  if (window.confirm('永久删除此方案及其事件？'))
    await app.run(() => plans.remove(p.id, p.updatedAt), '方案已删除')
}
</script>
<template>
  <div class="page-head">
    <div>
      <div class="eyebrow">RETIREMENT PLANNING</div>
      <h1>退休规划</h1>
      <div class="muted small">基于你的假设进行逐月现金流模拟</div>
    </div>
    <RouterLink to="/planning/new" class="button primary">新建方案</RouterLink>
  </div>
  <div v-if="d.plans.length > 1" class="actions" style="margin-bottom: 16px">
    <RouterLink to="/planning/compare" class="button">对比方案</RouterLink>
  </div>
  <section v-for="p in d.plans" :key="p.id" class="panel">
    <div class="row between">
      <div>
        <h2>{{ p.name }} <span v-if="defaultId === p.id" class="tag">默认</span></h2>
        <div class="muted small">
          {{ p.baselineMonth }} 起 · {{ p.retirementMonth }} 退休 ·
          {{ p.mode === 'SIMPLE' ? '基础' : '详细' }}模式
        </div>
      </div>
      <RouterLink :to="'/planning/' + p.id" class="button primary">编辑与查看</RouterLink>
    </div>
    <div class="actions" style="margin-top: 15px">
      <button @click="setDefault(p)">{{ defaultId === p.id ? '取消默认' : '设为默认' }}</button
      ><button @click="copy(p)">复制</button><button @click="stress(p)">压力测试</button
      ><button class="danger" :disabled="defaultId === p.id" @click="remove(p)">删除</button>
    </div>
  </section>
  <form v-if="stressPlan" class="panel stack" @submit.prevent="derive">
    <h2>从 {{ stressPlan.name }} 创建压力方案</h2>
    <label
      >资产损失比例<select v-model.number="loss">
        <option :value="500">5%</option>
        <option :value="1000">10%</option>
        <option :value="2000">20%</option>
      </select></label
    >
    <label
      >自定义损失 %<input
        :value="loss / 100"
        type="number"
        min="0"
        max="100"
        step=".01"
        @change="loss = Math.round(Number(($event.target as HTMLInputElement).value) * 100)"
    /></label>
    <label
      >冲击月份<input
        v-model="shockMonth"
        type="month"
        :min="stressPlan.baselineMonth"
        :max="stressPlan.endMonth"
        required
    /></label>
    <div class="actions">
      <button class="primary" :disabled="app.busy">创建独立方案</button
      ><button type="button" @click="stressPlan = null">取消</button>
    </div>
  </form>
  <div v-if="!d.plans.length" class="panel empty">
    <strong>尚无退休方案</strong>创建方案并输入你的资金和生活预算。
  </div>
</template>
