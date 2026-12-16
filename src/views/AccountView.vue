<script setup lang="ts">
import { reactive, computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAppStore } from '../stores/app'
import { ledger } from '../services/ledger.service'
import { meta } from '../db/database'
import { type Account } from '../db/schema'
import { categories, type Category, type Liquidity } from '../domain/assets'
import { parseMoney, moneyInput } from '../domain/money'
import MoneyInput from '../components/MoneyInput.vue'
import { useUnsaved } from '../composables/unsaved'
const app = useAppStore(),
  route = useRoute(),
  router = useRouter(),
  data = computed(() => app.data!)
const isNew = route.params.id === undefined
const original = data.value.accounts.find((a) => a.id === route.params.id)
const hid = data.value.household!.id,
  today = ledger.today()
const f = reactive({
  name: original?.name ?? '',
  category: (original?.category ?? 'BANK_DEMAND') as Category,
  ownerType: original?.ownerType ?? ('MEMBER' as 'MEMBER' | 'HOUSEHOLD'),
  ownerMemberId:
    original?.ownerMemberId ?? (data.value.household!.referenceMemberId as string | null),
  balance: original ? moneyInput(original.balanceCents) : '',
  balanceDate: original?.balanceDate ?? today,
  openedOn: original?.openedOn ?? today,
  retirementEligible: original?.retirementEligible ?? true,
  liquidity: (original?.liquidity ?? 'IMMEDIATE') as Liquidity,
  institution: original?.institution ?? '',
  maturityDate: original?.maturityDate ?? '',
  principal: original?.principalCents != null ? moneyInput(original.principalCents) : '',
  rate: original?.annualRateBps != null ? String(original.annualRateBps / 100) : '',
  note: original?.note ?? '',
})
const { reset } = useUnsaved(() => f)
const error = ref('')
const history = ref<Awaited<ReturnType<typeof ledger.accountHistory>>>([])
const historyError = ref('')
const hasReferences = computed(
  () =>
    !!original &&
    (data.value.snapshots.some((snapshot) => snapshot.expectedAccountIds.includes(original.id)) ||
      data.value.cashflows.some(
        (flow) => flow.fromAccountId === original.id || flow.toAccountId === original.id,
      ) ||
      data.value.goalAllocations.some((allocation) => allocation.accountId === original.id)),
)
onMounted(async () => {
  if (!original) return
  try {
    history.value = await ledger.accountHistory(original.id)
  } catch {
    historyError.value = '账户历史暂时无法读取，请返回后重试。'
  }
})
function categoryChange() {
  const d = categories[f.category]
  f.retirementEligible = d[2]
  f.liquidity = d[3]
}
async function save() {
  error.value = ''
  try {
    const def = categories[f.category]
    const rate = f.rate === '' ? null : Number(f.rate) * 100
    if (rate !== null && !Number.isInteger(rate)) throw new Error('利率最多两位小数')
    const a: Account = {
      ...(original ?? meta(hid)),
      name: f.name,
      category: f.category,
      kind: def[1],
      ownerType: f.ownerType,
      ownerMemberId: f.ownerType === 'HOUSEHOLD' ? null : f.ownerMemberId,
      institution: f.institution || null,
      balanceCents: parseMoney(f.balance),
      balanceDate: f.balanceDate,
      openedOn: f.openedOn,
      closedOn: original?.closedOn ?? null,
      active: original?.active ?? true,
      retirementEligible: f.retirementEligible,
      liquidity: f.liquidity,
      principalCents: f.principal ? parseMoney(f.principal) : null,
      annualRateBps: rate,
      maturityDate: f.maturityDate || null,
      note: f.note || null,
    }
    const ok = await app.run(() => ledger.saveAccount(a, original?.updatedAt))
    if (ok) {
      reset()
      await router.push('/assets')
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : '输入无效'
  }
}
async function close() {
  if (original && original.balanceCents !== 0) {
    error.value = '停用前请先核对余额，将余额改为 0 并保存后再停用。'
    return
  }
  if (original && window.confirm('停用此账户？历史记录会保留。')) {
    if (await app.run(() => ledger.closeAccount(original.id, original.updatedAt), '已停用')) {
      reset()
      await router.push('/assets')
    }
  }
}
async function remove() {
  if (hasReferences.value) {
    error.value = '账户已有历史快照、收支或目标引用，只能停用，不能永久删除。'
    return
  }
  if (original && window.confirm('永久删除此账户？仅无历史引用的账户可删除。')) {
    if (await app.run(() => ledger.deleteAccount(original.id, original.updatedAt), '已删除')) {
      reset()
      await router.push('/assets')
    }
  }
}
</script>
<template>
  <div class="page-head">
    <div>
      <div class="eyebrow">ACCOUNT</div>
      <h1>{{ isNew ? '添加账户' : '编辑账户' }}</h1>
    </div>
    <RouterLink to="/assets" class="button">返回资产</RouterLink>
  </div>
  <div v-if="!isNew && !original" class="empty">记录不存在</div>
  <form v-else class="panel stack" @submit.prevent="save">
    <p v-if="original" class="hint">
      修改只影响当前账户资料。已保存的历史快照会保留当时的余额、类别和归属。
      <span>最近修改：{{ new Date(original.updatedAt).toLocaleString('zh-CN') }}</span>
    </p>
    <div class="form-grid">
      <label>账户名称<input v-model.trim="f.name" required maxlength="60" /></label>
      <label
        >类别<select v-model="f.category" @change="categoryChange">
          <option
            v-for="(c, k) in categories"
            :key="k"
            :value="k"
            :disabled="!!original && c[1] !== original.kind"
          >
            {{ c[0] }}
          </option>
        </select></label
      >
      <label
        >归属<select v-model="f.ownerType">
          <option value="MEMBER">成员</option>
          <option value="HOUSEHOLD">家庭共有</option>
        </select></label
      >
      <label v-if="f.ownerType === 'MEMBER'"
        >成员<select v-model="f.ownerMemberId">
          <option
            v-for="m in data.members.filter((m) => m.active || m.id === f.ownerMemberId)"
            :key="m.id"
            :value="m.id"
          >
            {{ m.name }}
          </option>
        </select></label
      >
      <label>余额<MoneyInput v-model="f.balance" required /></label>
      <label
        >余额日期<input v-model="f.balanceDate" type="date" :max="today" :min="f.openedOn" required
      /></label>
      <label
        >开立日期<input v-model="f.openedOn" type="date" :max="f.balanceDate" required
      /></label>
      <label
        >流动性<select v-model="f.liquidity">
          <option value="IMMEDIATE">即时</option>
          <option value="TERM">定期</option>
          <option value="MARKET">需交易赎回</option>
          <option value="RESTRICTED">受限</option>
        </select></label
      >
      <label>机构（选填）<input v-model="f.institution" maxlength="60" /></label>
      <label>到期日（选填）<input v-model="f.maturityDate" type="date" /></label>
      <label>本金（选填）<MoneyInput v-model="f.principal" /></label>
      <label>年利率 %（选填）<input v-model="f.rate" inputmode="decimal" /></label>
    </div>
    <label class="check"
      ><input
        v-model="f.retirementEligible"
        type="checkbox"
        :disabled="categories[f.category][1] === 'LIABILITY'"
      />
      纳入退休可用资产</label
    >
    <p
      v-if="
        f.retirementEligible &&
        (f.liquidity === 'RESTRICTED' || ['HOME', 'CAR'].includes(f.category))
      "
      class="hint"
    >
      此设置假设受限资产可按账面值变现。
    </p>
    <label>备注<textarea v-model="f.note" maxlength="500" /></label>
    <p v-if="error" class="error">{{ error }}</p>
    <div class="actions">
      <button class="primary" :disabled="app.busy">保存账户</button
      ><button v-if="original?.active" type="button" @click="close">停用账户</button
      ><button
        v-if="original"
        type="button"
        class="danger"
        :disabled="app.busy || hasReferences"
        :title="hasReferences ? '有历史关联的账户不能永久删除' : '永久删除账户'"
        @click="remove"
      >
        永久删除
      </button>
    </div>
    <p v-if="original?.active && original.balanceCents !== 0" class="muted small">
      停用前请先核对余额并将其保存为 0。已有历史引用的账户会保留记录，只能停用。
    </p>
    <p v-else-if="hasReferences" class="muted small">
      该账户已有历史引用，保留了删除入口的限制。需要移除时请停用账户，以免历史报表失真。
    </p>
  </form>
  <section v-if="original" class="panel">
    <h2>账户历史快照</h2>
    <p class="muted small">快照展示结账当时保存的数据；修改当前账户不会改写这些历史记录。</p>
    <p v-if="historyError" class="error" role="alert">{{ historyError }}</p>
    <div v-else-if="history.length" class="table-wrap">
      <table>
        <thead>
          <tr><th>月份</th><th>版本</th><th>账户名称</th><th>归属</th><th>余额</th><th>状态</th></tr>
        </thead>
        <tbody>
          <tr v-for="item in history" :key="item.id">
            <td>{{ item.month }}</td>
            <td>v{{ item.revision }}</td>
            <td>{{ item.nameAtSnapshot }}</td>
            <td>{{ item.ownerType === 'HOUSEHOLD' ? '家庭共有' : data.members.find((m) => m.id === item.ownerMemberId)?.name ?? '成员已停用' }}</td>
            <td>{{ app.money(item.balanceCents) }}</td>
            <td>
              <span v-if="item.deleted" class="muted">已删除的快照</span>
              <span v-else-if="item.currentRevision">当前版本 · {{ item.state === 'FINAL' ? '正式' : '预览' }}</span>
              <span v-else>历史版本 · {{ item.state === 'FINAL' ? '正式' : '预览' }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="empty">还没有月末快照。保存月末结账后，这里会显示账户的历史余额。</div>
  </section>
</template>
