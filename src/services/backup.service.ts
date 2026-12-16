import { z } from 'zod'
import { FreedomDB, db, changed, conflict } from '../db/database'
import {
  tableNames,
  parseRow,
  checkOwner,
  checkAccount,
  checkFlow,
  type TableName,
  type Row,
} from '../db/schema'
import { categories } from '../domain/assets'
import { project } from '../domain/projection'
type Tables = { [K in TableName]: Row<K>[] }
export interface Payload {
  format: 'freedom-data'
  schemaVersion: 1
  appVersion: string
  exportedAt: string
  householdId: string
  tables: Tables
}
export interface Candidate {
  payload: Payload
  expectedRevision: unknown
}
const aad = 'freedom-backup:v1:PBKDF2-SHA256:600000:AES-256-GCM:128'
const enc = new TextEncoder()
const limit = 140 * 1024 * 1024
function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value !== null && typeof value === 'object')
    return (
      '{' +
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => JSON.stringify(k) + ':' + canonical(v))
        .join(',') +
      '}'
    )
  return JSON.stringify(value) ?? 'null'
}
async function checksum(value: unknown) {
  return b64(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(canonical(value)))))
}
const envelope = z.object({
  format: z.literal('freedom-backup'),
  envelopeVersion: z.literal(1),
  encrypted: z.literal(true),
  kdf: z.object({
    name: z.literal('PBKDF2'),
    hash: z.literal('SHA-256'),
    iterations: z.literal(600000),
    saltB64: z.string().max(32),
  }),
  cipher: z.object({
    name: z.literal('AES-GCM'),
    ivB64: z.string().max(24),
    tagLength: z.literal(128),
  }),
  ciphertextB64: z.string().max(limit),
})
function b64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 8192)
    s += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(s)
}
function bytes(s: string): Uint8Array<ArrayBuffer> {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(s))
    throw new Error('编码无效')
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
}
async function key(password: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}
function unique(values: string[], label: string) {
  if (new Set(values).size !== values.length) throw new Error(label + ' 存在重复')
}
export function validatePayload(raw: unknown, today: string): Payload {
  const top = z
    .object({
      format: z.literal('freedom-data'),
      schemaVersion: z.literal(1),
      appVersion: z.string(),
      exportedAt: z.string().datetime(),
      householdId: z.string().uuid(),
      tables: z.record(z.array(z.unknown())),
    })
    .parse(raw)
  const tables = Object.fromEntries(
    tableNames.map((t) => {
      if (!Array.isArray(top.tables[t])) throw new Error('备份缺少数据表')
      const rows = top.tables[t].map((r) => parseRow(t, r))
      unique(
        rows.map((r) => r.id),
        t,
      )
      if (rows.some((r) => r.householdId !== top.householdId)) throw new Error('账本引用不一致')
      return [t, rows]
    }),
  ) as unknown as Tables
  if (tables.households.length !== 1 || tables.households[0].id !== top.householdId)
    throw new Error('家庭账本无效')
  const h = tables.households[0],
    members = tables.members
  if (
    !members.some((m) => m.id === h.referenceMemberId && m.role === 'SELF' && m.active) ||
    members.filter((m) => m.role === 'SELF').length !== 1
  )
    throw new Error('参考成员无效')
  for (const a of tables.accounts) checkAccount(a, members, today)
  const accountIds = new Set(tables.accounts.map((a) => a.id)),
    snapIds = new Set(tables.snapshots.map((s) => s.id)),
    heads = new Map(tables.snapshotHeads.map((h) => [h.id, h]))
  unique(
    tables.snapshotHeads.map((h) => h.month),
    '快照月份',
  )
  unique(
    tables.snapshots.map((s) => s.headId + ':' + s.revision),
    '快照版本',
  )
  unique(
    tables.snapshotItems.map((s) => s.snapshotId + ':' + s.accountId),
    '快照账户',
  )
  for (const s of tables.snapshots) {
    const head = heads.get(s.headId)
    if (
      !head ||
      head.month !== s.month ||
      s.revision > head.activeRevision ||
      s.expectedAccountIds.some((id) => !accountIds.has(id))
    )
      throw new Error('快照版本无效')
    unique(s.expectedAccountIds, '快照账户')
  }
  for (const head of heads.values())
    if (!tables.snapshots.some((s) => s.headId === head.id && s.revision === head.activeRevision))
      throw new Error('快照指针无效')
  for (const i of tables.snapshotItems) {
    checkOwner(i, members)
    if (
      !snapIds.has(i.snapshotId) ||
      !accountIds.has(i.accountId) ||
      !categories[i.category as keyof typeof categories] ||
      categories[i.category as keyof typeof categories][1] !== i.kind ||
      (i.kind === 'LIABILITY' && i.retirementEligible)
    )
      throw new Error('快照明细无效')
  }
  for (const s of tables.snapshots)
    if (s.state === 'FINAL') {
      const items = tables.snapshotItems.filter((i) => i.snapshotId === s.id)
      if (
        items.length !== s.expectedAccountIds.length ||
        items.some((i) => !i.confirmed || !s.expectedAccountIds.includes(i.accountId))
      )
        throw new Error('正式快照不完整')
    }
  for (const f of tables.cashflows) {
    checkFlow(f, members, today)
    if ([f.fromAccountId, f.toAccountId].some((id) => id && !accountIds.has(id)))
      throw new Error('收支账户引用无效')
  }
  unique(
    tables.cashflows.flatMap((f) => (f.importKey ? [f.importKey] : [])),
    '导入键',
  )
  unique(
    tables.categories.map((c) => c.kind + ':' + c.code),
    '分类',
  )
  unique(
    tables.monthClosings.map((c) => c.month),
    '收支月份',
  )
  unique(
    tables.settings.map((c) => c.key),
    '设置',
  )
  unique(
    tables.attributions.map((c) => c.month),
    '归因月份',
  )
  const plans = new Set(tables.plans.map((p) => p.id))
  for (const r of [...tables.planIncomeStreams, ...tables.planEvents, ...tables.planShocks])
    if (!plans.has(r.planId)) throw new Error('方案引用无效')
  for (const s of tables.planIncomeStreams)
    if (s.memberId && !members.some((m) => m.id === s.memberId)) throw new Error('收入成员无效')
  for (const p of tables.plans) {
    const m = members.find((m) => m.id === p.referenceMemberId)
    if (!m) throw new Error('方案成员无效')
    project({
      ...p,
      referenceBirthMonth: m.birthMonth,
      incomeStreams: tables.planIncomeStreams.filter((s) => s.planId === p.id),
      events: tables.planEvents.filter((s) => s.planId === p.id),
      shocks: tables.planShocks.filter((s) => s.planId === p.id),
    })
  }
  const goals = new Set(tables.goals.map((g) => g.id))
  for (const a of tables.goalAllocations)
    if (!goals.has(a.goalId) || (a.accountId && !accountIds.has(a.accountId)))
      throw new Error('目标引用无效')
  const settingKeys = [
    'theme',
    'hideAmounts',
    'defaultPlanId',
    'lastExportAt',
    'lastVerifiedRestoreAt',
    'dataRevision',
    'backupReminderDays',
    'currency',
    'locale',
  ]
  for (const s of tables.settings) {
    if (!settingKeys.includes(s.key)) throw new Error('未知设置')
    const validators: Record<string, z.ZodTypeAny> = {
      theme: z.enum(['SYSTEM', 'LIGHT', 'DARK']),
      hideAmounts: z.boolean(),
      defaultPlanId: z.string().uuid().nullable(),
      lastExportAt: z.string().datetime().nullable(),
      lastVerifiedRestoreAt: z.string().datetime().nullable(),
      dataRevision: z.string().uuid(),
      backupReminderDays: z.number().int().positive(),
      currency: z.literal('CNY'),
      locale: z.literal('zh-CN'),
    }
    validators[s.key].parse(s.value)
    if (s.key === 'defaultPlanId' && s.value !== null && !plans.has(String(s.value)))
      throw new Error('默认方案无效')
  }
  if (!tables.settings.some((s) => s.key === 'dataRevision')) throw new Error('缺少版本标记')
  return { ...top, tables }
}
export class BackupService {
  constructor(
    private db: FreedomDB,
    private today: () => string,
  ) {}
  private async payload() {
    return this.db.transaction(
      'r',
      tableNames.map((t) => this.db.table(t)),
      async () => {
        const h = (await this.db.all('households'))[0]
        if (!h) throw new Error('账本不存在')
        const tables = Object.fromEntries(
          await Promise.all(tableNames.map(async (t) => [t, await this.db.all(t)])),
        ) as Tables
        return {
          format: 'freedom-data',
          schemaVersion: 1,
          appVersion: '1.0.0',
          exportedAt: new Date().toISOString(),
          householdId: h.id,
          tables,
        } satisfies Payload
      },
    )
  }
  async exportPlain() {
    const payload = await this.payload()
    if (enc.encode(JSON.stringify(payload)).length > 100 * 1024 * 1024)
      throw new Error('备份超过大小限制')
    return new Blob(
      [
        JSON.stringify({
          format: 'freedom-backup',
          envelopeVersion: 1,
          encrypted: false,
          payload,
          sha256B64: await checksum(payload),
        }),
      ],
      { type: 'application/json' },
    )
  }
  async exportEncrypted(password: string) {
    if ([...password].length < 12) throw new Error('密码至少 12 个字符')
    const payload = await this.payload()
    const plain = enc.encode(JSON.stringify(payload))
    if (plain.length > 100 * 1024 * 1024) throw new Error('备份超过大小限制')
    const salt = crypto.getRandomValues(new Uint8Array(16)),
      iv = crypto.getRandomValues(new Uint8Array(12))
    const k = await key(password, salt)
    const cipher = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: enc.encode(aad), tagLength: 128 },
      k,
      plain,
    )
    return new Blob(
      [
        JSON.stringify({
          format: 'freedom-backup',
          envelopeVersion: 1,
          encrypted: true,
          kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, saltB64: b64(salt) },
          cipher: { name: 'AES-GCM', ivB64: b64(iv), tagLength: 128 },
          ciphertextB64: b64(new Uint8Array(cipher)),
        }),
      ],
      { type: 'application/json' },
    )
  }
  async inspect(file: Blob, password: string): Promise<Candidate> {
    if (file.size > limit) throw new Error('文件超过大小限制')
    let raw: unknown
    try {
      raw = JSON.parse(await file.text()) as unknown
    } catch {
      throw new Error('备份文件格式无效')
    }
    const plainEnvelope = z
      .object({
        format: z.literal('freedom-backup'),
        envelopeVersion: z.literal(1),
        encrypted: z.literal(false),
        payload: z.unknown(),
        sha256B64: z.string().max(64),
      })
      .safeParse(raw)
    if (plainEnvelope.success) {
      if ((await checksum(plainEnvelope.data.payload)) !== plainEnvelope.data.sha256B64)
        throw new Error('备份校验失败')
      return {
        payload: validatePayload(plainEnvelope.data.payload, this.today()),
        expectedRevision: await this.revision(),
      }
    }
    let plain: ArrayBuffer
    try {
      const e = envelope.parse(raw)
      const salt = bytes(e.kdf.saltB64),
        iv = bytes(e.cipher.ivB64),
        cipher = bytes(e.ciphertextB64)
      if (
        salt.length !== 16 ||
        iv.length !== 12 ||
        cipher.length < 16 ||
        cipher.length > 100 * 1024 * 1024 + 16
      )
        throw new Error()
      plain = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv, additionalData: enc.encode(aad), tagLength: 128 },
        await key(password, salt),
        cipher,
      )
    } catch {
      throw new Error('密码错误或文件损坏，或备份版本不受支持')
    }
    const payload = validatePayload(
      JSON.parse(new TextDecoder().decode(plain)) as unknown,
      this.today(),
    )
    return { payload, expectedRevision: await this.revision() }
  }
  async revision() {
    return (await this.db.all('settings')).find((s) => s.key === 'dataRevision')?.value ?? null
  }
  async restore(candidate: Candidate) {
    const payload = validatePayload(candidate.payload, this.today())
    await this.db.write(async () => {
      if ((await this.revision()) !== candidate.expectedRevision) conflict()
      for (const t of tableNames) await this.db.table(t).clear()
      for (const t of tableNames)
        if (payload.tables[t].length) await this.db.table(t).bulkAdd(payload.tables[t])
      const s = (await this.db.all('settings')).find((s) => s.key === 'lastVerifiedRestoreAt')
      if (s) await this.db.put('settings', changed({ ...s, value: new Date().toISOString() }))
      for (const t of tableNames)
        if ((await this.db.table(t).count()) !== payload.tables[t].length)
          throw new Error('恢复数量校验失败')
    })
  }
  async exported() {
    await this.db.write(async () => {
      const s = (await this.db.all('settings')).find((s) => s.key === 'lastExportAt')
      if (s) await this.db.put('settings', changed({ ...s, value: new Date().toISOString() }))
    })
  }
  async clear(expectedRevision: unknown) {
    await this.db.write(async () => {
      if ((await this.revision()) !== expectedRevision) conflict()
      for (const t of tableNames) await this.db.table(t).clear()
    })
  }
}
export const backup = new BackupService(db, () => {
  const d = new Date()
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  )
})
