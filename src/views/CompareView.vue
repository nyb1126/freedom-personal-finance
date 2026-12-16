<script setup lang="ts">
import { computed, ref, onMounted, defineAsyncComponent } from 'vue'
import { useAppStore } from '../stores/app'
import { plans } from '../services/plans'
import { type ProjectionResult } from '../domain/projection'
const Chart = defineAsyncComponent(() => import('../components/FinanceChart.vue'))
const app = useAppStore(),
  list = app.data!.plans,
  selected = ref<string[]>(list.slice(0, 2).map((p) => p.id))
const results = ref<Record<string, ProjectionResult>>({}),
  error = ref('')
onMounted(async () => {
  try {
    for (const p of list) results.value[p.id] = await plans.run(p.id)
  } catch (e) {
    error.value = e instanceof Error ? e.message : '模拟失败'
  }
})
const picked = computed(() =>
  list.filter((p) => selected.value.includes(p.id) && results.value[p.id]),
)
const different = computed(() => new Set(picked.value.map((p) => p.baselineMonth)).size > 1)
const option = computed(() => ({
  tooltip: { trigger: 'axis' },
  legend: {},
  grid: { left: 60, right: 15, top: 45, bottom: 30 },
  xAxis: {
    type: 'category',
    data: [
      ...new Set(picked.value.flatMap((p) => results.value[p.id].rows.map((r) => r.month))),
    ].sort(),
  },
  yAxis: { type: 'value', name: '元' },
  series: picked.value.map((p) => ({
    name: p.name,
    type: 'line',
    showSymbol: false,
    data: results.value[p.id].rows.map((r) => [r.month, r.closingCents / 100]),
  })),
}))
</script>
<template>
  <div class="page-head">
    <h1>方案对比</h1>
    <RouterLink to="/planning" class="button">返回方案</RouterLink>
  </div>
  <section class="panel">
    <h2>选择方案</h2>
    <div class="row">
      <label v-for="p in list" :key="p.id" class="check"
        ><input v-model="selected" type="checkbox" :value="p.id" /> {{ p.name }}</label
      >
    </div>
  </section>
  <p v-if="different" class="hint">
    基准月份不同，实际购买力不可直接比较。请统一基准后再比较实际金额。
  </p>
  <p v-if="error" class="error">{{ error }}</p>
  <section v-if="picked.length" class="panel">
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>方案</th>
            <th>基准</th>
            <th>退休资产</th>
            <th>首次不足</th>
            <th>终止余额</th>
            <th>累计缺口</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in picked" :key="p.id">
            <td>{{ p.name }}</td>
            <td>{{ p.baselineMonth }}</td>
            <td>{{ app.money(results[p.id].retirementOpeningCents) }}</td>
            <td>{{ results[p.id].firstShortfallMonth ?? '模拟期内未不足' }}</td>
            <td>{{ app.money(results[p.id].finalBalanceCents) }}</td>
            <td>{{ app.money(results[p.id].totalShortfallCents) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <Chart v-if="!app.hidden" :option="option" />
  </section>
</template>
