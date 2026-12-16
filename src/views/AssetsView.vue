<script setup lang="ts">
import { ref, computed } from 'vue'
import { useAppStore } from '../stores/app'
import { ledger } from '../services/ledger.service'
import { type Account } from '../db/schema'
import { categories, summarizeAssets, type Category } from '../domain/assets'
import StatCard from '../components/StatCard.vue'
import AppIcon from '../components/AppIcon.vue'
const app = useAppStore(),
  data = computed(() => app.data!)
const kind = ref<'ASSET' | 'LIABILITY'>('ASSET'),
  search = ref(''),
  owner = ref(''),
  category = ref(''),
  closed = ref(false),
  sort = ref('date')
const rows = computed(() =>
  data.value.accounts
    .filter(
      (a) =>
        a.kind === kind.value &&
        a.active !== closed.value &&
        a.name.toLocaleLowerCase('zh-CN').includes(search.value.trim().toLocaleLowerCase('zh-CN')) &&
        (!owner.value ||
          (owner.value === 'HOUSEHOLD'
            ? a.ownerType === 'HOUSEHOLD'
            : a.ownerMemberId === owner.value)) &&
        (!category.value || a.category === category.value),
    )
    .sort((a, b) => {
      if (sort.value === 'amount') return b.balanceCents - a.balanceCents
      if (sort.value === 'name') return a.name.localeCompare(b.name, 'zh-CN')
      return b.balanceDate.localeCompare(a.balanceDate)
    }),
)
const totals = computed(() => summarizeAssets(data.value.accounts.filter((a) => a.active)))
function setKind(value: 'ASSET' | 'LIABILITY') {
  kind.value = value
  category.value = ''
}
function ownerName(id: string | null) {
  return id ? (data.value.members.find((m) => m.id === id)?.name ?? '未知成员') : '家庭共有'
}
function hasReferences(id: string) {
  return (
    data.value.snapshots.some((snapshot) => snapshot.expectedAccountIds.includes(id)) ||
    data.value.cashflows.some((flow) => flow.fromAccountId === id || flow.toAccountId === id) ||
    data.value.goalAllocations.some((allocation) => allocation.accountId === id)
  )
}
async function remove(account: Account) {
  if (!window.confirm(`永久删除“${account.name}”？已有关联记录的账户必须停用，不能删除。`)) return
  await app.run(() => ledger.deleteAccount(account.id, account.updatedAt), '账户已删除')
}
const subtotals = computed(() =>
  [
    ...data.value.members.map((m) => ({ id: m.id, name: m.name })),
    { id: 'HOUSEHOLD', name: '家庭共有' },
  ].map((m) => ({
    ...m,
    total: summarizeAssets(
      rows.value.filter((a) =>
        m.id === 'HOUSEHOLD' ? a.ownerType === 'HOUSEHOLD' : a.ownerMemberId === m.id,
      ),
    ),
  })),
)
</script>
<template>
  <div class="page-head">
    <div>
      <div class="eyebrow">ASSETS</div>
      <h1>资产账户</h1>
      <div class="muted small">管理余额、归属与流动性</div>
    </div>
    <RouterLink to="/assets/new" class="button primary"
      ><AppIcon name="plus" :size="18" />添加账户</RouterLink
    >
  </div>
  <div class="grid stats">
    <StatCard
      label="总资产"
      :value="data.accounts.some((a) => a.active) ? app.money(totals.assetsCents) : '未设置'"
      accent
    /><StatCard
      label="总负债"
      :value="data.accounts.some((a) => a.active) ? app.money(totals.liabilitiesCents) : '未设置'"
    /><StatCard
      label="净资产"
      :value="data.accounts.some((a) => a.active) ? app.money(totals.netWorthCents) : '未设置'"
    /><StatCard
      label="可用净额"
      :value="data.accounts.some((a) => a.active) ? app.money(totals.eligibleNetCents) : '未设置'"
    />
  </div>
  <section class="panel">
    <div class="row between">
      <div class="actions">
        <button
          :class="{ primary: kind === 'ASSET' }"
          @click="setKind('ASSET')"
        >
          资产</button
        ><button
          :class="{ primary: kind === 'LIABILITY' }"
          @click="setKind('LIABILITY')"
        >
          负债
        </button>
      </div>
      <label class="check"><input v-model="closed" type="checkbox" /> 已停用</label>
    </div>
    <div
      class="form-grid"
      style="margin: 16px 0; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr))"
    >
      <label>搜索<input v-model="search" placeholder="账户名称" /></label>
      <label
        >归属<select v-model="owner">
          <option value="">全部</option>
          <option value="HOUSEHOLD">家庭共有</option>
          <option v-for="m in data.members" :key="m.id" :value="m.id">{{ m.name }}</option>
        </select></label
      >
      <label
        >类别<select v-model="category">
          <option value="">全部</option>
          <option v-for="(c, k) in categories" v-show="c[1] === kind" :key="k" :value="k">
            {{ c[0] }}
          </option>
        </select></label
      >
      <label
        >排序<select v-model="sort">
          <option value="date">余额日期</option>
          <option value="amount">余额从高到低</option>
          <option value="name">名称</option>
        </select></label
      >
    </div>
    <div v-if="rows.length" class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>账户</th>
            <th>归属</th>
            <th>日期</th>
            <th>余额</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="a in rows" :key="a.id">
            <td>
              <strong>{{ a.name }}</strong
              ><br /><span class="muted small">
                {{ categories[a.category as Category][0] }}
                <template v-if="a.institution"> · {{ a.institution }}</template>
              </span>
            </td>
            <td>{{ ownerName(a.ownerMemberId) }}</td>
            <td>{{ a.balanceDate }}</td>
            <td>{{ app.money(a.balanceCents) }}</td>
            <td>
              <div class="actions row-actions">
                <RouterLink :to="'/assets/' + a.id">编辑</RouterLink>
                <button
                  type="button"
                  class="danger quiet"
                  :disabled="app.busy || hasReferences(a.id)"
                  :title="hasReferences(a.id) ? '账户已有历史记录，只能停用' : '永久删除账户'"
                  @click="remove(a)"
                >
                  删除
                </button>
              </div>
              <span v-if="hasReferences(a.id)" class="muted small">
                已有历史记录，可在编辑页停用
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="empty">
      <strong>暂无匹配账户</strong
      ><RouterLink v-if="!closed" to="/assets/new">添加账户 →</RouterLink>
    </div>
    <div v-if="rows.length" class="quick" style="margin-top: 16px">
      <div v-for="s in subtotals" :key="s.id" class="hint">
        {{ s.name }} ·
        {{ app.money(kind === 'ASSET' ? s.total.assetsCents : s.total.liabilitiesCents) }}
      </div>
    </div>
  </section>
  <RouterLink to="/snapshots" class="button">月末快照与历史 →</RouterLink>
</template>
