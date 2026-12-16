<script setup lang="ts">
import { ref, computed, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAppStore } from '../stores/app'
import { ledger } from '../services/ledger.service'
import { backup } from '../services/backup.service'
import { meta } from '../db/database'
import { type Member } from '../db/schema'
import { installEvent, install, offlineReady } from '../pwa/install'
import { useUnsaved } from '../composables/unsaved'
const app = useAppStore(),
  router = useRouter(),
  d = app.data!,
  house = d.household!
const form = reactive({ name: house.name, members: d.members.map((m) => ({ ...m })) as Member[] })
const { reset } = useUnsaved(() => form)
const storage = ref('尚未查询'),
  persist = ref(''),
  clearText = ref(''),
  showClear = ref(false)
const last = computed(() => app.data?.settings.find((s) => s.key === 'lastExportAt')?.value)
async function storageInfo() {
  if (!navigator.storage?.estimate) {
    storage.value = '浏览器不支持容量检测'
    return
  }
  try {
    const s = await navigator.storage.estimate()
    storage.value =
      '已用 ' +
      ((s.usage ?? 0) / 1024 / 1024).toFixed(1) +
      ' MB / 配额约 ' +
      ((s.quota ?? 0) / 1024 / 1024).toFixed(0) +
      ' MB'
    if (navigator.storage.persisted)
      persist.value = (await navigator.storage.persisted()) ? '已持久化' : '尚未持久化'
  } catch {
    storage.value = '无法查询存储容量，请定期备份'
  }
}
onMounted(() => {
  void storageInfo()
})
async function requestPersist() {
  if (!navigator.storage?.persist) {
    app.toast('浏览器不支持持久化申请')
    return
  }
  try {
    const ok = await navigator.storage.persist()
    app.toast(ok ? '已获得持久化存储' : '未获得持久化，请定期备份')
    await storageInfo()
  } catch {
    app.toast('无法申请持久化，请定期备份')
  }
}
function addPartner() {
  form.members.push({ ...meta(house.id), name: '', birthMonth: '', role: 'PARTNER', active: true })
}
async function save() {
  if (await app.run(() => ledger.updateHousehold({ ...house, name: form.name }, form.members))) {
    reset()
    await router.push('/dashboard')
  }
}
async function clear() {
  if (clearText.value !== '清空账本') return
  if (window.confirm('此操作将永久清除本机真实账本。确定继续？')) {
    if (await app.run(async () => backup.clear(await backup.revision()), '账本已清空')) {
      reset()
      await router.replace('/onboarding')
    }
  }
}
async function theme(e: Event) {
  await app.run(() => ledger.setting('theme', (e.target as HTMLSelectElement).value), '主题已更新')
}
function cancelClear() {
  showClear.value = false
  clearText.value = ''
}
</script>
<template>
  <div class="page-head">
    <div>
      <div class="eyebrow">SETTINGS</div>
      <h1>我的账本</h1>
      <div class="muted small">家庭资料、数据与应用设置</div>
    </div>
  </div>
  <section class="panel">
    <h2>数据与工具</h2>
    <div class="quick">
      <RouterLink to="/settings/backup">加密备份与恢复 →</RouterLink
      ><RouterLink to="/snapshots">月末快照 →</RouterLink>
      <RouterLink to="/reports">年度报告 →</RouterLink
      ><RouterLink to="/goals">储蓄目标 →</RouterLink
      ><RouterLink to="/settings/import">Excel 导入 →</RouterLink>
    </div>
  </section>
  <section class="panel">
    <h2>演示账本</h2>
    <p class="muted">在独立数据库中体验示例数据。</p>
    <a class="button" href="?demo=1#/dashboard" target="_blank" rel="noopener">打开演示账本</a>
  </section>
  <form class="panel stack" @submit.prevent="save">
    <h2>家庭资料</h2>
    <label>家庭名称<input v-model.trim="form.name" required maxlength="60" /></label>
    <div v-for="m in form.members" :key="m.id" class="form-grid">
      <label
        >{{ m.role === 'SELF' ? '本人昵称' : '成员昵称'
        }}<input v-model.trim="m.name" maxlength="60" required
      /></label>
      <label
        >出生年月<input
          v-model="m.birthMonth"
          type="month"
          :max="ledger.today().slice(0, 7)"
          required
      /></label>
      <label v-if="m.role !== 'SELF'" class="check"
        ><input v-model="m.active" type="checkbox" /> 启用成员</label
      >
    </div>
    <div class="actions">
      <button
        v-if="!form.members.some((m) => m.role === 'PARTNER')"
        type="button"
        @click="addPartner"
      >
        添加配偶</button
      ><button class="primary" :disabled="app.busy">保存资料</button>
    </div>
  </form>
  <section class="panel stack">
    <h2>显示与存储</h2>
    <label
      >主题<select :value="app.theme" @change="theme">
        <option value="SYSTEM">跟随系统</option>
        <option value="LIGHT">浅色</option>
        <option value="DARK">深色</option>
      </select></label
    >
    <label class="check"
      ><input
        :checked="app.hidden"
        type="checkbox"
        @change="app.run(() => ledger.setting('hideAmounts', !app.hidden))"
      />
      隐藏金额</label
    >
    <p class="muted small">{{ storage }} · {{ persist }}</p>
    <button @click="requestPersist">申请持久化存储</button>
    <p class="hint">
      数据保存在当前浏览器的 IndexedDB，未做应用级静态加密。清除站点数据可能导致丢失。上次备份：{{
        typeof last === 'string' ? last : '尚未备份'
      }}。
    </p>
  </section>
  <section class="panel stack">
    <h2>安装 Freedom</h2>
    <button v-if="installEvent" @click="install">安装应用</button>
    <p class="muted">
      Edge 或 Chrome 使用地址栏的安装入口；iPhone Safari 使用分享 →
      添加到主屏幕。首次联网加载并等待离线资源就绪。
    </p>
    <span class="tag">{{ offlineReady ? '可以离线使用' : '离线资源尚未就绪' }}</span><span
      class="small muted"
      >版本 1.0.0</span
    >
  </section>
  <section class="panel stack">
    <h2>清空账本</h2>
    <RouterLink to="/settings/backup">先导出加密备份 →</RouterLink>
    <button v-if="!showClear" class="danger" @click="showClear = true">清空本机账本</button>
    <template v-else
      ><label>输入“清空账本”以继续<input v-model="clearText" /></label>
      <div class="actions">
        <button class="danger" :disabled="clearText !== '清空账本'" @click="clear">永久清空</button
        ><button @click="cancelClear">取消</button>
      </div></template
    >
  </section>
</template>
