<script setup lang="ts">
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { ledger } from '../services/ledger.service'
import { useAppStore } from '../stores/app'
import { categories, type Category } from '../domain/assets'
import { parseMoney } from '../domain/money'
import { addMonths } from '../domain/calendar'
import AppIcon from '../components/AppIcon.vue'
import MoneyInput from '../components/MoneyInput.vue'
import { useUnsaved } from '../composables/unsaved'
const app = useAppStore(),
  router = useRouter(),
  step = ref(1)
const today = ledger.today()
const form = reactive({
  family: '',
  self: '',
  birth: '',
  partner: false,
  partnerName: '',
  partnerBirth: '',
  account: false,
  accountName: '',
  category: 'BANK_DEMAND' as Category,
  balance: '',
  date: today,
  budget: false,
  initial: '',
  expense: '',
  saving: '',
  retire: '',
  end: '',
})
const titles = ['家庭资料', '初始账户', '退休预算']
const { reset } = useUnsaved(() => form)
function next() {
  if (step.value === 1) {
    form.retire = addMonths(form.birth, 65 * 12)
    if (form.retire < today.slice(0, 7)) form.retire = today.slice(0, 7)
    form.end = addMonths(form.birth, 100 * 12)
    if (form.end < form.retire) form.end = addMonths(form.retire, 12)
  }
  step.value++
}
async function finish() {
  const ok = await app.run(async () => {
    const account = form.account
      ? {
          name: form.accountName,
          category: form.category,
          balanceCents: parseMoney(form.balance),
          balanceDate: form.date,
        }
      : undefined
    const budget = form.budget
      ? {
          expenseCents: parseMoney(form.expense),
          savingCents: parseMoney(form.saving, true),
          retirementMonth: form.retire,
          endMonth: form.end,
          customInitial: form.account ? undefined : parseMoney(form.initial),
        }
      : undefined
    if (budget?.expenseCents === 0 && !window.confirm('退休生活费为零，确认使用此假设？'))
      throw new Error('请核对退休生活费')
    await ledger.init(
      form.family,
      form.self,
      form.birth,
      form.partner ? { name: form.partnerName, birthMonth: form.partnerBirth } : undefined,
      { account, budget },
    )
  }, '账本已创建')
  if (ok) {
    reset()
    await router.replace('/dashboard')
  }
}
</script>
<template>
  <div class="welcome">
    <section class="welcome-art">
      <div class="brand">
        <span class="brand-mark"><AppIcon name="logo" :size="27" /></span
        ><span
          ><strong style="color: white">Freedom</strong
          ><small style="color: #d3e8dc">自由人生</small></span
        >
      </div>
      <div style="position: relative; z-index: 1">
        <div class="eyebrow" style="color: #b8d9c5">PERSONAL FINANCE</div>
        <h1>看清资产，<br />规划自由人生。</h1>
        <p>你的家庭财务工作台，数据保存在本机。</p>
      </div>
    </section>
    <section class="welcome-form">
      <div class="eyebrow">初始设置 · {{ step }} / 3</div>
      <h1>{{ titles[step - 1] }}</h1>
      <div class="steps"><i v-for="n in 3" :key="n" :class="{ done: n <= step }" /></div>
      <form v-if="step === 1" class="stack" @submit.prevent="next">
        <label
          >家庭名称<input
            v-model.trim="form.family"
            required
            maxlength="60"
            placeholder="例如：我们的家庭"
        /></label>
        <label>本人昵称<input v-model.trim="form.self" required maxlength="60" /></label>
        <label
          >出生年月<input v-model="form.birth" type="month" :max="today.slice(0, 7)" required
        /></label>
        <label class="check"><input v-model="form.partner" type="checkbox" /> 添加配偶</label>
        <template v-if="form.partner"
          ><label>配偶昵称<input v-model.trim="form.partnerName" required maxlength="60" /></label
          ><label
            >配偶出生年月<input
              v-model="form.partnerBirth"
              type="month"
              :max="today.slice(0, 7)"
              required /></label
        ></template>
        <button class="primary">下一步 <AppIcon name="arrow" :size="18" /></button>
      </form>
      <p v-if="step === 1" class="small">
        <RouterLink to="/settings/backup">从加密备份恢复账本 →</RouterLink>
      </p>
      <form v-else-if="step === 2" class="stack" @submit.prevent="next">
        <p class="muted">可以先建立一个账户，或稍后在资产页添加。</p>
        <label class="check"><input v-model="form.account" type="checkbox" /> 现在添加账户</label>
        <template v-if="form.account">
          <label>账户名称<input v-model.trim="form.accountName" maxlength="60" required /></label>
          <label
            >类别<select v-model="form.category">
              <option v-for="(v, k) in categories" :key="k" :value="k">{{ v[0] }}</option>
            </select></label
          >
          <label>余额<MoneyInput v-model="form.balance" required /></label>
          <label>余额日期<input v-model="form.date" type="date" :max="today" required /></label>
        </template>
        <div class="actions">
          <button type="button" @click="step--">上一步</button
          ><button class="primary">下一步</button>
        </div>
      </form>
      <form v-else class="stack" @submit.prevent="finish">
        <p class="muted">预算用于建立基础方案，之后可以调整。</p>
        <label class="check"><input v-model="form.budget" type="checkbox" /> 建立退休方案</label>
        <template v-if="form.budget">
          <label v-if="!form.account"
            >自定义初始资金<MoneyInput v-model="form.initial" required
          /></label>
          <label>每月退休生活费<MoneyInput v-model="form.expense" required /></label>
          <label>工作期每月净储蓄（可为负）<MoneyInput v-model="form.saving" required /></label>
          <label
            >退休月份<input v-model="form.retire" type="month" :min="today.slice(0, 7)" required
          /></label>
          <label
            >终止月份<input v-model="form.end" type="month" :min="form.retire" required
          /></label>
          <p class="muted small">
            初始假设：年收益率 3%，年通胀率 2%，可在方案中修改。若无可用资产，初始资金为 0。
          </p>
        </template>
        <div class="actions">
          <button type="button" @click="step--">上一步</button
          ><button class="primary" :disabled="app.busy">创建账本</button>
        </div>
      </form>
    </section>
  </div>
</template>
