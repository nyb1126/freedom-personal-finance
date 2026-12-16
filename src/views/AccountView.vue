<script setup lang="ts">
import { reactive, computed, ref } from 'vue'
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
  if (original && window.confirm('停用此账户？余额必须先核对为零，历史记录会保留。')) {
    if (await app.run(() => ledger.closeAccount(original.id, original.updatedAt), '已停用')) {
      reset()
      await router.push('/assets')
    }
  }
}
async function remove() {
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
      <h1>{{ isNew ? '添加账户' : '账户详情' }}</h1>
    </div>
    <RouterLink to="/assets" class="button">返回资产</RouterLink>
  </div>
  <div v-if="!isNew && !original" class="empty">记录不存在</div>
  <form v-else class="panel stack" @submit.prevent="save">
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
      ><button v-if="original" type="button" class="danger" @click="remove">删除</button>
    </div>
  </form>
</template>
