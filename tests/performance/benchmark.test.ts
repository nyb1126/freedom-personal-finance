import 'fake-indexeddb/auto'
import { it, expect } from 'vitest'
import { FreedomDB, meta } from '../../src/db/database'
import { LedgerService } from '../../src/services/ledger.service'
import { newPlan } from '../../src/services/plan.service'
import { project } from '../../src/domain/projection'
import { addMonths } from '../../src/domain/calendar'
it('合成数据容量与规划计时', async () => {
  const db = new FreedomDB('freedom-benchmark-' + crypto.randomUUID()),
    ledger = new LedgerService(db, () => '2026-12-31')
  try {
    const h = await ledger.init('性能测试', '测试成员', '1990-01')
    const p = newPlan(h.id, h.referenceMemberId, '2026-01', '2095-12', 1000000)
    const start = performance.now()
    const result = project({
      ...p,
      referenceBirthMonth: '1990-01',
      incomeStreams: [],
      events: [],
      shocks: [],
      retirementMonth: '2055-01',
    })
    const projectionMs = performance.now() - start
    expect(result.rows).toHaveLength(840)
    const t = performance.now()
    await db.write(async () => {
      const accounts = Array.from({ length: 200 }, (_, i) => ({
        ...meta(h.id),
        name: '合成账户' + i,
        kind: 'ASSET' as const,
        category: 'BANK_DEMAND' as const,
        ownerType: 'HOUSEHOLD' as const,
        ownerMemberId: null,
        institution: null,
        balanceCents: 100,
        balanceDate: '2026-12-31',
        retirementEligible: true,
        liquidity: 'IMMEDIATE' as const,
        openedOn: '1976-01-01',
        closedOn: null,
        active: true,
        principalCents: null,
        annualRateBps: null,
        maturityDate: null,
        note: null,
      }))
      await db.t('accounts').bulkAdd(accounts)
      for (let m = 0; m < 600; m++) {
        const month = addMonths('1976-01', m),
          head = { ...meta(h.id), month, activeRevision: 1, deleted: false, deletionReason: null }
        const snap = {
          ...meta(h.id),
          headId: head.id,
          month,
          revision: 1,
          state: 'FINAL' as const,
          asOfDate: month + '-01',
          reason: null,
          expectedAccountIds: accounts.map((a) => a.id),
        }
        await db.t('snapshotHeads').add(head)
        await db.t('snapshots').add(snap)
        await db
          .t('snapshotItems')
          .bulkAdd(
            accounts.map((a) => ({
              ...meta(h.id),
              snapshotId: snap.id,
              accountId: a.id,
              nameAtSnapshot: a.name,
              kind: a.kind,
              category: a.category,
              ownerType: a.ownerType,
              ownerMemberId: null,
              balanceCents: 100,
              retirementEligible: true,
              liquidity: a.liquidity,
              confirmed: true,
            })),
          )
      }
      const flows = Array.from({ length: 50000 }, () => ({
        ...meta(h.id),
        date: '2026-01-01',
        month: '2026-01',
        kind: 'INCOME' as const,
        categoryCode: 'SALARY',
        ownerType: 'MEMBER' as const,
        ownerMemberId: h.referenceMemberId,
        amountCents: 100,
        note: null,
        source: 'MANUAL' as const,
        fromAccountId: null,
        toAccountId: null,
        summary: true,
      }))
      await db.t('cashflows').bulkAdd(flows)
    })
    const writeMs = performance.now() - t
    const q = performance.now(),
      items = await db.t('snapshotItems').count(),
      flows = await db.t('cashflows').count()
    expect(items).toBe(120000)
    expect(flows).toBe(50000)
    console.log(
      JSON.stringify({
        platform: process.platform,
        node: process.version,
        projection840Ms: Math.round(projectionMs),
        syntheticWriteMs: Math.round(writeMs),
        countMs: Math.round(performance.now() - q),
        heapMiB: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        items,
        flows,
      }),
    )
  } finally {
    await db.delete()
  }
}, 180000)
