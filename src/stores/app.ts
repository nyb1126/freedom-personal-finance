import { defineStore } from 'pinia'
import { ref, shallowRef, computed } from 'vue'
import { ledger } from '../services/ledger.service'
import { formatMoney } from '../domain/money'
export const useAppStore = defineStore('app', () => {
  const data = shallowRef<Awaited<ReturnType<typeof ledger.read>> | null>(null)
  const error = ref(''),
    busy = ref(false),
    notice = ref('')
  let timer: ReturnType<typeof setTimeout> | undefined
  async function reload() {
    data.value = await ledger.read()
  }
  function toast(message: string) {
    notice.value = message
    clearTimeout(timer)
    timer = setTimeout(() => (notice.value = ''), 3500)
  }
  async function run(fn: () => Promise<unknown>, message = '保存成功') {
    if (busy.value) return false
    busy.value = true
    error.value = ''
    try {
      await fn()
      await reload()
      if (message) toast(message)
      return true
    } catch (e) {
      error.value = e instanceof Error ? e.message : '操作失败，请重试'
      return false
    } finally {
      busy.value = false
    }
  }
  const hidden = computed(
    () => data.value?.settings.find((s) => s.key === 'hideAmounts')?.value === true,
  )
  const theme = computed(() =>
    String(data.value?.settings.find((s) => s.key === 'theme')?.value ?? 'SYSTEM'),
  )
  function money(n: number) {
    return hidden.value ? '••••••' : formatMoney(n)
  }
  return { data, error, busy, notice, hidden, theme, reload, run, toast, money }
})
