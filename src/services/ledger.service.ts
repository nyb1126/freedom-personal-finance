import { db, FreedomDB, meta, changed, requireVersion, conflict } from '../db/database'
import {
  type Account,
  type Cashflow,
  type Member,
  type Row,
  checkAccount,
  checkFlow,
  checkOwner,
} from '../db/schema'
import { categories } from '../domain/assets'
import { flowCategories } from '../domain/cashflow'
import { monthEnd, monthIndex } from '../domain/calendar'
import { project } from '../domain/projection'
export class LedgerService {
  constructor(
    readonly db: FreedomDB,
    readonly today: () => string,
  ) {}
  async household() {
    return (await this.db.all('households'))[0]
  }
  async snapshotItems() {
    return this.db.all('snapshotItems')
  }
  async accountHistory(accountId: string) {
    const [items, snapshots, heads] = await Promise.all([
      this.db.t('snapshotItems').where('accountId').equals(accountId).toArray(),
      this.db.all('snapshots'),
      this.db.all('snapshotHeads'),
    ])
    const snapshotsById = new Map(snapshots.map((snapshot) => [snapshot.id, snapshot]))
    const headsById = new Map(heads.map((head) => [head.id, head]))
    return items
      .flatMap((item) => {
        const snapshot = snapshotsById.get(item.snapshotId)
        const head = snapshot ? headsById.get(snapshot.headId) : undefined
        return snapshot && head
          ? [
              {
                ...item,
                month: snapshot.month,
                revision: snapshot.revision,
                state: snapshot.state,
                reason: snapshot.reason,
                deleted: head.deleted,
                currentRevision: !head.deleted && head.activeRevision === snapshot.revision,
              },
            ]
          : []
      })
      .sort((a, b) => b.month.localeCompare(a.month) || b.revision - a.revision)
  }
  async snapshotData(month: string) {
    const h = await this.household()
    if (!h) throw new Error('账本不存在')
    const heads = await this.db.t('snapshotHeads').where('householdId').equals(h.id).toArray()
    const head = heads.find((x) => x.month === month)
    const snaps = await this.db.t('snapshots').where('householdId').equals(h.id).toArray()
    const current =
      head && !head.deleted
        ? snaps.find((s) => s.headId === head.id && s.revision === head.activeRevision)
        : undefined
    const priorHead = heads
      .filter((x) => x.month < month && !x.deleted)
      .sort((a, b) => b.month.localeCompare(a.month))[0]
    const prior = priorHead
      ? snaps.find(
          (s) =>
            s.headId === priorHead.id &&
            s.revision === priorHead.activeRevision &&
            s.state === 'FINAL',
        )
      : undefined
    const load = async (id: string) =>
      this.db.t('snapshotItems').where('snapshotId').equals(id).toArray()
    return {
      revision: head?.activeRevision ?? 0,
      state: current?.state,
      revisions: head
        ? snaps.filter((s) => s.headId === head.id).sort((a, b) => b.revision - a.revision)
        : [],
      items: current ? await load(current.id) : [],
      prior: prior ? await load(prior.id) : [],
    }
  }
  async snapshotRevision(month: string, revision: number) {
    const h = await this.household()
    if (!h) throw new Error('账本不存在')
    const head = await this.db.t('snapshotHeads').where('[householdId+month]').equals([h.id, month]).first()
    const snap = head
      ? await this.db.t('snapshots').where('[headId+revision]').equals([head.id, revision]).first()
      : undefined
    if (!snap) throw new Error('快照版本不存在')
    return this.db.t('snapshotItems').where('snapshotId').equals(snap.id).toArray()
  }
  async init(
    name: string,
    selfName: string,
    birthMonth: string,
    partner?: { name: string; birthMonth: string },
    extras?: {
      account?: {
        name: string
        category: Account['category']
        balanceCents: number
        balanceDate: string
      }
      budget?: {
        expenseCents: number
        savingCents: number
        retirementMonth: string
        endMonth: string
        customInitial?: number
      }
    },
  ) {
    return this.db.write(async () => {
      if (await this.household()) throw new Error('账本已初始化')
      const hid = crypto.randomUUID(),
        self: Member = { ...meta(hid), name: selfName, birthMonth, role: 'SELF', active: true }
      const h = {
        ...meta(hid),
        id: hid,
        name,
        currency: 'CNY' as const,
        referenceMemberId: self.id,
        initializedAt: new Date().toISOString(),
      }
      await this.db.add('households', h)
      await this.db.add('members', self)
      if (partner)
        await this.db.add('members', { ...meta(hid), ...partner, role: 'PARTNER', active: true })
      for (const [kind, entries] of Object.entries(flowCategories))
        for (const [code, label] of Object.entries(entries))
          await this.db.add('categories', {
            ...meta(hid),
            kind: kind as Row<'categories'>['kind'],
            code,
            name: label,
            active: true,
            builtin: true,
          })
      const defaults: Record<string, unknown> = {
        theme: 'SYSTEM',
        hideAmounts: false,
        defaultPlanId: null,
        lastExportAt: null,
        lastVerifiedRestoreAt: null,
        dataRevision: crypto.randomUUID(),
        backupReminderDays: 30,
        currency: 'CNY',
        locale: 'zh-CN',
      }
      for (const [key, value] of Object.entries(defaults))
        await this.db.add('settings', { ...meta(hid), key, value })
      let initial = 0
      if (extras?.account) {
        const x = extras.account,
          def = categories[x.category]
        const a: Account = {
          ...meta(hid),
          ...x,
          kind: def[1],
          ownerType: 'MEMBER',
          ownerMemberId: self.id,
          institution: null,
          retirementEligible: def[2],
          liquidity: def[3],
          openedOn: x.balanceDate,
          closedOn: null,
          active: true,
          principalCents: null,
          annualRateBps: null,
          maturityDate: null,
          note: null,
        }
        checkAccount(a, [self], this.today())
        await this.db.add('accounts', a)
        initial =
          a.kind === 'ASSET' && a.retirementEligible
            ? a.balanceCents
            : a.kind === 'LIABILITY'
              ? -a.balanceCents
              : 0
      }
      if (extras?.budget) {
        const b = extras.budget,
          baselineMonth = this.today().slice(0, 7)
        const p: Row<'plans'> = {
          ...meta(hid),
          name: '基础退休方案',
          modelVersion: 1,
          referenceMemberId: self.id,
          baselineMonth,
          initialAssetCents: b.customInitial ?? Math.max(0, initial),
          initialMode: b.customInitial === undefined ? 'NET_AVAILABLE' : 'CUSTOM',
          initialSourceDate: this.today(),
          retirementMonth: b.retirementMonth,
          endMonth: b.endMonth,
          mode: 'SIMPLE',
          workSavingCents: b.savingCents,
          retirementExpenseCents: b.expenseCents,
          workReturnBps: 300,
          retiredReturnBps: 300,
          inflationBps: 200,
          savingGrowthBps: 0,
          reserveCents: 0,
          workExpenseCents: 0,
          workExpenseGrowthBps: 0,
          notes: null,
        }
        if (p.retirementMonth < baselineMonth || p.endMonth < p.retirementMonth)
          throw new Error('规划月份无效')
        project({
          ...p,
          referenceBirthMonth: birthMonth,
          incomeStreams: [],
          events: [],
          shocks: [],
        })
        await this.db.add('plans', p)
        const setting = (await this.db.all('settings')).find((s) => s.key === 'defaultPlanId')!
        await this.db.put('settings', changed({ ...setting, value: p.id }))
      }
      return h
    })
  }
  async updateHousehold(h: Row<'households'>, members: Member[]) {
    await this.db.write(async () => {
      const old = await this.household()
      requireVersion(old, h.updatedAt)
      if (h.referenceMemberId !== old?.referenceMemberId) throw new Error('不能更换参考成员')
      await this.db.put('households', changed(h))
      const existing = await this.db.all('members')
      if (!members.some((m) => m.id === h.referenceMemberId && m.active && m.role === 'SELF'))
        throw new Error('本人必须保留')
      for (const m of members) {
        if (m.householdId !== h.id) throw new Error('账本不匹配')
        const prev = existing.find((x) => x.id === m.id)
        if (prev) requireVersion(prev, m.updatedAt)
        await this.db.put('members', changed(m))
      }
    })
  }
  async setting(key: string, value: unknown) {
    await this.db.write(async () => {
      const h = await this.household()
      if (!h) throw new Error('请先创建账本')
      const row = (await this.db.all('settings')).find((s) => s.key === key)
      if (!row) throw new Error('设置不存在')
      await this.db.put('settings', changed({ ...row, value }))
    })
  }
  async saveAccount(a: Account, expected?: string) {
    return this.db.write(async () => {
      const h = await this.household()
      if (!h || a.householdId !== h.id) throw new Error('账本不存在')
      const old = await this.db.t('accounts').get(a.id)
      if (old) {
        requireVersion(old, expected)
        if (old.kind !== a.kind) throw new Error('不能跨资产与负债修改类别')
      }
      checkAccount(a, await this.db.all('members'), this.today())
      const result = old ? changed(a) : a
      await this.db.put('accounts', result)
      return result
    })
  }
  async deleteAccount(id: string, expected: string) {
    await this.db.write(async () => {
      const a = await this.db.t('accounts').get(id)
      requireVersion(a, expected)
      if (
        (await this.db.t('snapshotItems').where('accountId').equals(id).count()) ||
        (await this.db.all('cashflows')).some(
          (f) => f.fromAccountId === id || f.toAccountId === id,
        ) ||
        (await this.db.t('goalAllocations').where('accountId').equals(id).count()) ||
        (await this.db.all('snapshots')).some((s) => s.expectedAccountIds.includes(id))
      )
        throw new Error('账户已有历史引用，只能停用')
      await this.db.t('accounts').delete(id)
    })
  }
  async closeAccount(id: string, expected: string) {
    const a = await this.db.t('accounts').get(id)
    if (!a) throw new Error('账户不存在')
    return this.saveAccount({ ...a, active: false, closedOn: this.today() }, expected)
  }
  async saveFlow(f: Cashflow, expected?: string) {
    return this.db.write(async () => {
      const h = await this.household()
      if (!h || h.id !== f.householdId) throw new Error('账本不存在')
      const old = await this.db.t('cashflows').get(f.id)
      if (old) requireVersion(old, expected)
      checkFlow(f, await this.db.all('members'), this.today())
      for (const id of [f.fromAccountId, f.toAccountId])
        if (id && !(await this.db.t('accounts').get(id))) throw new Error('账户不存在')
      await this.db.put('cashflows', old ? changed(f) : f)
      for (const m of new Set([f.month, ...(old ? [old.month] : [])])) await this.draft(h.id, m)
    })
  }
  private async draft(hid: string, month: string) {
    const old = await this.db
      .t('monthClosings')
      .where('[householdId+month]')
      .equals([hid, month])
      .first()
    if (old)
      await this.db.put('monthClosings', changed({ ...old, status: 'DRAFT', confirmedAt: null }))
    else
      await this.db.add('monthClosings', {
        ...meta(hid),
        month,
        status: 'DRAFT',
        confirmedAt: null,
      })
  }
  async deleteFlow(id: string, expected: string) {
    await this.db.write(async () => {
      const f = await this.db.t('cashflows').get(id)
      requireVersion(f, expected)
      if (!f) return
      await this.db.t('cashflows').delete(id)
      await this.draft(f.householdId, f.month)
    })
  }
  async confirmMonth(month: string) {
    monthIndex(month)
    if (month > this.today().slice(0, 7)) throw new Error('不能确认未来月份')
    await this.db.write(async () => {
      const h = await this.household()
      if (!h) throw new Error('请先初始化')
      const old = await this.db
        .t('monthClosings')
        .where('[householdId+month]')
        .equals([h.id, month])
        .first()
      const row = {
        ...(old ?? meta(h.id)),
        month,
        status: 'CONFIRMED' as const,
        confirmedAt: new Date().toISOString(),
      }
      await this.db.put('monthClosings', changed(row))
    })
  }
  async snapshot(
    month: string,
    items: {
      accountId: string
      balanceCents: number
      confirmed: boolean
      nameAtSnapshot?: string
      category?: Account['category']
      ownerType?: Account['ownerType']
      ownerMemberId?: string | null
      retirementEligible?: boolean
      liquidity?: Account['liquidity']
    }[],
    state: 'PREVIEW' | 'FINAL',
    expectedRevision: number,
    reason: string | null,
    updateCurrent = false,
  ) {
    monthIndex(month)
    const today = this.today(),
      end = monthEnd(month)
    if (month > today.slice(0, 7) || (state === 'FINAL' && end > today))
      throw new Error('尚未到月末，不能正式结账')
    return this.db.write(async () => {
      const h = await this.household()
      if (!h) throw new Error('请先初始化')
      const head = await this.db
        .t('snapshotHeads')
        .where('[householdId+month]')
        .equals([h.id, month])
        .first()
      if ((head?.activeRevision ?? 0) !== expectedRevision) conflict()
      const prev = head
        ? await this.db
            .t('snapshots')
            .where('[headId+revision]')
            .equals([head.id, head.activeRevision])
            .first()
        : undefined
      if (prev?.state === 'FINAL' && !head?.deleted && !reason?.trim())
        throw new Error('修订正式快照必须填写原因')
      const accounts = (await this.db.all('accounts')).filter(
        (a) => a.openedOn <= end && (!a.closedOn || a.closedOn >= month + '-01'),
      )
      if (
        new Set(items.map((i) => i.accountId)).size !== items.length ||
        items.some((i) => !accounts.some((a) => a.id === i.accountId))
      )
        throw new Error('存在重复或额外账户')
      if (
        state === 'FINAL' &&
        (items.length !== accounts.length || items.some((i) => !i.confirmed))
      )
        throw new Error('请确认全部应有账户余额')
      const later = (await this.db.all('snapshotHeads')).some((x) => !x.deleted && x.month > month)
      if (updateCurrent && (state !== 'FINAL' || later))
        throw new Error('仅最新月份正式结账可更新当前余额')
      const revision = (head?.activeRevision ?? 0) + 1
      const newHead = head
        ? changed({ ...head, activeRevision: revision, deleted: false, deletionReason: null })
        : { ...meta(h.id), month, activeRevision: revision, deleted: false, deletionReason: null }
      const snap = {
        ...meta(h.id),
        headId: newHead.id,
        month,
        revision,
        state,
        asOfDate: state === 'FINAL' ? end : today,
        reason,
        expectedAccountIds: accounts.map((a) => a.id),
      }
      const members = await this.db.all('members')
      for (const item of items) {
        const a = accounts.find((a) => a.id === item.accountId)!
        const row = {
          ...meta(h.id),
          snapshotId: snap.id,
          accountId: a.id,
          nameAtSnapshot: item.nameAtSnapshot ?? a.name,
          kind: a.kind,
          category: item.category ?? a.category,
          ownerType: item.ownerType ?? a.ownerType,
          ownerMemberId: item.ownerMemberId === undefined ? a.ownerMemberId : item.ownerMemberId,
          balanceCents: item.balanceCents,
          retirementEligible: item.retirementEligible ?? a.retirementEligible,
          liquidity: item.liquidity ?? a.liquidity,
          confirmed: item.confirmed,
        }
        checkOwner(row, members)
        if (
          categories[row.category as Account['category']]?.[1] !== row.kind ||
          (row.kind === 'LIABILITY' && row.retirementEligible)
        )
          throw new Error('历史账户属性无效')
        await this.db.add('snapshotItems', row)
        if (updateCurrent && end >= a.balanceDate && a.active)
          await this.db.put(
            'accounts',
            changed({ ...a, balanceCents: item.balanceCents, balanceDate: end }),
          )
      }
      await this.db.add('snapshots', snap)
      await this.db.put('snapshotHeads', newHead)
      return snap
    })
  }
  async deleteSnapshot(month: string, expectedRevision: number, reason: string) {
    if (!reason.trim()) throw new Error('请填写删除原因')
    await this.db.write(async () => {
      const h = await this.household()
      if (!h) throw new Error('账本不存在')
      const head = await this.db
        .t('snapshotHeads')
        .where('[householdId+month]')
        .equals([h.id, month])
        .first()
      if (!head || head.activeRevision !== expectedRevision) conflict()
      await this.db.put(
        'snapshotHeads',
        changed({ ...head!, deleted: true, deletionReason: reason }),
      )
    })
  }
  async read() {
    const [
      households,
      members,
      accounts,
      cashflows,
      snapshotHeads,
      snapshots,
      monthClosings,
      plans,
      planIncomeStreams,
      planEvents,
      planShocks,
      settings,
      goals,
      goalAllocations,
      attributions,
    ] = await Promise.all([
      this.db.all('households'),
      this.db.all('members'),
      this.db.all('accounts'),
      this.db.all('cashflows'),
      this.db.all('snapshotHeads'),
      this.db.all('snapshots'),
      this.db.all('monthClosings'),
      this.db.all('plans'),
      this.db.all('planIncomeStreams'),
      this.db.all('planEvents'),
      this.db.all('planShocks'),
      this.db.all('settings'),
      this.db.all('goals'),
      this.db.all('goalAllocations'),
      this.db.all('attributions'),
    ])
    return {
      household: households[0],
      members,
      accounts,
      cashflows,
      snapshotHeads,
      snapshots,
      monthClosings,
      plans,
      planIncomeStreams,
      planEvents,
      planShocks,
      settings,
      goals,
      goalAllocations,
      attributions,
    }
  }
}
export const ledger = new LedgerService(db, () => {
  const d = new Date()
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  )
})
