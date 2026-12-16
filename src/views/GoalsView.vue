<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import { useAppStore } from '../stores/app'
import { analysis } from '../services/analysis.service'
import { meta } from '../db/database'
import { type Row } from '../db/schema'
import { parseMoney, moneyInput, sumCents } from '../domain/money'
import MoneyInput from '../components/MoneyInput.vue'
import { useUnsaved } from '../composables/unsaved'
const app = useAppStore(),
  d = computed(() => app.data!),
  hid = d.value.household!.id
const original = ref<Row<'goals'> | undefined>(),
  show = ref(false),
  error = ref('')
const f = reactive({
  name: '',
  target: '',
  due: '',
  priority: 2,
  note: '',
  allocations: [] as { accountId: string; amount: string }[],
})
const { reset } = useUnsaved(() => (show.value ? f : null))
function edit(g?: Row<'goals'>) {
  original.value = g
  f.name = g?.name ?? ''
  f.target = g ? moneyInput(g.targetCents) : ''
  f.due = g?.dueMonth ?? ''
  f.priority = g?.priority ?? 2
  f.note = g?.note ?? ''
  f.allocations = g
    ? d.value.goalAllocations
        .filter((a) => a.goalId === g.id)
        .map((a) => ({ accountId: a.accountId ?? '', amount: moneyInput(a.amountCents) }))
    : []
  show.value = true
  reset()
}
function close() {
  if (window.confirm('放弃当前编辑？')) {
    show.value = false
    reset()
  }
}
async function save() {
  try {
    const g: Row<'goals'> = {
      ...(original.value ?? meta(hid)),
      name: f.name,
      targetCents: parseMoney(f.target),
      dueMonth: f.due || null,
      priority: Number(f.priority),
      note: f.note || null,
      active: true,
    }
    const allocations = f.allocations.map((a) => ({
      ...meta(hid),
      goalId: g.id,
      accountId: a.accountId || null,
      amountCents: parseMoney(a.amount),
    }))
    if (await app.run(() => analysis.saveGoal(g, allocations, original.value?.updatedAt))) {
      show.value = false
      reset()
      error.value = ''
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : '输入无效'
  }
}
async function remove(g: Row<'goals'>) {
  if (window.confirm('删除目标和虚拟分配？账户余额不变。'))
    await app.run(() => analysis.deleteGoal(g.id, g.updatedAt), '目标已删除')
}
function allocated(id: string) {
  return sumCents(d.value.goalAllocations.filter((a) => a.goalId === id).map((a) => a.amountCents))
}
const over = computed(() =>
  d.value.accounts.filter(
    (a) =>
      sumCents(
        d.value.goalAllocations.filter((x) => x.accountId === a.id).map((x) => x.amountCents),
      ) > a.balanceCents,
  ),
)
</script>
<template>
  <div class="page-head">
    <div>
      <div class="eyebrow">SAVINGS GOALS</div>
      <h1>储蓄目标</h1>
    </div>
    <button class="primary" @click="edit()">新增目标</button>
  </div>
  <p class="hint">
    分配仅作虚拟标记，不增加资产。<span v-if="over.length">
      账户余额变化造成超额分配，请重新调整：{{ over.map((a) => a.name).join('、') }}</span
    >
  </p>
  <form v-if="show" class="panel stack" @submit.prevent="save">
    <h2>{{ original ? '编辑目标' : '新增目标' }}</h2>
    <div class="form-grid">
      <label>名称<input v-model.trim="f.name" required maxlength="60" /></label
      ><label>目标金额<MoneyInput v-model="f.target" required /></label
      ><label>截止月份<input v-model="f.due" type="month" /></label
      ><label
        >优先级<select v-model="f.priority">
          <option :value="1">高</option>
          <option :value="2">中</option>
          <option :value="3">低</option>
        </select></label
      >
    </div>
    <div v-for="(a, i) in f.allocations" :key="i" class="form-grid">
      <label
        >来源<select v-model="a.accountId">
          <option value="">手工虚拟分配</option>
          <option
            v-for="acc in d.accounts.filter((x) => x.active && x.kind === 'ASSET')"
            :key="acc.id"
            :value="acc.id"
          >
            {{ acc.name }}
          </option>
        </select></label
      ><label>分配金额<MoneyInput v-model="a.amount" required /></label
      ><button type="button" @click="f.allocations.splice(i, 1)">移除</button>
    </div>
    <button type="button" @click="f.allocations.push({ accountId: '', amount: '' })">
      添加分配</button
    ><label>备注<textarea v-model="f.note" maxlength="500" /></label>
    <p v-if="error" class="error">{{ error }}</p>
    <div class="actions">
      <button class="primary">保存</button><button type="button" @click="close">取消</button>
    </div>
  </form>
  <section v-for="g in d.goals" :key="g.id" class="panel">
    <h2>{{ g.name }}</h2>
    <p>
      {{ app.money(allocated(g.id)) }} / {{ app.money(g.targetCents) }} ·
      {{ g.dueMonth ?? '未设期限' }}
    </p>
    <progress
      v-if="!app.hidden"
      :value="allocated(g.id)"
      :max="g.targetCents"
      style="width: 100%"
    />
    <div class="actions">
      <button @click="edit(g)">编辑</button><button class="danger" @click="remove(g)">删除</button>
    </div>
  </section>
  <div v-if="!d.goals.length && !show" class="panel empty">尚无储蓄目标</div>
</template>
