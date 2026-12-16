import { computed, ref } from 'vue'
import { useAppStore } from '../stores/app'
import { ledger } from '../services/ledger.service'
import { demoMode } from '../db/database'
import { reminders } from '../domain/reminders'
export function useReminders() {
  const app = useAppStore(),
    key = demoMode ? 'freedom-demo-dismissed' : 'freedom-prod-dismissed'
  let saved: string[] = []
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (Array.isArray(raw)) saved = raw.filter((x): x is string => typeof x === 'string')
  } catch {
    /* 存储不可用时仅在本次会话消除 */
  }
  const dismissed = ref(saved)
  const list = computed(() => {
    const d = app.data
    if (!d?.household) return []
    const today = ledger.today(),
      last = d.settings.find((s) => s.key === 'lastExportAt')?.value,
      days = d.settings.find((s) => s.key === 'backupReminderDays')?.value
    const closed = d.snapshotHeads.some(
      (h) =>
        h.month === today.slice(0, 7) &&
        !h.deleted &&
        d.snapshots.some(
          (s) => s.headId === h.id && s.revision === h.activeRevision && s.state === 'FINAL',
        ),
    )
    return reminders(
      d.accounts,
      today,
      typeof last === 'string' ? last : null,
      typeof days === 'number' ? days : 30,
      closed,
    ).filter((r) => !dismissed.value.includes(r.key))
  })
  function dismiss(id: string) {
    dismissed.value = [...dismissed.value, id].slice(-500)
    try {
      localStorage.setItem(key, JSON.stringify(dismissed.value))
    } catch {
      /* 本次会话仍生效 */
    }
  }
  return { list, dismiss }
}
