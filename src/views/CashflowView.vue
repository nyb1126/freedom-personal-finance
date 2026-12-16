<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRoute } from 'vue-router'
import { useAppStore } from '../stores/app'
import { ledger } from '../services/ledger.service'
import { summarizeCashflows, flowCategories, type FlowKind } from '../domain/cashflow'
import { type Cashflow } from '../db/schema'
import MonthPicker from '../components/MonthPicker.vue'
import StatCard from '../components/StatCard.vue'
import FlowEditor from '../components/FlowEditor.vue'
const app = useAppStore(),
  route = useRoute(),
  d = computed(() => app.data!)
const month = ref(
  typeof route.query.month === 'string' &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(route.query.month) &&
    route.query.month <= ledger.today().slice(0, 7)
    ? route.query.month
    : ledger.today().slice(0, 7),
)
const editing = ref<Cashflow | undefined>(),
  show = ref(false),
  member = ref(typeof route.query.member === 'string' ? route.query.member : ''),
  kind = ref<FlowKind | ''>(route.query.salary === '1' ? 'INCOME' : '')
const rows = computed(() =>
  d.value.cashflows
    .filter(
      (f) =>
        f.month === month.value &&
        (!member.value || f.ownerMemberId === member.value) &&
        (!kind.value || f.kind === kind.value) &&
        (route.query.salary !== '1' || f.categoryCode === 'SALARY'),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
)
const totals = computed(() =>
  summarizeCashflows(d.value.cashflows.filter((f) => f.month === month.value)),
)
const confirmed = computed(() =>
  d.value.monthClosings.some((c) => c.month === month.value && c.status === 'CONFIRMED'),
)
function edit(f?: Cashflow) {
  editing.value = f
  show.value = true
}
async function remove(f: Cashflow) {
  if (window.confirm('删除这条收支记录？本月将恢复为录入中。'))
    await app.run(() => ledger.deleteFlow(f.id, f.updatedAt), '已删除')
}
async function confirm() {
  if (window.confirm('确认本月收入和支出均已完整录入？没有收入或支出表示明确确认为零。'))
    await app.run(() => ledger.confirmMonth(month.value), '月份已确认')
}
function owner(f: Cashflow) {
  return d.value.members.find((m) => m.id === f.ownerMemberId)?.name ?? '家庭共有'
}
</script>
<template>
  <div class="page-head">
    <div>
      <div class="eyebrow">CASH FLOW</div>
      <h1>月度收支</h1>
    </div>
    <RouterLink to="/cashflow/salary" class="button">工资台账</RouterLink>
  </div>
  <div class="row between" style="margin-bottom: 16px">
    <MonthPicker v-model="month" :max="ledger.today().slice(0, 7)" /><span class="tag">{{
      confirmed ? '已确认' : '录入中'
    }}</span>
  </div>
  <div class="grid stats">
    <StatCard
      label="收入"
      :value="rows.length || confirmed ? app.money(totals.incomeCents) : '未录入'"
    />
    <StatCard
      label="消费支出"
      :value="rows.length || confirmed ? app.money(totals.expenseCents) : '未录入'"
    />
    <StatCard
      label="净储蓄"
      :value="rows.length || confirmed ? app.money(totals.savingCents) : '未录入'"
      :hint="
        totals.savingRate === null
          ? '储蓄率不适用'
          : app.hidden
            ? '储蓄率 •••'
            : '储蓄率 ' + (totals.savingRate * 100).toFixed(2) + '%'
      "
      accent
    />
    <StatCard
      label="现金结余"
      :value="rows.length || confirmed ? app.money(totals.cashSurplusCents) : '未录入'"
    />
  </div>
  <p class="hint">
    收支用于月度统计，不自动改变账户余额。内部划转不计入收支；贷款本金与利息应分别记录。
  </p>
  <FlowEditor
    v-if="show"
    :key="editing?.id ?? 'new'"
    :month="month"
    :entry="editing"
    @done="show = false"
    @cancel="show = false"
  />
  <section class="panel">
    <div class="row between">
      <h2>收支明细</h2>
      <div class="actions">
        <button v-if="!confirmed" @click="confirm">确认本月完整</button
        ><button class="primary" :disabled="show" @click="edit()">添加记录</button>
      </div>
    </div>
    <div class="row" style="margin-bottom: 12px">
      <label
        >成员<select v-model="member">
          <option value="">全部</option>
          <option v-for="m in d.members" :key="m.id" :value="m.id">{{ m.name }}</option>
        </select></label
      ><label
        >类型<select v-model="kind">
          <option value="">全部</option>
          <option v-for="(v, k) in flowCategories" :key="k" :value="k">
            {{
              {
                INCOME: '收入',
                EXPENSE: '消费',
                CAPITAL_IN: '非消费流入',
                CAPITAL_OUT: '非消费流出',
                TRANSFER: '内部划转',
              }[k]
            }}
          </option>
        </select></label
      >
    </div>
    <div v-if="rows.length" class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>日期</th>
            <th>分类</th>
            <th>归属</th>
            <th>金额</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="f in rows" :key="f.id">
            <td>{{ f.date }}</td>
            <td>{{ flowCategories[f.kind][f.categoryCode] }}</td>
            <td>{{ owner(f) }}</td>
            <td>{{ app.money(f.amountCents) }}</td>
            <td>
              <button @click="edit(f)">编辑</button>
              <button class="danger" @click="remove(f)">删除</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="empty">暂无匹配记录</div>
  </section>
</template>
