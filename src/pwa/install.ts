interface InstallEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
import { shallowRef, ref } from 'vue'
export const offlineReady = ref(false)
export const installEvent = shallowRef<InstallEvent | null>(null)
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  installEvent.value = e as InstallEvent
})
window.addEventListener('appinstalled', () => {
  installEvent.value = null
})
export async function install() {
  const e = installEvent.value
  if (e) {
    await e.prompt()
    await e.userChoice
    installEvent.value = null
  }
}
