<script setup lang="ts">
import { ref, computed, reactive, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAppStore } from '../stores/app'
import { ledger } from '../services/ledger.service'
import { type Account } from '../db/schema'
import { categories, type Category, type Liquidity } from '../domain/assets'
import { monthEnd, monthIndex } from '../domain/calendar'
import { parseMoney, moneyInput } from '../domain/money'
import MoneyInput from '../components/MoneyInput.vue'
import { useUnsaved } from '../composables/unsaved'
const app = useAppStore(),
  route = useRoute(),
  router = useRouter()
const month = String(route.params.month),
  revision = ref(0),
  state = ref<'PREVIEW' | 'FINAL' | undefined>(),
  loaded = ref(false),
  error = ref(''),
  reason = ref(''),
  update = ref(false)
const revisions = ref<{ revision: number; state: 'PREVIEW' | 'FINAL'; reason: string | null }[]>([])
const selectedRevision = ref('')
const archived = ref<Awaited<ReturnType<typeof ledger.snapshotRevision>>>([])
async function showRevision() {
  if (!selectedRevision.value) { archived.value = []; return }
  try { archived.value = await ledger.snapshotRevision(month, Number(selectedRevision.value)) }
  catch (e) { error.value = e instanceof Error ? e.message : '读取失败' }
}
const rows = reactive<
  {
    account: Account
    amount: string
    confirmed: boolean
    category: Category
    ownerType: Account['ownerType']
    ownerMemberId: string | null
    retirementEligible: boolean
    liquidity: Liquidity
  }[]
