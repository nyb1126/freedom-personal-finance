import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, it, expect } from 'vitest'
import { FreedomDB, meta } from '../../src/db/database'
import { LedgerService } from '../../src/services/ledger.service'
import { BackupService, validatePayload } from '../../src/services/backup.service'
import { type Account, type Cashflow } from '../../src/db/schema'
import { PlanService, newPlan } from '../../src/services/plan.service'
let db: FreedomDB, ledger: LedgerService, backup: BackupService, hid: string, member: string
const today = () => '2026-03-31'
beforeEach(async () => {
  db = new FreedomDB('freedom-test-' + crypto.randomUUID())
  ledger = new LedgerService(db, today)
  backup = new BackupService(db, today)
  const h = await ledger.init('测试家庭', '本人', '1996-01', {
    name: '配偶',
    birthMonth: '1997-02',
  })
  hid = h.id
  member = h.referenceMemberId
})
afterEach(async () => {
  await db.delete()
})
function account(): Account {
  return {
    ...meta(hid),
    name: '测试账户',
    kind: 'ASSET',
    category: 'BANK_DEMAND',
    ownerType: 'MEMBER',
    ownerMemberId: member,
    institution: null,
    balanceCents: 100000,
    balanceDate: '2026-03-01',
    openedOn: '2026-01-01',
    closedOn: null,
    active: true,
    retirementEligible: true,
    liquidity: 'IMMEDIATE',
    principalCents: null,
    annualRateBps: null,
    maturityDate: null,
    note: null,
  }
}
function flow(): Cashflow {
  return {
    ...meta(hid),
    date: '2026-02-15',
    month: '2026-02',
    kind: 'INCOME',
    categoryCode: 'SALARY',
    ownerType: 'MEMBER',
    ownerMemberId: member,
    amountCents: 20000,
    note: null,
    source: 'MANUAL',
    fromAccountId: null,
    toAccountId: null,
    summary: true,
  }
}
describe('账本事务', () => {
  it('验证账户并保留余额，拒绝非零停用及过期修改', async () => {
    const a = await ledger.saveAccount(account())
    await expect(ledger.closeAccount(a.id, a.updatedAt)).rejects.toThrow()
    await ledger.saveAccount({ ...a, balanceCents: 0 }, a.updatedAt)
    await expect(ledger.saveAccount(a, a.updatedAt)).rejects.toThrow('其他窗口')
    expect((await db.t('accounts').get(a.id))?.balanceCents).toBe(0)
    await expect(ledger.saveAccount({ ...account(), balanceCents: -1 })).rejects.toThrow()
    await expect(ledger.saveAccount({ ...account(), balanceDate: '2026-04-01' })).rejects.toThrow()
  })
  it('历史属性独立、缺项拒绝、修订保留并检测冲突', async () => {
    const a = await ledger.saveAccount(account())
    const item = { accountId: a.id, balanceCents: 90000, confirmed: true }
    await expect(ledger.snapshot('2026-02', [], 'FINAL', 0, null)).rejects.toThrow()
    const first = await ledger.snapshot('2026-02', [item], 'FINAL', 0, null)
    const updated = await ledger.saveAccount(
      {
        ...a,
        name: '修改后的账户名',
        balanceCents: 120000,
        ownerType: 'HOUSEHOLD',
        ownerMemberId: null,
      },
      a.updatedAt,
    )
    const old = (await db.all('snapshotItems')).find((i) => i.snapshotId === first.id)!
    expect(old.balanceCents).toBe(90000)
    expect(old.nameAtSnapshot).toBe('测试账户')
    expect(old.ownerMemberId).toBe(member)
    expect((await db.t('accounts').get(updated.id))?.balanceCents).toBe(120000)
    const history = await ledger.accountHistory(a.id)
    expect(history).toHaveLength(1)
    expect(history[0]).toMatchObject({
      nameAtSnapshot: '测试账户',
      balanceCents: 90000,
      ownerMemberId: member,
      currentRevision: true,
      deleted: false,
    })
    await expect(ledger.deleteAccount(a.id, updated.updatedAt)).rejects.toThrow()
    await expect(ledger.snapshot('2026-02', [item], 'FINAL', 1, null)).rejects.toThrow()
    await ledger.snapshot('2026-02', [item], 'FINAL', 1, '核对修订')
    await expect(ledger.snapshot('2026-02', [item], 'FINAL', 1, '并发修改')).rejects.toThrow(
      '其他窗口',
    )
    expect(await db.all('snapshots')).toHaveLength(2)
  })
  it('没有任何关联的账户可安全永久删除', async () => {
    const a = await ledger.saveAccount(account())
    await ledger.deleteAccount(a.id, a.updatedAt)
    expect(await db.t('accounts').get(a.id)).toBeUndefined()
  })
  it('快照失败回滚且预览不回写', async () => {
    const a = await ledger.saveAccount(account()),
      b = await ledger.saveAccount({ ...account(), name: '第二账户' })
    await expect(
      ledger.snapshot(
        '2026-02',
        [
          { accountId: a.id, balanceCents: 123, confirmed: true },
          { accountId: b.id, balanceCents: -1, confirmed: true },
        ],
        'FINAL',
        0,
        null,
      ),
    ).rejects.toThrow()
    expect(await db.all('snapshotItems')).toHaveLength(0)
    expect(await db.all('snapshotHeads')).toHaveLength(0)
    await expect(
      ledger.snapshot(
        '2026-03',
        [
          { accountId: a.id, balanceCents: 1, confirmed: true },
          { accountId: b.id, balanceCents: 1, confirmed: true },
        ],
        'FINAL',
        0,
        null,
      ),
    ).resolves.toBeTruthy()
    expect((await db.t('accounts').get(a.id))?.balanceCents).toBe(100000)
  })
  it('未到月末仅可预览，并发正式修订只允许一个成功', async () => {
    const a = await ledger.saveAccount(account()),
      item = { accountId: a.id, balanceCents: 100, confirmed: true }
    const early = new LedgerService(db, () => '2026-03-15')
    await expect(early.snapshot('2026-03', [item], 'FINAL', 0, null)).rejects.toThrow()
    const preview = await early.snapshot('2026-03', [item], 'PREVIEW', 0, null)
    expect(preview.state).toBe('PREVIEW')
    const writes = await Promise.allSettled([
      ledger.snapshot('2026-03', [item], 'FINAL', 1, null),
      ledger.snapshot('2026-03', [item], 'FINAL', 1, null),
    ])
    expect(writes.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(writes.filter((r) => r.status === 'rejected')).toHaveLength(1)
  })
  it('事务异常保留原记录', async () => {
    const a = await ledger.saveAccount(account())
    await expect(
      db.write(async () => {
        await db.put('accounts', { ...a, balanceCents: 1 })
        throw new DOMException('存储空间不足', 'QuotaExceededError')
      }),
    ).rejects.toThrow()
    expect((await db.t('accounts').get(a.id))?.balanceCents).toBe(a.balanceCents)
  })
  it('收支跨月修改重置两个月，账户不随之变更', async () => {
    const a = await ledger.saveAccount(account()),
      f = flow()
    await ledger.saveFlow(f)
    await ledger.confirmMonth('2026-02')
    await ledger.confirmMonth('2026-03')
    await ledger.saveFlow({ ...f, date: '2026-03-01', month: '2026-03' }, f.updatedAt)
    expect((await db.all('monthClosings')).every((x) => x.status === 'DRAFT')).toBe(true)
    expect((await db.t('accounts').get(a.id))?.balanceCents).toBe(100000)
  })
  it('方案冻结、复制与默认删除保护', async () => {
    const service = new PlanService(db),
      p = newPlan(hid, member, '2026-03', '2027-03', 100000)
    await service.save(p)
    const before = await service.run(p.id)
    await ledger.saveAccount(account())
    expect(await service.run(p.id)).toEqual(before)
    const copy = await service.copy(p.id)
    expect(copy.id).not.toBe(p.id)
    await ledger.setting('defaultPlanId', p.id)
    await expect(service.remove(p.id, p.updatedAt)).rejects.toThrow()
    await service.remove(copy.id, copy.updatedAt)
  })
  it('加密恢复、认证失败与预览后变更保护', async () => {
    await ledger.saveAccount(account())
    const password = 'synthetic-test-password-123'
    const one = await backup.exportEncrypted(password),
      two = await backup.exportEncrypted(password)
    const a = JSON.parse(await one.text()) as {
      kdf: { saltB64: string }
      cipher: { ivB64: string }
    }
    const b = JSON.parse(await two.text()) as typeof a
    expect(a.kdf.saltB64).not.toBe(b.kdf.saltB64)
    expect(a.cipher.ivB64).not.toBe(b.cipher.ivB64)
    await expect(backup.inspect(one, '错误密码')).rejects.toThrow()
    const candidate = await backup.inspect(one, password)
    await ledger.setting('hideAmounts', true)
    await expect(backup.restore(candidate)).rejects.toThrow('其他窗口')
    const fresh = await backup.inspect(one, password)
    await backup.restore(fresh)
    expect(await db.all('accounts')).toHaveLength(1)
    const plain = await backup.exportPlain()
    expect((await backup.inspect(plain, '')).payload.tables.accounts).toHaveLength(1)
    const invalid = structuredClone(fresh.payload)
    invalid.tables.accounts[0].ownerMemberId = crypto.randomUUID()
    expect(() => validatePayload(invalid, today())).toThrow()
    const duplicate = structuredClone(fresh.payload)
    duplicate.tables.accounts.push(duplicate.tables.accounts[0])
    expect(() => validatePayload(duplicate, today())).toThrow()
    const damaged = JSON.parse(await one.text()) as { ciphertextB64: string }
    damaged.ciphertextB64 =
      (damaged.ciphertextB64[0] === 'A' ? 'B' : 'A') + damaged.ciphertextB64.slice(1)
    await expect(backup.inspect(new Blob([JSON.stringify(damaged)]), password)).rejects.toThrow()
    expect(await db.all('accounts')).toHaveLength(1)
  })
})
