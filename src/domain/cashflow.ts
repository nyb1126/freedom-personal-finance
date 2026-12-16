import { Decimal, safeCents } from './money'
export type FlowKind = 'INCOME' | 'EXPENSE' | 'CAPITAL_IN' | 'CAPITAL_OUT' | 'TRANSFER'
export const flowCategories: Record<FlowKind, Record<string, string>> = {
  INCOME: {
    SALARY: '工资',
    BONUS: '奖金',
    SUBSIDY: '补贴',
    SIDE_JOB: '副业',
    INTEREST_DIVIDEND: '利息分红',
    GIFT_IN: '赠与',
    OTHER_INCOME: '其他收入',
  },
  EXPENSE: {
    HOUSING: '住房',
    FOOD: '餐饮',
    TRANSPORT: '交通',
    SHOPPING: '购物',
    TRAVEL: '旅行',
    MEDICAL: '医疗',
    EDUCATION: '教育',
    INSURANCE: '保险',
    INTEREST_COST: '利息',
    ENTERTAINMENT: '娱乐',
    PARENT_SUPPORT: '赡养',
    OTHER_EXPENSE: '其他消费',
  },
  CAPITAL_OUT: { LOAN_PRINCIPAL: '偿还本金', ASSET_PURCHASE: '资产购置', OTHER_OUT: '其他流出' },
  CAPITAL_IN: { LOAN: '贷款到账', ASSET_SALE: '资产出售', OTHER_IN: '其他流入' },
  TRANSFER: { INTERNAL: '内部划转' },
}
export function summarizeCashflows(rows: { kind: FlowKind; amountCents: number }[]) {
  const sums: Record<FlowKind, Decimal> = {
    INCOME: new Decimal(0),
    EXPENSE: new Decimal(0),
    CAPITAL_IN: new Decimal(0),
    CAPITAL_OUT: new Decimal(0),
    TRANSFER: new Decimal(0),
  }
  for (const r of rows) {
    if (!Number.isSafeInteger(r.amountCents) || r.amountCents < 0) throw new Error('金额无效')
    sums[r.kind] = sums[r.kind].plus(r.amountCents)
  }
  const saving = sums.INCOME.minus(sums.EXPENSE)
  return {
    incomeCents: safeCents(sums.INCOME),
    expenseCents: safeCents(sums.EXPENSE),
    capitalInCents: safeCents(sums.CAPITAL_IN),
    capitalOutCents: safeCents(sums.CAPITAL_OUT),
    savingCents: safeCents(saving),
    cashSurplusCents: safeCents(saving.plus(sums.CAPITAL_IN).minus(sums.CAPITAL_OUT)),
    savingRate: sums.INCOME.gt(0) ? saving.div(sums.INCOME).toNumber() : null,
  }
}
