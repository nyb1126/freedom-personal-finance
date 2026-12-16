import { FreedomDB, meta, changed, requireVersion } from '../db/database'
import { type Plan, type Row } from '../db/schema'
import { project, type ProjectionInputs } from '../domain/projection'
export class PlanService {
  constructor(private db: FreedomDB) {}
  async inputs(plan: Plan): Promise<ProjectionInputs> {
    const member = await this.db.t('members').get(plan.referenceMemberId)
    if (!member) throw new Error('参考成员不存在')
    const [streams, events, shocks] = await Promise.all([
      this.db.all('planIncomeStreams'),
      this.db.all('planEvents'),
      this.db.all('planShocks'),
    ])
    return {
      ...plan,
      referenceBirthMonth: member.birthMonth,
      incomeStreams: streams.filter((s) => s.planId === plan.id),
      events: events.filter((s) => s.planId === plan.id),
      shocks: shocks.filter((s) => s.planId === plan.id),
    }
  }
  async run(id: string) {
    const p = await this.db.t('plans').get(id)
    if (!p) throw new Error('方案不存在')
    return project(await this.inputs(p))
  }
  async save(
    p: Plan,
    expected?: string,
    children?: {
      streams: Row<'planIncomeStreams'>[]
      events: Row<'planEvents'>[]
      shocks: Row<'planShocks'>[]
    },
  ) {
    const input = await this.inputs(p)
    if (children) {
      input.incomeStreams = children.streams
      input.events = children.events
      input.shocks = children.shocks
    }
    project(input)
    await this.db.write(async () => {
      const h = (await this.db.all('households'))[0]
      if (!h || p.householdId !== h.id) throw new Error('账本不存在')
      const old = await this.db.t('plans').get(p.id)
      if (old) requireVersion(old, expected)
      if (children) {
        for (const table of ['planIncomeStreams', 'planEvents', 'planShocks'] as const) {
          const rows = await this.db.t(table).where('planId').equals(p.id).toArray()
          await this.db.t(table).bulkDelete(rows.map((r) => r.id))
        }
        for (const r of children.streams)
          await this.db.add('planIncomeStreams', { ...r, planId: p.id, householdId: h.id })
        for (const r of children.events)
          await this.db.add('planEvents', { ...r, planId: p.id, householdId: h.id })
        for (const r of children.shocks)
          await this.db.add('planShocks', { ...r, planId: p.id, householdId: h.id })
      }
      await this.db.put('plans', old ? changed(p) : p)
    })
  }
  async copy(id: string, stress?: { lossBps: number; month: string }) {
    return this.db.write(async () => {
      const p = await this.db.t('plans').get(id)
      if (!p) throw new Error('方案不存在')
      if (
        stress &&
        (stress.month < p.baselineMonth ||
          stress.month > p.endMonth ||
          !Number.isInteger(stress.lossBps) ||
          stress.lossBps < 0 ||
          stress.lossBps > 10000)
      )
        throw new Error('冲击参数无效')
      const copy = { ...p, ...meta(p.householdId), name: (p.name + ' 副本').slice(0, 60) }
      await this.db.add('plans', copy)
      for (const r of await this.db.t('planIncomeStreams').where('planId').equals(id).toArray())
        await this.db.add('planIncomeStreams', { ...r, ...meta(p.householdId), planId: copy.id })
      for (const r of await this.db.t('planEvents').where('planId').equals(id).toArray())
        await this.db.add('planEvents', { ...r, ...meta(p.householdId), planId: copy.id })
      for (const r of await this.db.t('planShocks').where('planId').equals(id).toArray())
        await this.db.add('planShocks', { ...r, ...meta(p.householdId), planId: copy.id })
      if (stress)
        await this.db.add('planShocks', {
          ...meta(p.householdId),
          planId: copy.id,
          name: '压力测试损失',
          month: stress.month,
          lossBps: stress.lossBps,
          enabled: true,
        })
      return copy
    })
  }
  async remove(id: string, expected: string) {
    await this.db.write(async () => {
      const p = await this.db.t('plans').get(id)
      requireVersion(p, expected)
      if ((await this.db.all('settings')).some((s) => s.key === 'defaultPlanId' && s.value === id))
        throw new Error('请先更换或取消默认方案')
      for (const t of ['planIncomeStreams', 'planEvents', 'planShocks'] as const) {
        const rows = await this.db.t(t).where('planId').equals(id).toArray()
        await this.db.t(t).bulkDelete(rows.map((r) => r.id))
      }
      await this.db.t('plans').delete(id)
    })
  }
}
export function newPlan(
  hid: string,
  memberId: string,
  month: string,
  endMonth: string,
  initial: number,
): Plan {
  return {
    ...meta(hid),
    name: '基础退休方案',
    modelVersion: 1,
    referenceMemberId: memberId,
    baselineMonth: month,
    initialAssetCents: Math.max(0, initial),
    initialMode: 'NET_AVAILABLE',
    initialSourceDate: null,
    retirementMonth: month,
    endMonth,
    mode: 'SIMPLE',
    workSavingCents: 0,
    retirementExpenseCents: 0,
    workReturnBps: 300,
    retiredReturnBps: 300,
    inflationBps: 200,
    savingGrowthBps: 0,
    reserveCents: 0,
    workExpenseCents: 0,
    workExpenseGrowthBps: 0,
    notes: null,
  }
}
