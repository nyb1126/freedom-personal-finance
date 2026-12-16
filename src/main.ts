import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import './styles/app.css'
import { useAppStore } from './stores/app'
import './pwa/install'
import { onLedgerUpdate, demoMode } from './db/database'
import { ledger } from './services/ledger.service'
const app = createApp(App),
  pinia = createPinia()
app.use(pinia)
async function start() {
  if (demoMode && !(await ledger.household()))
    await ledger.init('演示家庭', '演示成员', '1990-01', undefined, {
      account: {
        name: '示例活期',
        category: 'BANK_DEMAND',
        balanceCents: 1000000,
        balanceDate: ledger.today(),
      },
    })
  await useAppStore(pinia).reload()
}
start()
  .then(() => {
    onLedgerUpdate(() => {
      void useAppStore(pinia).reload()
    })
    window.addEventListener('focus', () => {
      void useAppStore(pinia).reload()
    })
    app.use(router)
    app.mount('#app')
  })
  .catch(() => {
    const root = document.getElementById('app')
    if (root) root.textContent = '无法打开本地数据库。请检查浏览器存储权限后刷新；现有数据未清除。'
  })
