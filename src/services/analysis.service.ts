import { db, meta, changed, requireVersion } from '../db/database'
import { type Row } from '../db/schema'
import { monthIndex } from '../domain/calendar'
import { Decimal, safeCents } from '../domain/money'
export const analysis = {
  async saveGoal(goal: Row<'goals'>, allocations: Row<'goalAllocations'>[], expected?: string) {
    await db.write(async () => {
      const old = await db.t('goals').get(goal.id)
      if (old) requireVersion(old, expected)
      const accounts = await db.all('accounts'),
        other = (await db.all('goalAllocations')).filter((a) => a.goalId !== goal.id)
      const total = allocations.reduce((n, a) => n.plus(a.amountCents), new Decimal(0))
      if (total.gt(goal.targetCents)) throw new Error('分配不能超过目标金额')
      for (const a of allocations)
        if (a.accountId) {
          const account = accounts.find(
            (x) => x.id === a.accountId && x.kind === 'ASSET' && x.active,
          )
          if (
            !account ||
            other
              .filter((x) => x.accountId === a.accountId)
              .concat(allocations.filter((x) => x.accountId === a.accountId))
              .reduce((n, x) => n.plus(x.amountCents), new Decimal(0))
              .gt(account.balanceCents)
          )
            throw new Error('账户分配超过当前余额或账户不可用')
        }
      await db.put('goals', old ? changed(goal) : goal)
      const previous = await db.t('goalAllocations').where('goalId').equals(goal.id).toArray()
      await db.t('goalAllocations').bulkDelete(previous.map((a) => a.id))
      for (const a of allocations) await db.add('goalAllocations', { ...a, goalId: goal.id })
    })
  },
  async deleteGoal(id: string, expected: string) {
    await db.write(async () => {
      requireVersion(await db.t('goals').get(id), expected)
      const a = await db.t('goalAllocations').where('goalId').equals(id).toArray()
      await db.t('goalAllocations').bulkDelete(a.map((x) => x.id))
      await db.t('goals').delete(id)
    })
  },
  async saveAttribution(
    hid: string,
    month: string,
    values: Pick<
      Row<'attributions'>,
      'investmentNetCents' | 'nonFinancialRevalueCents' | 'otherAdjustCents' | 'note' | 'confirmed'
    >,
  ) {
    monthIndex(month)
    await db.write(async () => {
      const old = await db
        .t('attributions')
        .where('[householdId+month]')
        .equals([hid, month])
        .first()
      await db.put(
        'attributions',
        old ? changed({ ...old, ...values }) : { ...meta(hid), month, ...values },
      )
    })
  },
  async report(year: string) {
    const [heads, snaps, items, flows, closings, attributions] = await Promise.all([
      db.all('snapshotHeads'),
      db.all('snapshots'),
      db.all('snapshotItems'),
      db.all('cashflows'),
      db.all('monthClosings'),
      db.all('attributions'),
    ])
    const { summarizeAssets } = await import('../domain/assets')
    const value = (month: string) => {
      const h = heads.find((x) => x.month === month && !x.deleted),
        s = snaps.find(
          (x) => x.headId === h?.id && x.revision === h?.activeRevision && x.state === 'FINAL',
        )
      return s ? summarizeAssets(items.filter((i) => i.snapshotId === s.id)) : null
    }
    const start = value(String(Number(year) - 1).padStart(4, '0') + '-12'),
      end = value(year + '-12')
    const months = Array.from({ length: 12 }, (_, i) => year + '-' + String(i + 1).padStart(2, '0'))
    const confirmed = months.filter((m) =>
      closings.some((c) => c.month === m && c.status === 'CONFIRMED'),
    )
    const attribution = attributions.filter((a) => a.month.startsWith(year + '-') && a.confirmed)
    const sum = (key: 'investmentNetCents' | 'nonFinancialRevalueCents' | 'otherAdjustCents') =>
      safeCents(attribution.reduce((n, a) => n.plus(a[key]), new Decimal(0)))
    return {
      start,
      end,
      confirmed,
      flows: flows.filter((f) => f.month.startsWith(year + '-')),
      attribution,
      sum,
    }
  },
}
