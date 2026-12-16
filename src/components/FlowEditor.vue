<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useAppStore } from '../stores/app'
import { ledger } from '../services/ledger.service'
import { meta } from '../db/database'
import { type Cashflow } from '../db/schema'
import { flowCategories, type FlowKind } from '../domain/cashflow'
import { parseMoney, moneyInput } from '../domain/money'
import { monthEnd } from '../domain/calendar'
import { useUnsaved } from '../composables/unsaved'
import MoneyInput from './MoneyInput.vue'
const props = defineProps<{
  month: string
  entry?: Cashflow
  salary?: boolean
  memberId?: string
}>()
const emit = defineEmits<{ done: []; cancel: [] }>()
const app = useAppStore(),
  d = app.data!,
  today = ledger.today(),
  error = ref('')
const f = reactive({
  date: props.entry?.date ?? (props.month === today.slice(0, 7) ? today : monthEnd(props.month)),
  kind: (props.entry?.kind ?? 'INCOME') as FlowKind,
  category: props.entry?.categoryCode ?? 'SALARY',
  ownerType: (props.entry?.ownerType ?? 'MEMBER') as 'MEMBER' | 'HOUSEHOLD',
  ownerMemberId:
    props.entry?.ownerMemberId ??
    props.memberId ??
    (d.household!.referenceMemberId as string | null),
  amount: props.entry ? moneyInput(props.entry.amountCents) : '',
  note: props.entry?.note ?? '',
  summary: props.entry?.summary ?? true,
  from: props.entry?.fromAccountId ?? '',
  to: props.entry?.toAccountId ?? '',
})
const { reset, dirty } = useUnsaved(() => f)
function changeKind() {
  f.category = Object.keys(flowCategories[f.kind])[0] ?? ''
}
function cancel() {
  if (!dirty() || window.confirm('放弃未保存的修改？')) {
    reset()
    emit('cancel')
  }
}
async function save() {
  error.value = ''
  try {
    if (
      f.summary &&
      !props.entry &&
      d.cashflows.some(
        (x) =>
          x.month === f.date.slice(0, 7) &&
          x.kind === f.kind &&
          x.categoryCode === f.category &&
          x.ownerType === f.ownerType &&
          x.ownerMemberId === (f.ownerType === 'MEMBER' ? f.ownerMemberId : null),
      ) &&
      !window.confirm('本月已有相同分类记录，请核对是否重复。继续保存？')
    )
      return
    const row: Cashflow = {
      ...(props.entry ?? meta(d.household!.id)),
      date: f.date,
      month: f.date.slice(0, 7),
      kind: f.kind,
      categoryCode: f.category,
      ownerType: f.ownerType,
      ownerMemberId: f.ownerType === 'MEMBER' ? f.ownerMemberId : null,
      amountCents: parseMoney(f.amount),
      note: f.note || null,
      source: props.entry?.source ?? 'MANUAL',
      fromAccountId: f.kind === 'TRANSFER' && f.from ? f.from : null,
      toAccountId: f.kind === 'TRANSFER' && f.to ? f.to : null,
      summary: f.summary,
    }
    if (await app.run(() => ledger.saveFlow(row, props.entry?.updatedAt))) {
      reset()
      emit('done')
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : '输入无效'
  }
}
</script>
<template>
  <form class="panel stack" @submit.prevent="save">
    <h2>{{ entry ? '编辑收支' : '记录收支' }}</h2>
    <div class="form-grid">
      <label>日期<input v-model="f.date" type="date" :max="today" required /></label>
      <label
        >类型<select v-model="f.kind" @change="changeKind">
          <option value="INCOME">收入</option>
          <option value="EXPENSE">消费支出</option>
          <option value="CAPITAL_IN">非消费流入</option>
          <option value="CAPITAL_OUT">非消费流出</option>
          <option value="TRANSFER">内部划转</option>
        </select></label
      >
      <label
        >分类<select v-model="f.category">
          <option v-for="(label, code) in flowCategories[f.kind]" :key="code" :value="code">
            {{ label }}
          </option>
        </select></label
      >
      <label>金额<MoneyInput v-model="f.amount" required /></label>
      <label
        >归属<select v-model="f.ownerType">
          <option value="MEMBER">成员</option>
          <option value="HOUSEHOLD">家庭共有</option>
        </select></label
      >
      <label v-if="f.ownerType === 'MEMBER'"
        >成员<select v-model="f.ownerMemberId">
          <option
            v-for="m in d.members.filter((m) => m.active || m.id === f.ownerMemberId)"
            :key="m.id"
            :value="m.id"
          >
            {{ m.name }}
          </option>
        </select></label
      >
      <template v-if="f.kind === 'TRANSFER'"
        ><label
          >来源账户<select v-model="f.from">
            <option value="">未指定</option>
            <option v-for="a in d.accounts" :key="a.id" :value="a.id">{{ a.name }}</option>
          </select></label
        ><label
          >去向账户<select v-model="f.to">
            <option value="">未指定</option>
            <option v-for="a in d.accounts" :key="a.id" :value="a.id">{{ a.name }}</option>
          </select></label
        ></template
      >
    </div>
    <label class="check"><input v-model="f.summary" type="checkbox" /> 月度汇总记录</label>
    <label>备注<textarea v-model="f.note" maxlength="500" /></label>
    <p v-if="error" class="error">{{ error }}</p>
    <div class="actions">
      <button class="primary" :disabled="app.busy">保存记录</button
      ><button type="button" @click="cancel">取消</button>
    </div>
  </form>
</template>
