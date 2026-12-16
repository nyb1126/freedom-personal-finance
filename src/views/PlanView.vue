<script setup lang="ts">
import { reactive, ref, computed, defineAsyncComponent, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAppStore } from '../stores/app'
import { ledger } from '../services/ledger.service'
import { plans } from '../services/plans'
import { newPlan } from '../services/plan.service'
import { meta } from '../db/database'
import { type Plan, type Row } from '../db/schema'
import { summarizeAssets } from '../domain/assets'
import { addMonths } from '../domain/calendar'
import { parseMoney, moneyInput } from '../domain/money'
import { project, annualRows, type ProjectionResult } from '../domain/projection'
import MoneyInput from '../components/MoneyInput.vue'
import StatCard from '../components/StatCard.vue'
import { useUnsaved } from '../composables/unsaved'
const Chart = defineAsyncComponent(() => import('../components/FinanceChart.vue'))
const app = useAppStore(),
  route = useRoute(),
  router = useRouter(),
  d = app.data!,
  id = String(route.params.id)
const original = d.plans.find((p) => p.id === id),
  isNew = id === 'new',
  today = ledger.today()
const totals = summarizeAssets(d.accounts.filter((a) => a.active)),
  self = d.members.find((m) => m.id === d.household!.referenceMemberId)!
const month = today.slice(0, 7),
  retire = addMonths(self.birthMonth, 65 * 12),
  end = addMonths(self.birthMonth, 100 * 12)
const base =
  original ??
  newPlan(
    d.household!.id,
    self.id,
    month,
    end > month ? end : addMonths(month, 120),
    totals.eligibleNetCents,
  )
const f = reactive({
  name: base.name,
  referenceMemberId: base.referenceMemberId,
  baselineMonth: base.baselineMonth,
  retirementMonth: original ? base.retirementMonth : retire > month ? retire : month,
  endMonth: base.endMonth,
  mode: base.mode,
  initialMode: base.initialMode,
  initial: original
    ? moneyInput(base.initialAssetCents)
    : d.accounts.some((a) => a.active)
      ? moneyInput(base.initialAssetCents)
      : '',
  sourceDate: base.initialSourceDate ?? today,
  saving: original ? moneyInput(base.workSavingCents) : '',
  expense: original ? moneyInput(base.retirementExpenseCents) : '',
  workExpense: original ? moneyInput(base.workExpenseCents) : '',
  workRate: String(base.workReturnBps / 100),
  retiredRate: String(base.retiredReturnBps / 100),
  inflation: String(base.inflationBps / 100),
  savingGrowth: String(base.savingGrowthBps / 100),
  workGrowth: String(base.workExpenseGrowthBps / 100),
  reserve: moneyInput(base.reserveCents),
  notes: base.notes ?? '',
})
type Child<T> = T & { amount: string }
const streams = reactive<Child<Row<'planIncomeStreams'>>[]>(
  d.planIncomeStreams
    .filter((x) => x.planId === base.id)
    .map((x) => ({ ...x, amount: moneyInput(x.amountCents) })),
)
const events = reactive<Child<Row<'planEvents'>>[]>(
  d.planEvents
    .filter((x) => x.planId === base.id)
    .map((x) => ({ ...x, amount: moneyInput(x.amountCents) })),
)
const shocks = reactive<Row<'planShocks'>[]>(
  d.planShocks.filter((x) => x.planId === base.id).map((x) => ({ ...x })),
)
const result = ref<ProjectionResult | null>(null),
  error = ref(''),
  real = ref(false),
  detail = ref(false),
  monthly = ref(false)
