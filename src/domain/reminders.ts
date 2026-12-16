import { validDate } from './calendar'
export function dayDistance(from: string, to: string) {
  if (!validDate(from) || !validDate(to)) throw new Error('日期无效')
  const ordinal = (d: string) => {
    const [y, m, n] = d.split('-').map(Number)
    const date = new Date(0)
    date.setUTCFullYear(y, m - 1, n)
    date.setUTCHours(0, 0, 0, 0)
    return date.getTime() / 86400000
  }
  return ordinal(to) - ordinal(from)
}
export interface Reminder {
  key: string
  title: string
  path: string
}
export function reminders(
  accounts: {
    id: string
    name: string
    active: boolean
    maturityDate: string | null
    category: string
  }[],
  today: string,
  lastExport: string | null,
  backupDays: number,
  closed: boolean,
): Reminder[] {
  const result: Reminder[] = []
  for (const a of accounts) {
    if (!a.active || !a.maturityDate || !['BANK_TERM', 'WEALTH'].includes(a.category)) continue
    const days = dayDistance(today, a.maturityDate)
    if (days <= 30)
      result.push({
        key:
          'maturity:' +
          a.id +
          ':' +
          a.maturityDate +
          ':' +
          (days < 0 ? 'past' : days <= 7 ? 'week' : 'month'),
        title:
          a.name +
          ' · ' +
          (days < 0 ? '已到期' : days === 0 ? '今日到期' : days <= 7 ? '7天内到期' : '30天内到期'),
        path: '/assets/' + a.id,
      })
  }
  const date = lastExport?.slice(0, 10)
  if (!date || dayDistance(date, today) > backupDays)
    result.push({
      key: 'backup:' + (date ?? 'never'),
      title: '请备份账本',
      path: '/settings/backup',
    })
  if (!closed)
    result.push({
      key: 'close:' + today.slice(0, 7),
      title: '本月尚未保存正式快照',
      path: '/snapshots/' + today.slice(0, 7),
    })
  return result
}
