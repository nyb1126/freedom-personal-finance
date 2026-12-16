import Dexie from 'dexie'
import { stores, tableNames, type TableName, type Row, parseRow } from './schema'
export const demoMode =
  typeof location !== 'undefined' && new URLSearchParams(location.search).get('demo') === '1'
const testId =
  import.meta.env.MODE === 'test' && typeof location !== 'undefined'
    ? new URLSearchParams(location.search).get('testDb')
    : null
const channel =
  typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel(demoMode ? 'freedom-demo-updates' : 'freedom-prod-updates')
    : null
export function onLedgerUpdate(fn: () => void) {
  if (channel) channel.addEventListener('message', fn)
  return () => channel?.removeEventListener('message', fn)
}
export class FreedomDB extends Dexie {
  constructor(name = 'freedom-prod') {
    super(name)
    this.version(1).stores(stores)
  }
  t<K extends TableName>(name: K) {
    return this.table<Row<K>, string>(name)
  }
  async put<K extends TableName>(name: K, row: Row<K>) {
    return this.t(name).put(parseRow(name, row))
  }
  async add<K extends TableName>(name: K, row: Row<K>) {
    return this.t(name).add(parseRow(name, row))
  }
  async all<K extends TableName>(name: K) {
    return this.t(name).toArray()
  }
  async write<T>(fn: () => Promise<T>): Promise<T> {
    const result = await this.transaction(
      'rw',
      tableNames.map((n) => this.table(n)),
      async () => {
        const result = await fn()
        const settings = await this.all('settings')
        const rev = settings.find((s) => s.key === 'dataRevision')
        if (rev) {
          await this.put('settings', {
            ...rev,
            value: crypto.randomUUID(),
            updatedAt: new Date().toISOString(),
          })
        }
        return result
      },
    )
    channel?.postMessage('changed')
    return result
  }
}
export const db = new FreedomDB(
  testId && /^[a-f0-9-]{36}$/.test(testId)
    ? 'freedom-test-' + testId
    : demoMode
      ? 'freedom-demo'
      : 'freedom-prod',
)
export function meta(householdId: string) {
  const now = new Date().toISOString()
  return { id: crypto.randomUUID(), householdId, createdAt: now, updatedAt: now }
}
export function changed<T extends { updatedAt: string }>(r: T): T {
  return {
    ...r,
    updatedAt: new Date(Math.max(Date.now(), Date.parse(r.updatedAt) + 1)).toISOString(),
  }
}
export function conflict() {
  throw new Error('数据已被其他窗口修改，请重新加载后再保存')
}
export function requireVersion(
  current: { updatedAt: string } | undefined,
  expected: string | undefined,
) {
  if (!current || current.updatedAt !== expected) conflict()
}
