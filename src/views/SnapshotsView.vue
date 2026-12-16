<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAppStore } from '../stores/app'
import { ledger } from '../services/ledger.service'
import { summarizeAssets } from '../domain/assets'
const app = useAppStore(),
  router = useRouter(),
  month = ref(ledger.today().slice(0, 7))
const rows = ref<{ month: string; assets: number; liabilities: number; net: number; eligible: number; change: number | null }[]>([])
onMounted(async () => {
  const d = app.data!,
    items = await ledger.snapshotItems()
  const snaps = d.snapshotHeads
    .filter((h) => !h.deleted)
    .map((h) =>
      d.snapshots.find(
        (s) => s.headId === h.id && s.revision === h.activeRevision && s.state === 'FINAL',
      ),
    )
    .filter((s) => !!s)
    .sort((a, b) => a!.month.localeCompare(b!.month))
  rows.value = snaps
    .map((s, i) => {
      const v = summarizeAssets(items.filter((x) => x.snapshotId === s!.id))
      const prev = snaps[i - 1],
        prevMonth = prev ? Number(prev.month.slice(0, 4)) * 12 + Number(prev.month.slice(5)) : 0,
        cur = Number(s!.month.slice(0, 4)) * 12 + Number(s!.month.slice(5))
      const previous = prev
        ? summarizeAssets(items.filter((x) => x.snapshotId === prev.id)).netWorthCents
        : 0
      return {
        month: s!.month,
        assets: v.assetsCents,
        liabilities: v.liabilitiesCents,
        net: v.netWorthCents,
        eligible: v.eligibleNetCents,
        change: prev && cur - prevMonth === 1 ? v.netWorthCents - previous : null,
      }
    })
    .reverse()
})
</script>
<template>
  <div class="page-head">
    <div>
      <div class="eyebrow">MONTHLY CLOSE</div>
      <h1>月末快照</h1>
    </div>
    <RouterLink to="/assets" class="button">返回资产</RouterLink>
  </div>
  <section class="panel">
    <h2>创建或修订快照</h2>
    <form class="row" @submit.prevent="router.push('/snapshots/' + month)">
      <label
        >结账月份<input
          v-model="month"
          type="month"
          :max="ledger.today().slice(0, 7)"
          required /></label
      ><button class="primary">核对余额</button>
    </form>
  </section>
  <section class="panel">
    <h2>正式历史</h2>
    <div v-if="rows.length" class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>月份</th>
            <th>总资产</th>
            <th>总负债</th>
            <th>净资产</th>
            <th>可用净额</th>
            <th>较上月变化</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.month">
            <td>{{ r.month }}</td>
            <td>{{ app.money(r.assets) }}</td>
            <td>{{ app.money(r.liabilities) }}</td>
            <td>{{ app.money(r.net) }}</td>
            <td>{{ app.money(r.eligible) }}</td>
            <td>{{ r.change === null ? '缺少连续月份' : app.money(r.change) }}</td>
            <td><RouterLink :to="'/snapshots/' + r.month">查看</RouterLink></td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="empty">尚无正式快照</div>
  </section>
</template>