>([])
const end = computed(() => {
  try {
    return monthEnd(month)
  } catch {
    return ''
  }
})
const canFinal = computed(() => !!end.value && end.value <= ledger.today())
const updates = computed(() =>
  rows
    .filter((r) => r.account.active && r.account.balanceDate <= end.value)
    .map((r) => r.account.name),
)
const { reset } = useUnsaved(() => ({
  rows: rows.map((r) => ({ ...r, account: r.account.id })),
  reason: reason.value,
  update: update.value,
}))
onMounted(async () => {
  try {
    monthIndex(month)
    if (month > ledger.today().slice(0, 7)) throw new Error('不能结账未来月份')
    const data = await ledger.snapshotData(month)
    revision.value = data.revision
    revisions.value = data.revisions
    state.value = data.state
    for (const a of app.data!.accounts.filter(
      (a) => a.openedOn <= end.value && (!a.closedOn || a.closedOn >= month + '-01'),
    )) {
      const current = data.items.find((i) => i.accountId === a.id),
        prior = data.prior.find((i) => i.accountId === a.id),
        s = current ?? prior
      rows.push({
        account: a,
        amount: moneyInput(
          s?.balanceCents ?? (month === ledger.today().slice(0, 7) ? a.balanceCents : 0),
        ),
        confirmed: !!current?.confirmed,
        category: (s?.category ?? a.category) as Category,
        ownerType: s?.ownerType ?? a.ownerType,
        ownerMemberId: s ? s.ownerMemberId : a.ownerMemberId,
        retirementEligible: s?.retirementEligible ?? a.retirementEligible,
        liquidity: s?.liquidity ?? a.liquidity,
      })
    }
    loaded.value = true
    reset()
  } catch (e) {
    error.value = e instanceof Error ? e.message : '读取失败'
  }
})
function all() {
  for (const r of rows) r.confirmed = true
}
async function save() {
  error.value = ''
  if (!rows.length && !window.confirm('本月没有应有账户，确认记录全零历史？')) return
  try {
    const items = rows.map((r) => ({
      accountId: r.account.id,
      balanceCents: parseMoney(r.amount),
      confirmed: r.confirmed,
      category: r.category,
      ownerType: r.ownerType,
      ownerMemberId: r.ownerMemberId,
      retirementEligible: r.retirementEligible,
      liquidity: r.liquidity,
    }))
    if (
      await app.run(
        () =>
          ledger.snapshot(
            month,
            items,
            canFinal.value ? 'FINAL' : 'PREVIEW',
            revision.value,
            reason.value || null,
            update.value,
          ),
        '快照已保存',
      )
    ) {
      reset()
      await router.push('/snapshots')
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : '输入无效'
  }
}
async function remove() {
  if (!reason.value.trim()) {
    error.value = '请先填写删除原因'
    return
  }
  if (window.confirm('逻辑删除此快照？历史版本仍保留。')) {
    if (await app.run(() => ledger.deleteSnapshot(month, revision.value, reason.value), '已删除')) {
      reset()
      await router.push('/snapshots')
    }
  }
}
</script>
<template>
  <div class="page-head">
    <div>
      <div class="eyebrow">RECONCILIATION</div>
      <h1>{{ month }} 余额核对</h1>
    </div>
    <RouterLink to="/snapshots" class="button">返回历史</RouterLink>
  </div>
  <p class="hint">
    {{
      canFinal ? '正式快照将保存当时的账户属性。' : '本月尚未结束，保存为预览，不计入正式趋势。'
    }}
    建议值需逐项确认；历史补录不会改动当前余额。
  </p>
  <p v-if="error" class="error">{{ error }}</p>
  <form v-if="loaded" class="panel stack" @submit.prevent="save">
    <div class="row between">
      <h2>应有账户 · {{ rows.length }}</h2>
      <button type="button" @click="all">确认全部</button>
    </div>
    <div
      v-for="r in rows"
      :key="r.account.id"
      class="stack"
      style="border-bottom: 1px solid var(--line); padding-bottom: 15px"
    >
      <div class="row between">
        <strong>{{ r.account.name }}</strong
        ><label class="check"><input v-model="r.confirmed" type="checkbox" /> 已核对</label>
      </div>
      <label>月末余额<MoneyInput v-model="r.amount" required /></label>
      <details>
        <summary>历史属性</summary>
        <div class="form-grid">
          <label
            >类别<select v-model="r.category">
              <option
                v-for="(c, k) in categories"
                v-show="c[1] === r.account.kind"
                :key="k"
                :value="k"
              >
                {{ c[0] }}
              </option>
            </select></label
          >
          <label
            >归属<select
              v-model="r.ownerType"
              @change="
                r.ownerMemberId =
                  r.ownerType === 'HOUSEHOLD' ? null : app.data!.household!.referenceMemberId
              "
            >
              <option value="MEMBER">成员</option>
              <option value="HOUSEHOLD">家庭共有</option>
            </select></label
          >
          <label v-if="r.ownerType === 'MEMBER'"
            >成员<select v-model="r.ownerMemberId">
              <option v-for="m in app.data!.members" :key="m.id" :value="m.id">{{ m.name }}</option>
            </select></label
          >
          <label
            >流动性<select v-model="r.liquidity">
              <option value="IMMEDIATE">即时</option>
              <option value="TERM">定期</option>
              <option value="MARKET">需赎回</option>
              <option value="RESTRICTED">受限</option>
            </select></label
          >
          <label class="check"
            ><input
              v-model="r.retirementEligible"
              type="checkbox"
              :disabled="r.account.kind === 'LIABILITY'"
            />
            退休可用</label
          >
        </div>
      </details>
    </div>
    <div v-if="!rows.length" class="empty">没有应存在账户</div>
    <label v-if="state === 'FINAL'"
      >修订或删除原因<input v-model="reason" maxlength="500" required
    /></label>
    <label
      v-if="canFinal && !app.data!.snapshotHeads.some((h) => !h.deleted && h.month > month)"
      class="check"
      ><input v-model="update" type="checkbox" /> 用本次结账更新日期不晚于月末的当前余额</label
    >
    <p v-if="update" class="hint">将更新账户：{{ updates.join('、') || '无符合日期的账户' }}</p>
    <div class="actions">
      <button class="primary" :disabled="app.busy || (canFinal && rows.some((r) => !r.confirmed))">
        {{ canFinal ? '保存正式快照' : '保存预览' }}</button
      ><button v-if="state === 'FINAL'" type="button" class="danger" @click="remove">
        删除快照
      </button>
    </div>
  </form>
  <details v-if="revisions.length" class="panel">
    <summary>查看历史版本</summary>
    <label>快照版本
      <select v-model="selectedRevision" @change="showRevision">
        <option value="">选择版本</option>
        <option v-for="r in revisions" :key="r.revision" :value="String(r.revision)">
          第 {{ r.revision }} 版 · {{ r.state === 'FINAL' ? '正式' : '预览' }} · {{ r.reason ?? '无修订原因' }}
        </option>
      </select>
    </label>
    <div v-if="selectedRevision" class="table-wrap">
      <table><thead><tr><th>账户</th><th>归属</th><th>余额</th></tr></thead>
        <tbody><tr v-for="item in archived" :key="item.id">
          <td>{{ item.nameAtSnapshot }}</td>
          <td>{{ app.data!.members.find(m => m.id === item.ownerMemberId)?.name ?? '家庭共有' }}</td>
          <td>{{ app.money(item.balanceCents) }}</td>
        </tr></tbody>
      </table>
    </div>
  </details>
</template>
