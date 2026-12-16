import { onMounted, onUnmounted, ref } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
const forms = new Set<() => boolean>()
export function hasUnsaved() {
  return [...forms].some((f) => f())
}
export function useUnsaved(get: () => unknown) {
  const initial = ref(JSON.stringify(get()))
  const dirty = () => JSON.stringify(get()) !== initial.value
  function reset() {
    initial.value = JSON.stringify(get())
  }
  function before(e: BeforeUnloadEvent) {
    if (dirty()) {
      e.preventDefault()
      e.returnValue = ''
    }
  }
  const guard = () => !dirty() || window.confirm('有未保存的修改，确定离开？')
  onBeforeRouteLeave(guard)
  onBeforeRouteUpdate(guard)
  onMounted(() => {
    window.addEventListener('beforeunload', before)
    forms.add(dirty)
  })
  onUnmounted(() => {
    window.removeEventListener('beforeunload', before)
    forms.delete(dirty)
  })
  return { reset, dirty }
}
