<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { useAppStore } from '../stores/app'
import { analysis } from '../services/analysis.service'
import { ledger } from '../services/ledger.service'
import { summarizeCashflows } from '../domain/cashflow'
import { parseMoney, moneyInput, sumCents } from '../domain/money'
import MoneyInput from '../components/MoneyInput.vue'
import StatCard from '../components/StatCard.vue'
import { useUnsaved } from '../composables/unsaved'
const app = useAppStore(),
  year = ref(ledger.today().slice(0, 4))
const report = ref<Awaited<ReturnType<typeof analysis.report>> | null>(null),
  month = ref(ledger.today().slice(0, 7))
const invest = ref('0'),
  revalue = ref('0'),
  other = ref('0'),
  confirmed = ref(false),
  error = ref('')
const { reset, dirty } = useUnsaved(() => ({
  month: month.value,
  invest: invest.value,
  revalue: revalue.value,
  other: other.value,
  confirmed: confirmed.value,
}))
function printReport() {
  window.print()
}
watch(
  year,
  async (y) => {
    if (/^\d{4}$/.test(y)) report.value = await analysis.report(y)
  },
  { immediate: true },
)
const totals = computed(() => summarizeCashflows(report.value?.flows ?? []))
const complete = computed(() => report.value?.confirmed.length === 12)
const attribution = computed(() => {
  const r = report.value
  if (!r?.start || !r.end || !complete.value || r.attribution.length !== 12) return null
  return (
    r.end.netWorthCents -
    r.start.netWorthCents -
    totals.value.savingCents -
    r.sum('investmentNetCents') -
    r.sum('nonFinancialRevalueCents') -
    r.sum('otherAdjustCents')
  )
})
function load() {
  const a = app.data!.attributions.find((x) => x.month === month.value)
  invest.value = moneyInput(a?.investmentNetCents ?? 0)
  revalue.value = moneyInput(a?.nonFinancialRevalueCents ?? 0)
  other.value = moneyInput(a?.otherAdjustCents ?? 0)
  confirmed.value = a?.confirmed ?? false
  reset()
}
watch(month, load, { immediate: true })
function changeMonth(e: Event) {
  const el = e.target as HTMLInputElement
  if (dirty() && !window.confirm('放弃未保存的归因修改？')) {
    el.value = month.value
    return
  }
  month.value = el.value
}
async function save() {
  try {
    const values = {
      investmentNetCents: parseMoney(invest.value, true),
      nonFinancialRevalueCents: parseMoney(revalue.value, true),
      otherAdjustCents: parseMoney(other.value, true),
      confirmed: confirmed.value,
      note: null,
    }
    if (
      await app.run(() => analysis.saveAttribution(app.data!.household!.id, month.value, values))
    ) {
      reset()
      report.value = await analysis.report(year.value)
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : '输入无效'
  }
}
</script>
<template>
  <div class="page-head">
    <div>
      <div class="eyebrow">ANNUAL REPORT</div>
      <h1>年度报告</h1>
    </div>
    <button @click="printReport">打印报告</button>
  </div>
  <section class="panel">
    <label>年份<input v-model="year" type="text" maxlength="4" pattern="[0-9]{4}" /></label>
    <p class="hint">
      {{
        complete
          ? '全年已确认'
          : '已记录合计；未确认月份：' +
            Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
              .filter((m) => !report?.confirmed.includes(year + '-' + m))
              .join('、')
      }}
    </p>
    <div class="grid stats">
      <StatCard label="年度收入" :value="app.money(totals.incomeCents)" /><StatCard
        label="消费支出"
        :value="app.money(totals.expenseCents)"
      /><StatCard label="净储蓄" :value="app.money(totals.savingCents)" /><StatCard
        label="储蓄率"
        :value="
          app.hidden
            ? '•••'
            : totals.savingRate === null
              ? '不适用'
              : (totals.savingRate * 100).toFixed(2) + '%'
        "
      />
    </div>
    <p>
      年初净资产：{{ report?.start ? app.money(report.start.netWorthCents) : '缺少上年末快照' }} ·
      年末净资产：{{ report?.end ? app.money(report.end.netWorthCents) : '缺少年末快照' }}
    </p>
    <p v-if="report?.start && report.end">
      净资产变化：{{ app.money(report.end.netWorthCents - report.start.netWorthCents) }} ·
      增长率：{{
        report.start.netWorthCents > 0 && !app.hidden
          ? (
              ((report.end.netWorthCents - report.start.netWorthCents) /
                report.start.netWorthCents) *
              100
            ).toFixed(2) + '%'
          : '不适用或已隐藏'
      }}
    </p>
    <p>未解释差额：{{ attribution === null ? '资料未完整确认' : app.money(attribution) }}</p>
    <p v-if="report?.start && report.end">
      可用净额变化：{{ app.money(report.end.eligibleNetCents - report.start.eligibleNetCents) }}
    </p>
  </section>
  <section class="panel">
    <h2>成员收入</h2>
    <p v-for="m in [...app.data!.members, { id: null, name: '家庭共有' }]" :key="m.id ?? 'house'">
      {{ m.name }}：{{
        app.money(
          sumCents(
            (report?.flows ?? [])
              .filter((f) => f.kind === 'INCOME' && f.ownerMemberId === m.id)
              .map((f) => f.amountCents),
          ),
        )
      }}
    </p>
  </section>
  <form class="panel stack" @submit.prevent="save">
    <h2>手工资产变化归因</h2>
    <label
      >月份<input
        :value="month"
        type="month"
        :max="ledger.today().slice(0, 7)"
        required
        @change="changeMonth"
    /></label>
    <label>未计入收入的投资净收益<MoneyInput v-model="invest" required /></label
    ><label>非金融资产估值变动<MoneyInput v-model="revalue" required /></label
    ><label>其他调整<MoneyInput v-model="other" required /></label>
    <label class="check"
      ><input v-model="confirmed" type="checkbox" /> 已核对归因，避免重复计算</label
    >
    <p v-if="error" class="error">{{ error }}</p>
    <button class="primary">保存归因</button>
  </form>
</template>