const { reset } = useUnsaved(() => ({ f, streams, events, shocks }))
watch(
  () => JSON.stringify({ f, streams, events, shocks }),
  () => {
    result.value = null
  },
)
if (!original && !d.accounts.some((a) => a.active)) f.initialMode = 'CUSTOM'
function bps(s: string) {
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) throw new Error('百分比格式无效')
  return Math.round(Number(s) * 100)
}
function build() {
  const p: Plan = {
    ...base,
    name: f.name,
    referenceMemberId: f.referenceMemberId,
    baselineMonth: f.baselineMonth,
    retirementMonth: f.retirementMonth,
    endMonth: f.endMonth,
    mode: f.mode,
    initialMode: f.initialMode,
    initialAssetCents: parseMoney(f.initial),
    initialSourceDate: f.sourceDate || null,
    workSavingCents: f.mode === 'SIMPLE' ? parseMoney(f.saving, true) : 0,
    retirementExpenseCents: parseMoney(f.expense),
    workExpenseCents: f.mode === 'DETAILED' ? parseMoney(f.workExpense) : 0,
    workReturnBps: bps(f.workRate),
    retiredReturnBps: bps(f.retiredRate),
    inflationBps: bps(f.inflation),
    savingGrowthBps: bps(f.savingGrowth),
    workExpenseGrowthBps: bps(f.workGrowth),
    reserveCents: parseMoney(f.reserve),
    notes: f.notes || null,
  }
  const children = {
    streams: streams.map(({ amount, ...x }) => ({ ...x, amountCents: parseMoney(amount) })),
    events: events.map(({ amount, ...x }) => ({ ...x, amountCents: parseMoney(amount) })),
    shocks: [...shocks],
  }
  return { p, children }
}
function run() {
  error.value = ''
  try {
    const { p, children } = build(),
      member = d.members.find((m) => m.id === p.referenceMemberId)
    if (!member) throw new Error('参考成员不存在')
    if (p.retirementExpenseCents === 0 && !window.confirm('退休生活费为零，确认这是你的假设？'))
      return false
    result.value = project({
      ...p,
      referenceBirthMonth: member.birthMonth,
      incomeStreams: children.streams,
      events: children.events,
      shocks: children.shocks,
    })
    return true
  } catch (e) {
    error.value = e instanceof Error ? e.message : '参数无效'
    return false
  }
}
async function save() {
  if (!run()) return
  try {
    const { p, children } = build()
    if (await app.run(() => plans.save(p, original?.updatedAt, children))) {
      reset()
      await router.push('/planning')
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存失败'
  }
}
function rebase() {
  if (window.confirm('使用当前资产重新设置基准月和资金？事件月份需重新核对。')) {
    if (f.initialMode === 'CUSTOM') f.initialMode = 'NET_AVAILABLE'
    f.baselineMonth = month
    f.initial =
      f.initialMode === 'IMMEDIATE_NET'
        ? moneyInput(Math.max(0, totals.immediateCents - totals.liabilitiesCents))
        : moneyInput(Math.max(0, totals.eligibleNetCents))
    f.sourceDate = today
    result.value = null
  }
}
function changeMode() {
  if (f.initialMode === 'CUSTOM') return
  f.initial =
    f.initialMode === 'IMMEDIATE_NET'
      ? moneyInput(Math.max(0, totals.immediateCents - totals.liabilitiesCents))
      : moneyInput(Math.max(0, totals.eligibleNetCents))
  f.sourceDate = today
}
function addStream() {
  streams.push({
    ...meta(d.household!.id),
    planId: base.id,
    memberId: self.id,
    name: '',
    type: 'SALARY',
    amountCents: 0,
    amount: '',
    startMonth: f.baselineMonth,
    endMonth: null,
    growthBps: 0,
    priceBasis: 'AT_START',
  })
}
function addEvent() {
  events.push({
    ...meta(d.household!.id),
    planId: base.id,
    name: '',
    type: 'OUTFLOW',
    startMonth: f.baselineMonth,
    endMonth: f.baselineMonth,
    frequency: 'ONCE',
    amountCents: 0,
    amount: '',
    growthBps: 0,
    priceBasis: 'AT_START',
    enabled: true,
    note: null,
  })
}
function addShock() {
  shocks.push({
    ...meta(d.household!.id),
    planId: base.id,
    name: '资产损失',
    month: f.baselineMonth,
    lossBps: 1000,
    enabled: true,
  })
}
const option = computed(() => ({
  tooltip: { trigger: 'axis' },
  legend: { data: ['资金余额'] },
  grid: { left: 60, right: 15, top: 40, bottom: 28 },
  xAxis: { type: 'category', data: result.value?.rows.map((r) => r.month) },
  yAxis: { type: 'value', name: '元' },
  series: [
    {
      name: '资金余额',
      type: 'line',
      showSymbol: false,
      data: result.value?.rows.map((r) => (real.value ? r.realClosingCents : r.closingCents) / 100),
      itemStyle: { color: '#23775d' },
    },
  ],
}))
const annual = computed(() => annualRows(result.value?.rows ?? []))
</script>
<template>
  <div class="page-head">
    <div>
      <div class="eyebrow">SCENARIO</div>
      <h1>{{ isNew ? '新建退休方案' : '方案与模拟' }}</h1>
    </div>
    <RouterLink to="/planning" class="button">返回方案</RouterLink>
  </div>
  <div v-if="!isNew && !original" class="empty">记录不存在</div>
  <form v-else class="stack" @submit.prevent="save">
    <section class="panel stack">
      <h2>基础假设</h2>
      <div class="form-grid">
        <label>方案名称<input v-model.trim="f.name" required maxlength="60" /></label>
        <label
          >参考成员<select v-model="f.referenceMemberId">
            <option v-for="m in d.members" :key="m.id" :value="m.id">{{ m.name }}</option>
          </select></label
        >
        <label>基准月<input v-model="f.baselineMonth" type="month" required /></label>
        <label>退休月<input v-model="f.retirementMonth" type="month" required /></label>
        <label>终止月<input v-model="f.endMonth" type="month" required /></label>
        <label
          >模式<select v-model="f.mode">
            <option value="SIMPLE">基础</option>
            <option value="DETAILED">详细现金流</option>
          </select></label
        >
        <label
          >初始资金口径<select v-model="f.initialMode" @change="changeMode">
            <option value="NET_AVAILABLE">可用净额</option>
            <option value="IMMEDIATE_NET">即时资金减负债</option>
            <option value="CUSTOM">自定义</option>
          </select></label
        >
        <label
          >初始资金<MoneyInput
            v-model="f.initial"
            :readonly="f.initialMode !== 'CUSTOM' && !!f.initial"
            required
        /></label>
        <label v-if="f.mode === 'SIMPLE'"
          >工作期月净储蓄<MoneyInput v-model="f.saving" required
        /></label>
        <label v-else>工作期月生活费<MoneyInput v-model="f.workExpense" required /></label>
        <label>退休月生活费<MoneyInput v-model="f.expense" required /></label>
        <label>工作年收益率 %<input v-model="f.workRate" required /></label
        ><label>退休年收益率 %<input v-model="f.retiredRate" required /></label>
        <label>年通胀率 %<input v-model="f.inflation" required /></label>
        <label>工作期储蓄增长 %<input v-model="f.savingGrowth" required /></label>
        <label v-if="f.mode === 'DETAILED'"
          >工作期生活费增长 %<input v-model="f.workGrowth" required
        /></label>
        <label>预留资金阈值<MoneyInput v-model="f.reserve" required /></label>
      </div>
      <p class="hint">
        默认假设负债一次清偿，受限资产可按账面值变现。使用自定义毛额时请手动计入全部债务支付，避免重复扣除。当前余额近似月初资金。
      </p>
      <p v-if="totals.eligibleNetCents < 0" class="hint">
        当前可用净额为负，默认初始资金为零。请先核对负债。
      </p>
      <div class="actions"><button type="button" @click="rebase">按当前资产重新基准</button></div>
      <label>备注<textarea v-model="f.notes" maxlength="500" /></label>
    </section>
    <section v-if="f.mode === 'DETAILED'" class="panel stack">
      <div class="row between">
        <h2>收入流</h2>
        <button type="button" @click="addStream">添加收入流</button>
      </div>
      <div v-for="(s, i) in streams" :key="s.id" class="form-grid">
        <label>名称<input v-model="s.name" required /></label
        ><label
          >成员<select v-model="s.memberId">
            <option :value="null">家庭共有</option>
            <option v-for="m in d.members" :key="m.id" :value="m.id">{{ m.name }}</option>
          </select></label
        >
        <label
          >类型<select v-model="s.type">
            <option value="SALARY">工资</option>
            <option value="PENSION">养老金</option>
            <option value="OTHER">其他</option>
          </select></label
        >
        <label>月金额<MoneyInput v-model="s.amount" required /></label
        ><label>开始<input v-model="s.startMonth" type="month" required /></label
        ><label
          >结束（留空至终止）<input
            :value="s.endMonth ?? ''"
            type="month"
            @change="s.endMonth = ($event.target as HTMLInputElement).value || null"
        /></label>
        <label
          >年增长 %<input
            :value="s.growthBps / 100"
            type="number"
            step=".01"
            @change="
              s.growthBps = Math.round(Number(($event.target as HTMLInputElement).value) * 100)
            "
        /></label>
        <label
          >价格基准<select v-model="s.priceBasis">
            <option value="AT_START">开始月</option>
            <option value="BASELINE">基准月</option>
          </select></label
        ><button type="button" class="danger" @click="streams.splice(i, 1)">移除</button>
      </div>
    </section>
    <section class="panel stack">
      <div class="row between">
        <h2>重大事件</h2>
        <button type="button" @click="addEvent">添加事件</button>
      </div>
      <p class="muted small">已包含在生活费中的项目不要重复添加。</p>
      <div v-for="(e, i) in events" :key="e.id" class="form-grid">
        <label>名称<input v-model="e.name" required /></label
        ><label
          >方向<select v-model="e.type">
            <option value="OUTFLOW">支出</option>
            <option value="INFLOW">收入</option>
          </select></label
        >
        <label
          >频率<select
            v-model="e.frequency"
            @change="e.frequency === 'ONCE' && (e.endMonth = e.startMonth)"
          >
            <option value="ONCE">一次</option>
            <option value="MONTHLY">每月</option>
            <option value="ANNUAL">每年</option>
          </select></label
        >
        <label>金额<MoneyInput v-model="e.amount" required /></label
        ><label
          >开始<input
            v-model="e.startMonth"
            type="month"
            @change="e.frequency === 'ONCE' && (e.endMonth = e.startMonth)"
            required /></label
        ><label
          >结束<input v-model="e.endMonth" type="month" :disabled="e.frequency === 'ONCE'" required
        /></label>
        <label
          >年增长 %<input
            :value="e.growthBps / 100"
            type="number"
            step=".01"
            @change="
              e.growthBps = Math.round(Number(($event.target as HTMLInputElement).value) * 100)
            "
        /></label>
        <label
          >价格基准<select v-model="e.priceBasis">
            <option value="AT_START">开始月</option>
            <option value="BASELINE">基准月</option>
          </select></label
        >
        <label class="check"><input v-model="e.enabled" type="checkbox" /> 启用</label
        ><button type="button" class="danger" @click="events.splice(i, 1)">移除</button>
      </div>
    </section>
    <section class="panel stack">
      <div class="row between">
        <h2>风险冲击</h2>
        <button type="button" @click="addShock">添加冲击</button>
      </div>
      <div v-for="(s, i) in shocks" :key="s.id" class="form-grid">
        <label>名称<input v-model="s.name" required /></label
        ><label>月份<input v-model="s.month" type="month" required /></label
        ><label
          >损失 %<input
            :value="s.lossBps / 100"
            type="number"
            min="0"
            max="100"
            step=".01"
            @change="
              s.lossBps = Math.round(Number(($event.target as HTMLInputElement).value) * 100)
            " /></label
        ><label class="check"><input v-model="s.enabled" type="checkbox" /> 启用</label
        ><button type="button" class="danger" @click="shocks.splice(i, 1)">移除</button>
      </div>
    </section>
    <p v-if="error" class="error">{{ error }}</p>
    <div class="actions">
      <button type="button" @click="run">预览模拟</button
      ><button class="primary" :disabled="app.busy">保存方案</button>
    </div>
  </form>
  <section v-if="result" class="panel" style="margin-top: 20px">
    <h2>模拟结果</h2>
    <div class="grid stats">
      <StatCard
        label="退休月初资金"
        :value="app.money(result.retirementOpeningCents)"
        :hint="'基准购买力 ' + app.money(result.retirementOpeningRealCents)"
        accent
      /><StatCard
        label="首次资金不足"
        :value="result.firstShortfallMonth ?? '模拟期内未不足'"
      /><StatCard label="终止余额" :value="app.money(result.finalBalanceCents)" /><StatCard
        label="累计缺口"
        :value="app.money(result.totalShortfallCents)"
      />
    </div>
    <p class="muted small">
      首次零余额：{{ result.firstZeroBalanceMonth ?? '无' }} · 预留资金预警：{{
        result.firstBelowReserveMonth ?? '无'
      }}
      · 退休首月生活费：{{ app.money(result.firstRetirementBaseExpenseCents) }}
    </p>
    <label class="check"><input v-model="real" type="checkbox" /> 显示基准月购买力</label>
    <Chart v-if="!app.hidden" :option="option" />
    <div class="actions">
      <button @click="detail = !detail">{{ detail ? '收起明细' : '查看明细' }}</button
      ><button v-if="detail" @click="monthly = !monthly">
        {{ monthly ? '切换年度' : '切换月度' }}
      </button>
    </div>
    <div v-if="detail" class="table-wrap">
      <table v-if="monthly">
        <thead>
          <tr>
            <th>月份</th>
            <th>阶段</th>
            <th>期初</th>
            <th>收益</th>
            <th>流入</th>
            <th>支出</th>
            <th>缺口</th>
            <th>期末</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in result.rows" :key="r.month">
            <td>{{ r.month }}</td>
            <td>{{ r.phase === 'WORK' ? '工作' : '退休' }}</td>
            <td>{{ app.money(r.openingCents) }}</td>
            <td>{{ app.money(r.investmentReturnCents - r.shockLossCents) }}</td>
            <td>{{ app.money(r.baseInCents + r.eventInCents) }}</td>
            <td>{{ app.money(r.baseOutCents + r.eventOutCents) }}</td>
            <td>{{ app.money(r.shortfallCents) }}</td>
            <td>{{ app.money(r.closingCents) }}</td>
          </tr>
        </tbody>
      </table>
      <table v-else>
        <thead>
          <tr>
            <th>年份</th>
            <th>范围</th>
            <th>期初</th>
            <th>流入</th>
            <th>支出</th>
            <th>收益净额</th>
            <th>缺口</th>
            <th>期末</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in annual" :key="r.year">
            <td>{{ r.year }}</td>
            <td>{{ r.start }} 至 {{ r.end }}</td>
            <td>{{ app.money(r.openingCents) }}</td>
            <td>{{ app.money(r.inCents) }}</td>
            <td>{{ app.money(r.outCents) }}</td>
            <td>{{ app.money(r.returnCents) }}</td>
            <td>{{ app.money(r.shortfallCents) }}</td>
            <td>{{ app.money(r.closingCents) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
