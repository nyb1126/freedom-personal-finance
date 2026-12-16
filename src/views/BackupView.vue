<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAppStore } from '../stores/app'
import { backup, type Candidate } from '../services/backup.service'
import { summarizeAssets } from '../domain/assets'
const app = useAppStore(),
  router = useRouter()
const pass = ref(''),
  repeat = ref(''),
  restorePass = ref(''),
  file = ref<File | null>(null),
  candidate = ref<Candidate | null>(null),
  error = ref('')
function pick(e: Event) {
  file.value = (e.target as HTMLInputElement).files?.[0] ?? null
  candidate.value = null
}
function download(blob: Blob) {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a'),
    d = new Date(),
    pad = (n: number) => String(n).padStart(2, '0')
  a.href = url
  a.download =
    'Freedom-' +
    d.getFullYear() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    '-' +
    pad(d.getHours()) +
    pad(d.getMinutes()) +
    pad(d.getSeconds()) +
    '.freedom-backup.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
async function plain() {
  if (
    !window.confirm('未加密备份包含可直接读取的全部财务数据。继续？') ||
    !window.confirm('确认将明文备份保存到本机？')
  )
    return
  await app.run(async () => {
    download(await backup.exportPlain())
    await backup.exported()
    candidate.value = null
  }, '明文备份已交给浏览器保存')
}
async function exportFile() {
  error.value = ''
  if (pass.value !== repeat.value) {
    error.value = '两次密码不一致'
    return
  }
  if (!window.confirm('备份包含全部财务数据，请保存在安全位置。继续导出？')) return
  await app.run(async () => {
    download(await backup.exportEncrypted(pass.value))
    await backup.exported()
    pass.value = ''
    repeat.value = ''
    candidate.value = null
  }, '备份已交给浏览器保存，请妥善保管密码')
}
async function inspect() {
  error.value = ''
  candidate.value = null
  if (!file.value) {
    error.value = '请选择备份文件'
    return
  }
  const f = file.value
  await app.run(async () => {
    candidate.value = await backup.inspect(f, restorePass.value)
  }, '备份校验完成')
}
async function restore() {
  if (!candidate.value || !window.confirm('恢复将替换当前账本全部数据。已备份当前账本并确认替换？'))
    return
  const c = candidate.value
  if (await app.run(() => backup.restore(c), '恢复完成')) {
    candidate.value = null
    restorePass.value = ''
    await router.replace('/dashboard')
  }
}
</script>
<template>
  <div class="page-head">
    <div>
      <div class="eyebrow">DATA SAFETY</div>
      <h1>备份与恢复</h1>
    </div>
    <RouterLink :to="app.data?.household ? '/settings' : '/onboarding'" class="button"
      >返回</RouterLink
    >
  </div>
  <p class="hint">
    备份含全部财务记录。密码不会保存，遗失后无法找回。恢复会替换当前账本，不会合并设备数据。
  </p>
  <form v-if="app.data?.household" class="panel stack" @submit.prevent="exportFile">
    <h2>导出加密备份</h2>
    <label
      >备份密码（至少12字符）<input
        v-model="pass"
        type="password"
        autocomplete="new-password"
        required
    /></label>
    <label
      >确认密码<input v-model="repeat" type="password" autocomplete="new-password" required
    /></label>
    <button class="primary" :disabled="app.busy">生成加密备份</button>
  </form>
  <details v-if="app.data?.household" class="panel">
    <summary>导出未加密 JSON</summary>
    <p class="hint">文件可直接读取，仅在明确需要时使用。</p>
    <button class="danger" @click="plain">导出明文备份</button>
  </details>
  <form class="panel stack" @submit.prevent="inspect">
    <h2>校验备份并恢复</h2>
    <label
      >备份文件<input type="file" accept=".json,application/json" required @change="pick"
    /></label>
    <label
      >备份密码（明文备份可留空）<input
        v-model="restorePass"
        type="password"
        autocomplete="current-password"
        @input="candidate = null"
    /></label>
    <p v-if="error" class="error">{{ error }}</p>
    <button :disabled="app.busy">校验文件</button>
  </form>
  <section v-if="candidate" class="panel stack">
    <h2>恢复预览</h2>
    <p>
      {{ candidate.payload.tables.households[0].name }} · 导出于 {{ candidate.payload.exportedAt }}
    </p>
    <p>
      账户 {{ candidate.payload.tables.accounts.length }} 个 · 收支
      {{ candidate.payload.tables.cashflows.length }} 条 · 快照版本
      {{ candidate.payload.tables.snapshots.length }} 个
    </p>
    <p>
      当前净资产：{{
        app.money(
          summarizeAssets(candidate.payload.tables.accounts.filter((a) => a.active)).netWorthCents,
        )
      }}
    </p>
    <p class="hint">
      现有数据将被完整替换。请先导出当前账本；若导出或其他窗口修改了数据，需要重新校验。
    </p>
    <button class="danger" :disabled="app.busy" @click="restore">确认替换并恢复</button>
  </section>
</template>
