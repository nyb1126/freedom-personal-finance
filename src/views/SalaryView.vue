<script setup lang="ts">
import { ref, computed } from 'vue'
import { useAppStore } from '../stores/app'
import { sumCents } from '../domain/money'
import { ledger } from '../services/ledger.service'
const app = useAppStore(),
  d = computed(() => app.data!),
  year = ref(ledger.today().slice(0, 4)),
  vertical = ref(false)
const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
const incomes = computed(() =>
  d.value.cashflows.filter((f) => f.kind === 'INCOME' && f.month.startsWith(year.value + '-')),
)
function sum(member: string | null, m?: string, salary = false) {
  return sumCents(
    incomes.value
      .filter(
        (f) =>
          f.ownerMemberId === member &&
          (!m || f.month === year.value + '-' + m) &&
          (!salary || f.categoryCode === 'SALARY'),
      )
      .map((f) => f.amountCents),
  )
}
const missing = computed(() =>
  months.filter(
    (m) =>
      !d.value.monthClosings.some(
        (c) => c.month === year.value + '-' + m && c.status === 'CONFIRMED',
      ),
  ),
)
function link(m: string, id: string) {
  return { path: '/cashflow', query: { month: year.value + '-' + m, member: id, salary: '1' } }
}
</script>
<template>
  <div class="page-head">
    <div>
      <div class="eyebrow">SALARY</div>
      <h1>年度工资台账</h1>
    </div>
    <RouterLink to="/cashflow" class="button">返回收支</RouterLink>
  </div>
  <section class="panel">
    <div class="row between">
      <label>年份<input v-model="year" type="number" min="1" max="9999" /></label
      ><label class="check"><input v-model="vertical" type="checkbox" /> 纵向显示</label>
    </div>
    <p class="hint">
      {{ missing.length ? '已记录合计；未确认月份：' + missing.join('、') : '全年月份已确认' }}
    </p>
    <div class="table-wrap">
      <table v-if="!vertical">
        <thead>
          <tr>
            <th>成员</th>
            <th v-for="m in months" :key="m">{{ m }}月</th>
            <th>全年工资</th>
            <th>其他收入</th>
            <th>总收入</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="m in d.members" :key="m.id">
            <td>{{ m.name }}</td>
            <td v-for="n in months" :key="n">
              <RouterLink :to="link(n, m.id)">{{ app.money(sum(m.id, n, true)) }}</RouterLink>
            </td>
            <td>{{ app.money(sum(m.id, undefined, true)) }}</td>
            <td>{{ app.money(sum(m.id) - sum(m.id, undefined, true)) }}</td>
            <td>{{ app.money(sum(m.id)) }}</td>
          </tr>
        </tbody>
      </table>
      <table v-else>
        <thead>
          <tr>
            <th>月份</th>
            <th v-for="m in d.members" :key="m.id">{{ m.name }} 工资</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="n in months" :key="n">
            <td>{{ n }}月</td>
            <td v-for="m in d.members" :key="m.id">
              <RouterLink :to="link(n, m.id)">{{ app.money(sum(m.id, n, true)) }}</RouterLink>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p>家庭共有收入：{{ app.money(sum(null)) }}</p>
    <strong>家庭年度总收入：{{ app.money(sumCents(incomes.map((f) => f.amountCents))) }}</strong>
  </section>
</template>
