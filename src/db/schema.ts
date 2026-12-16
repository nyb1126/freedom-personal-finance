import { z } from 'zod'
import { categories } from '../domain/assets'
import { flowCategories } from '../domain/cashflow'
import { monthIndex, validDate } from '../domain/calendar'
const month = z.string().refine((v) => {
  try {
    monthIndex(v)
    return true
  } catch {
    return false
  }
}, '月份无效')
const date = z.string().refine(validDate, '日期无效')
const stamp = z.string().datetime()
const id = z.string().uuid()
const cents = z.number().int().min(0).max(1_000_000_000_000).safe()
const signed = z.number().int().min(-1_000_000_000_000).max(1_000_000_000_000).safe()
const bps = z.number().int().min(-9900).max(10000)
const name = z.string().trim().min(1).max(60)
const base = { id, householdId: id, createdAt: stamp, updatedAt: stamp }
const owner = { ownerType: z.enum(['MEMBER', 'HOUSEHOLD']), ownerMemberId: id.nullable() }
const kind = z.enum(['ASSET', 'LIABILITY'])
const liquidity = z.enum(['IMMEDIATE', 'TERM', 'MARKET', 'RESTRICTED'])
const flowKind = z.enum(['INCOME', 'EXPENSE', 'CAPITAL_IN', 'CAPITAL_OUT', 'TRANSFER'])
export const schemas = {
  households: z.object({
    ...base,
    name,
    currency: z.literal('CNY'),
    referenceMemberId: id,
    initializedAt: stamp,
  }),
  members: z.object({
    ...base,
    name,
    birthMonth: month,
    role: z.enum(['SELF', 'PARTNER', 'OTHER']),
    active: z.boolean(),
  }),
  accounts: z.object({
    ...base,
    name,
    kind,
    category: z.enum(
      Object.keys(categories) as [keyof typeof categories, ...(keyof typeof categories)[]],
    ),
    ...owner,
    institution: z.string().max(60).nullable(),
    balanceCents: cents,
    balanceDate: date,
    retirementEligible: z.boolean(),
    liquidity,
    openedOn: date,
    closedOn: date.nullable(),
    active: z.boolean(),
    principalCents: cents.nullable(),
    annualRateBps: bps.nullable(),
    maturityDate: date.nullable(),
    note: z.string().max(500).nullable(),
  }),
  snapshotHeads: z.object({
    ...base,
    month,
    activeRevision: z.number().int().positive(),
    deleted: z.boolean(),
    deletionReason: z.string().max(500).nullable(),
  }),
  snapshots: z.object({
    ...base,
    headId: id,
    month,
    revision: z.number().int().positive(),
    state: z.enum(['PREVIEW', 'FINAL']),
    asOfDate: date,
    reason: z.string().max(500).nullable(),
    expectedAccountIds: z.array(id),
  }),
  snapshotItems: z.object({
    ...base,
    snapshotId: id,
    accountId: id,
    nameAtSnapshot: name,
    kind,
    category: z.string(),
    ...owner,
    balanceCents: cents,
    retirementEligible: z.boolean(),
    liquidity,
    confirmed: z.boolean(),
  }),
  cashflows: z.object({
    ...base,
    date,
    month,
    kind: flowKind,
    categoryCode: z.string(),
    ...owner,
    amountCents: cents.refine((n) => n > 0),
    note: z.string().max(500).nullable(),
    source: z.enum(['MANUAL', 'IMPORT']),
    importKey: z.string().optional(),
    fromAccountId: id.nullable(),
    toAccountId: id.nullable(),
    summary: z.boolean(),
  }),
  categories: z.object({
    ...base,
    code: z.string(),
    name,
    kind: flowKind,
    active: z.boolean(),
    builtin: z.boolean(),
  }),
  monthClosings: z.object({
    ...base,
    month,
    status: z.enum(['DRAFT', 'CONFIRMED']),
    confirmedAt: stamp.nullable(),
  }),
  plans: z.object({
    ...base,
    name,
    modelVersion: z.literal(1),
    referenceMemberId: id,
    baselineMonth: month,
    initialAssetCents: cents,
    initialMode: z.enum(['NET_AVAILABLE', 'IMMEDIATE_NET', 'CUSTOM']),
    initialSourceDate: date.nullable(),
    retirementMonth: month,
    endMonth: month,
    mode: z.enum(['SIMPLE', 'DETAILED']),
    workSavingCents: signed,
    retirementExpenseCents: cents,
    workReturnBps: bps,
    retiredReturnBps: bps,
    inflationBps: z.number().int().min(-500).max(3000),
    savingGrowthBps: bps,
    reserveCents: cents,
    workExpenseCents: cents,
    workExpenseGrowthBps: bps,
    notes: z.string().max(500).nullable(),
  }),
  planIncomeStreams: z.object({
    ...base,
    planId: id,
    memberId: id.nullable(),
    name,
    type: z.enum(['SALARY', 'PENSION', 'OTHER']),
    amountCents: cents,
    startMonth: month,
    endMonth: month.nullable(),
    growthBps: bps,
    priceBasis: z.enum(['BASELINE', 'AT_START']),
  }),
  planEvents: z.object({
    ...base,
    planId: id,
    name,
    type: z.enum(['OUTFLOW', 'INFLOW']),
    startMonth: month,
    endMonth: month,
    frequency: z.enum(['ONCE', 'MONTHLY', 'ANNUAL']),
    amountCents: cents,
    growthBps: bps,
    priceBasis: z.enum(['BASELINE', 'AT_START']),
    enabled: z.boolean(),
    note: z.string().max(500).nullable(),
  }),
  planShocks: z.object({
    ...base,
    planId: id,
    name,
    month,
    lossBps: z.number().int().min(0).max(10000),
    enabled: z.boolean(),
  }),
  attributions: z.object({
    ...base,
    month,
    investmentNetCents: signed,
    nonFinancialRevalueCents: signed,
    otherAdjustCents: signed,
    note: z.string().max(500).nullable(),
    confirmed: z.boolean(),
  }),
  goals: z.object({
    ...base,
    name,
    targetCents: cents.refine((n) => n > 0),
    dueMonth: month.nullable(),
    note: z.string().max(500).nullable(),
    active: z.boolean(),
    priority: z.number().int().min(1).max(3),
  }),
  goalAllocations: z.object({ ...base, goalId: id, accountId: id.nullable(), amountCents: cents }),
  importBatches: z.object({
    ...base,
    filename: z.string().max(255),
    sourceHash: z.string(),
    importedAt: stamp,
    rowCount: z.number().int().nonnegative(),
    format: z.string(),
    note: z.string().max(500).nullable(),
  }),
  settings: z.object({ ...base, key: z.string(), value: z.unknown() }),
}
export type TableName = keyof typeof schemas
export type Records = { [K in TableName]: z.infer<(typeof schemas)[K]> }
export type Row<K extends TableName> = Records[K]
export type Account = Row<'accounts'>
export type Member = Row<'members'>
export type Cashflow = Row<'cashflows'>
export type Plan = Row<'plans'>
export const tableNames = Object.keys(schemas) as TableName[]
export const stores: Record<TableName, string> = {
  households: 'id',
  members: 'id, householdId, [householdId+role]',
  accounts:
    'id, householdId, [householdId+kind], [householdId+category], ownerMemberId, maturityDate',
  snapshotHeads: 'id, &[householdId+month]',
  snapshots: 'id, householdId, &[headId+revision], [householdId+month], headId',
  snapshotItems: 'id, snapshotId, accountId, &[snapshotId+accountId]',
  cashflows:
    'id, householdId, [householdId+month], [householdId+month+kind], ownerMemberId, &importKey',
  categories: 'id, &[householdId+kind+code]',
  monthClosings: 'id, &[householdId+month]',
  plans: 'id, householdId',
  planIncomeStreams: 'id, planId',
  planEvents: 'id, planId',
  planShocks: 'id, planId',
  attributions: 'id, &[householdId+month]',
  goals: 'id, householdId',
  goalAllocations: 'id, goalId, accountId',
  importBatches: 'id, householdId, sourceHash',
  settings: 'id, &[householdId+key]',
}
export function parseRow<K extends TableName>(table: K, value: unknown): Row<K> {
  return schemas[table].parse(value) as Row<K>
}
export function checkOwner(
  r: { ownerType: string; ownerMemberId: string | null },
  members: Member[],
) {
  if (
    r.ownerType === 'HOUSEHOLD'
      ? r.ownerMemberId !== null
      : !members.some((m) => m.id === r.ownerMemberId)
  )
    throw new Error('归属成员无效')
}
export function checkAccount(a: Account, members: Member[], today: string) {
  checkOwner(a, members)
  const def = categories[a.category]
  if (
    a.kind !== def[1] ||
    (a.kind === 'LIABILITY' && a.retirementEligible) ||
    (!a.active && a.balanceCents !== 0)
  )
    throw new Error('账户属性无效')
  if (
    a.balanceDate > today ||
    a.openedOn > today ||
    a.balanceDate < a.openedOn ||
    (a.closedOn !== null && (a.closedOn < a.openedOn || a.closedOn > today))
  )
    throw new Error('账户日期无效')
}
export function checkFlow(f: Cashflow, members: Member[], today: string) {
  checkOwner(f, members)
  if (
    f.date > today ||
    f.month !== f.date.slice(0, 7) ||
    !flowCategories[f.kind][f.categoryCode] ||
    (f.kind !== 'TRANSFER' && (f.fromAccountId !== null || f.toAccountId !== null))
  )
    throw new Error('收支日期或分类无效')
}
