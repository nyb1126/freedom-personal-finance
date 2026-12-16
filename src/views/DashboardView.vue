<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'
import { useAppStore } from '../stores/app'
import { summarizeAssets, categories } from '../domain/assets'
import { addMonths, monthIndex } from '../domain/calendar'
import { plans } from '../services/plans'
import { useReminders } from '../composables/reminders'
import { sumCents, Decimal } from '../domain/money'
import { summarizeCashflows } from '../domain/cashflow'
import { ledger } from '../services/ledger.service'
import StatCard from '../components/StatCard.vue'
import AppIcon from '../components/AppIcon.vue'
const Chart = defineAsyncComponent(() => import('../components/FinanceChart.vue'))
const app = useAppStore(),
  d = computed(() => app.data!)
const { list: reminders, dismiss } = useReminders()
const accounts = computed(() => d.value.accounts.filter((a) => a.active))
const totals = computed(() => summarizeAssets(accounts.value))
const month = ledger.today().slice(0, 7)
const confirmed = computed(() =>
  d.value.monthClosings.some((c) => c.month === month && c.status === 'CONFIRMED'),
)
const flows = computed(() => summarizeCashflows(d.value.cashflows.filter((f) => f.month === month)))
const snapshots = computed(() =>
  d.value.snapshotHeads
    .filter((h) => !h.deleted)
    .map((h) =>
      d.value.snapshots.find(
        (s) => s.headId === h.id && s.revision === h.activeRevision && s.state === 'FINAL',
      ),
    )
    .filter((s) => !!s)
    .sort((a, b) => a!.month.localeCompare(b!.month)),
)
import { ref, watch } from 'vue'
const history = ref<{ month: string; net: number; eligible: number }[]>([])
watch(
  snapshots,
  async (ss) => {
    const items = await ledger.snapshotItems()
    const groups = new Map<string, typeof items>()
    for (const item of items) {
      const group = groups.get(item.snapshotId) ?? []
      group.push(item)
      groups.set(item.snapshotId, group)
    }
    history.value = ss.map((s) => {
      const v = summarizeAssets(groups.get(s!.id) ?? [])
      return { month: s!.month, net: v.netWorthCents / 100, eligible: v.eligibleNetCents / 100 }
    })
  },
  { immediate: true },
)
const trend = computed(() => {
  const first = history.value[0]?.month,
    last = history.value.at(-1)?.month
  const count = first && last ? Math.min(1440, monthIndex(last) - monthIndex(first) + 1) : 0
  const months = Array.from({ length: count }, (_, i) => addMonths(first!, i))
  const values = new Map(history.value.map((h) => [h.month, h]))
  return {
    tooltip: { trigger: 'axis' },
    legend: { data: ['净资产', '可用净额'] },
    grid: { left: 55, right: 15, top: 45, bottom: 30 },
    xAxis: { type: 'category', data: months },
    yAxis: { type: 'value', name: '元' },
    series: [
      {
        name: '净资产',
        type: 'line',
        data: months.map((m) => values.get(m)?.net ?? null),
        itemStyle: { color: '#23775d' },
      },
      {
        name: '可用净额',
        type: 'line',
        data: months.map((m) => values.get(m)?.eligible ?? null),
        itemStyle: { color: '#56a6a3' },
      },
    ],
  }
})
const distribution = computed(() =>
  Object.entries(categories)
    .filter(([, c]) => c[1] === 'ASSET')
    .map(([k, c]) => ({
      name: c[0],
      value:
        sumCents(accounts.value.filter((a) => a.category === k).map((a) => a.balanceCents)) / 100,
    }))
    .filter((x) => x.value > 0),
)
const pie = computed(() => ({
  tooltip: { trigger: 'item' },
  legend: { bottom: 0 },
  series: [{ type: 'pie', radius: ['42%', '68%'], data: distribution.value }],
}))
const bar = computed(() => ({
  tooltip: { trigger: 'axis' },
  grid: { left: 55, right: 15, top: 20, bottom: 30 },
  xAxis: { type: 'category', data: ['收入', '消费'] },
  yAxis: { type: 'value', name: '元' },
  series: [
    {
      type: 'bar',
      data: [flows.value.incomeCents / 100, flows.value.expenseCents / 100],
      itemStyle: { color: '#23775d' },
    },
  ],
}))
const planSummary = ref<{ opening: number; shortfall: string | null } | null>(null)
const staticMonths = computed(() => {
  const id = d.value.settings.find((s) => s.key === 'defaultPlanId')?.value
  const expense = d.value.plans.find((p) => p.id === id)?.retirementExpenseCents
  return accounts.value.length && expense && expense > 0
    ? new Decimal(Math.max(0, totals.value.eligibleNetCents)).div(expense).toFixed(1)
    : null
})
watch(
  () => d.value.settings.find((s) => s.key === 'defaultPlanId')?.value,
  async (id) => {
    planSummary.value = null
    if (typeof id === 'string') {
      try {
        const p = await plans.run(id)
        planSummary.value = { opening: p.retirementOpeningCents, shortfall: p.firstShortfallMonth }
      } catch {
        planSummary.value = null
      }
    }
  },
  { immediate: true },
)
const yearChange = computed(() => {
  const first = history.value.find((h) => h.month === Number(month.slice(0, 4)) - 1 + '-12'),
    last = history.value.filter((h) => h.month.startsWith(month.slice(0, 4) + '-')).at(-1)
  return first && last ? Math.round((last.net - first.net) * 100) : null
})
const dates = computed(() => [...new Set(accounts.value.map((a) => a.balanceDate))])
const quick = [
  { to: '/assets/new', text: '添加账户', icon: 'plus' },
  { to: '/cashflow', text: '录入收支', icon: 'flow' },
  { to: '/snapshots/' + month, text: '月末结账', icon: 'calendar' },
  { to: '/planning', text: '退休规划', icon: 'plan' },
]
</script>
<template>
  <div class="page-head">
    <div>
      <div class="eyebrow">OVERVIEW</div>
      <h1>财务概览</h1>
      <div class="muted small">
        {{
          dates.length === 0
            ? '尚未添加账户'
            : dates.length === 1
              ? '余额日期：' + dates[0]
              : '账户余额来自不同日期，请核对'
        }}
        · 上次备份：{{ d.settings.find((s) => s.key === 'lastExportAt')?.value ?? '尚未备份' }}
      </div>
    </div>
    <RouterLink to="/assets/new" class="button primary"
      ><AppIcon name="plus" :size="18" />添加账户</RouterLink
    >
  </div>
  <div class="grid stats">
    <StatCard
      label="净资产"
      :value="accounts.length ? app.money(totals.netWorthCents) : '未设置'"
      hint="总资产减总负债"
      icon="wallet"
      accent
    />
    <StatCard
      label="财务自由可用净额"
      :value="accounts.length ? app.money(totals.eligibleNetCents) : '未设置'"
      hint="可用金融资产减全部负债"
      icon="layers"
    />
    <StatCard
      label="即时可用资金"
      :value="accounts.length ? app.money(totals.immediateCents) : '未设置'"
      hint="不扣除负债"
      icon="assets"
    />
    <StatCard
      label="总负债"
      :value="accounts.length ? app.money(totals.liabilitiesCents) : '未设置'"
      hint="未清偿余额"
      icon="flow"
    />
  </div>
  <section v-if="reminders.length" class="panel">
    <h2>待办提醒</h2>
    <div v-for="r in reminders" :key="r.key" class="row between" style="margin: 8px 0">
      <RouterLink :to="r.path">{{ r.title }} →</RouterLink
      ><button class="quiet" @click="dismiss(r.key)">消除</button>
    </div>
  </section>
  <div class="grid split">
    <section class="panel">
      <div class="row between">
        <h2>资产趋势</h2>
        <RouterLink to="/snapshots">查看快照 →</RouterLink>
      </div>
      <Chart v-if="history.length && !app.hidden" :option="trend" />
      <div v-else class="empty">
        <div class="empty-art"><AppIcon name="plan" :size="28" /></div>
        <strong>{{ app.hidden ? '金额已隐藏' : '等待月末快照' }}</strong
        ><span class="small">{{
          app.hidden ? '显示金额后查看趋势' : '保存正式快照后，这里会展示资产变化。'
        }}</span>
      </div>
    </section>
    <section class="panel">
      <h2>快捷操作</h2>
      <div class="quick">
        <RouterLink v-for="q in quick" :key="q.text" :to="q.to"
          ><AppIcon :name="q.icon" />{{ q.text }}</RouterLink
        >
      </div>
    </section>
  </div>
  <section class="panel">
    <div class="row between">
      <h2>本月收支</h2>
      <span class="tag">{{ confirmed ? '已确认' : '录入中' }}</span>
    </div>
    <div v-if="confirmed" class="grid stats" style="margin-bottom: 0">
      <StatCard label="收入" :value="app.money(flows.incomeCents)" /><StatCard
        label="消费支出"
        :value="app.money(flows.expenseCents)"
      /><StatCard label="净储蓄" :value="app.money(flows.savingCents)" /><StatCard
        label="现金结余"
        :value="app.money(flows.cashSurplusCents)"
      />
    </div>
    <p v-else class="muted">
      本月收支尚未确认完整。 <RouterLink to="/cashflow">前往录入 →</RouterLink>
    </p>
    <Chart v-if="confirmed && !app.hidden" :option="bar" />
  </section>
  <div class="grid split">
    <section v-if="distribution.length && !app.hidden" class="panel">
      <h2>资产分类分布</h2>
      <Chart :option="pie" />
    </section>
    <section class="panel">
      <h2>退休规划</h2>
      <template v-if="planSummary"
        ><p>退休月初资金：{{ app.money(planSummary.opening) }}</p>
        <p>首次不足：{{ planSummary.shortfall ?? '模拟期内未不足' }}</p></template
      >
      <p v-else class="muted">尚未设置默认方案。</p>
      <RouterLink to="/planning">查看方案 →</RouterLink>
    </section>
    <section class="panel">
      <h2>静态可生活月数</h2>
      <p>
        {{
          staticMonths === null
            ? '未设置生活费或资产'
            : app.hidden
              ? '••••••'
              : staticMonths + ' 个月'
        }}
      </p>
      <p class="muted small">使用默认方案生活费，不计收益和通胀。</p>
      <RouterLink to="/planning">设置规划 →</RouterLink>
    </section>
    <section class="panel">
      <h2>历史结账</h2>
      <p>
        {{
          history.length
            ? '最近净资产：' + app.money(Math.round(history[history.length - 1].net * 100))
            : '尚无正式快照'
        }}
      </p>
      <p v-if="yearChange !== null">本年截至最近结账变化：{{ app.money(yearChange) }}</p>
      <RouterLink to="/snapshots">查看历史 →</RouterLink>
    </section>
  </div>
</template>
