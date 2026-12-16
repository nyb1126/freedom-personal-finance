<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAppStore } from './stores/app'
import { ledger } from './services/ledger.service'
import AppIcon from './components/AppIcon.vue'
import { demoMode } from './db/database'
import { hasUnsaved } from './composables/unsaved'
import { offlineReady } from './pwa/install'
const app = useAppStore(),
  route = useRoute()
const nav = [
  { path: '/dashboard', label: '首页', icon: 'home' },
  { path: '/assets', label: '资产', icon: 'assets' },
  { path: '/cashflow', label: '收支', icon: 'flow' },
  { path: '/planning', label: '规划', icon: 'plan' },
  { path: '/settings', label: '我的', icon: 'settings' },
]
const onboarding = computed(() => !app.data?.household)
const updateReady = ref(false)
let registration: ServiceWorkerRegistration | undefined
let requestedUpdate = false
let hadController = false
let activatedElsewhere = false
function controllerChanged() {
  if (requestedUpdate) {
    window.location.reload()
    return
  }
  if (hadController) {
    activatedElsewhere = true
    updateReady.value = true
  }
  hadController = true
}
onMounted(() => {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  hadController = Boolean(navigator.serviceWorker.controller)
  navigator.serviceWorker.addEventListener('controllerchange', controllerChanged)
  void navigator.serviceWorker
    .register(import.meta.env.BASE_URL + 'sw.js', {
      scope: import.meta.env.BASE_URL,
      updateViaCache: 'none',
    })
    .then((reg) => {
      registration = reg
      if (reg.waiting && navigator.serviceWorker.controller) updateReady.value = true
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller)
            updateReady.value = true
        })
      })
    })
    .catch(() => {
      app.toast('离线资源注册失败，请检查浏览器设置')
    })
  void navigator.serviceWorker.ready.then(() => {
    offlineReady.value = true
  })
})
onUnmounted(() => {
  if ('serviceWorker' in navigator)
    navigator.serviceWorker.removeEventListener('controllerchange', controllerChanged)
})
function applyUpdate() {
  if (hasUnsaved()) {
    app.toast('请先保存或放弃未保存的表单')
    return
  }
  if (!window.confirm('更新会重新加载应用。建议先备份，确定更新？')) return
  if (registration?.waiting) {
    requestedUpdate = true
    registration.waiting.postMessage({ type: 'SKIP_WAITING' })
  } else if (activatedElsewhere) {
    window.location.reload()
  }
}
watch(
  () => app.theme,
  (t) => {
    document.documentElement.dataset.theme = t
  },
  { immediate: true },
)
async function privacy() {
  await app.run(
    () => ledger.setting('hideAmounts', !app.hidden),
    app.hidden ? '金额已显示' : '金额已隐藏',
  )
}
function active(path: string) {
  return (
    route.path.startsWith(path) ||
    (path === '/assets' && route.path.startsWith('/snapshots')) ||
    (path === '/settings' && ['/reports', '/goals'].some((p) => route.path.startsWith(p)))
  )
}
</script>
<template>
  <div class="shell" :class="{ onboarding }">
    <aside v-if="!onboarding" class="sidebar">
      <RouterLink to="/dashboard" class="brand"
        ><span class="brand-mark"><AppIcon name="logo" :size="27" /></span
        ><span><strong>Freedom</strong><small>自由人生</small></span></RouterLink
      >
      <div class="side-caption">个人财务工作台</div>
      <nav class="side-nav">
        <RouterLink
          v-for="n in nav"
          :key="n.path"
          :to="n.path"
          :class="{ selected: active(n.path) }"
          ><AppIcon :name="n.icon" />{{ n.label }}</RouterLink
        >
      </nav>
      <div class="side-foot">
        <AppIcon name="shield" :size="20" /><span
          >数据仅保存在本机<small>本地优先 · 离线可用</small></span
        >
      </div>
    </aside>
    <main class="main">
      <div v-if="demoMode" class="banner">
        独立演示账本 · 示例数据 <a :href="'?' + '#/dashboard'">返回真实账本</a>
      </div>
      <header v-if="!onboarding" class="topbar">
        <div class="top-title">
          <span class="mobile-brand">Freedom</span
          ><span>{{ app.data?.household?.name ?? '自由人生' }}</span>
        </div>
        <div class="top-actions">
          <button
            class="quiet"
            :aria-label="app.hidden ? '显示金额' : '隐藏金额'"
            :disabled="app.busy"
            @click="privacy"
          >
            <AppIcon name="eye" :size="18" /><span>{{ app.hidden ? '显示金额' : '隐藏金额' }}</span>
          </button>
        </div>
      </header>
      <div v-if="updateReady" class="banner">
        新版本已就绪 <button @click="applyUpdate">更新应用</button>
      </div>
      <div v-if="app.error" class="error global-error" role="alert">
        {{ app.error }} <button class="quiet" @click="app.error = ''">关闭</button>
      </div>
      <div class="content"><RouterView :key="route.path" /></div>
    </main>
    <nav v-if="!onboarding" class="bottom-nav">
      <RouterLink v-for="n in nav" :key="n.path" :to="n.path" :class="{ selected: active(n.path) }"
        ><AppIcon :name="n.icon" :size="21" /><span>{{ n.label }}</span></RouterLink
      >
    </nav>
    <div v-if="app.notice" class="toast" role="status">{{ app.notice }}</div>
    <span v-if="offlineReady" class="sr-only" role="status">离线资源已就绪</span>
  </div>
</template>
