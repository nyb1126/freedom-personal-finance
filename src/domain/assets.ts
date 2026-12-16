import { Decimal, safeCents } from './money'
export type Kind = 'ASSET' | 'LIABILITY'
export type Liquidity = 'IMMEDIATE' | 'TERM' | 'MARKET' | 'RESTRICTED'
export const categories = {
  CASH: ['现金', 'ASSET', true, 'IMMEDIATE'],
  BANK_DEMAND: ['活期存款', 'ASSET', true, 'IMMEDIATE'],
  BANK_TERM: ['定期存款', 'ASSET', true, 'TERM'],
  E_WALLET: ['微信/支付宝', 'ASSET', true, 'IMMEDIATE'],
  MONEY_FUND: ['货币基金', 'ASSET', true, 'MARKET'],
  FUND: ['基金', 'ASSET', true, 'MARKET'],
  STOCK: ['股票', 'ASSET', true, 'MARKET'],
  WEALTH: ['银行理财', 'ASSET', true, 'TERM'],
  GOLD: ['黄金', 'ASSET', true, 'MARKET'],
  HOUSING_FUND: ['公积金', 'ASSET', false, 'RESTRICTED'],
  PENSION_ACCOUNT: ['养老个人账户', 'ASSET', false, 'RESTRICTED'],
  HOME: ['房产', 'ASSET', false, 'RESTRICTED'],
  CAR: ['车辆', 'ASSET', false, 'RESTRICTED'],
  RECEIVABLE: ['应收款', 'ASSET', false, 'RESTRICTED'],
  OTHER_ASSET: ['其他资产', 'ASSET', false, 'RESTRICTED'],
  MORTGAGE: ['房贷', 'LIABILITY', false, 'RESTRICTED'],
  CAR_LOAN: ['车贷', 'LIABILITY', false, 'RESTRICTED'],
  CREDIT: ['信用卡未还余额', 'LIABILITY', false, 'RESTRICTED'],
  OTHER_DEBT: ['其他负债', 'LIABILITY', false, 'RESTRICTED'],
} as const
export type Category = keyof typeof categories
export interface AssetValuation {
  kind: Kind
  category: string
  balanceCents: number
  retirementEligible: boolean
  liquidity: Liquidity
}
export function summarizeAssets(rows: AssetValuation[]) {
  let a = new Decimal(0),
    l = new Decimal(0),
    e = new Decimal(0),
    i = new Decimal(0)
  for (const r of rows) {
    if (!Number.isSafeInteger(r.balanceCents) || r.balanceCents < 0) throw new Error('余额无效')
    if (r.kind === 'LIABILITY') l = l.plus(r.balanceCents)
    else {
      a = a.plus(r.balanceCents)
      if (r.retirementEligible) {
        e = e.plus(r.balanceCents)
        if (r.liquidity === 'IMMEDIATE') i = i.plus(r.balanceCents)
      }
    }
  }
  return {
    assetsCents: safeCents(a),
    liabilitiesCents: safeCents(l),
    netWorthCents: safeCents(a.minus(l)),
    eligibleGrossCents: safeCents(e),
    eligibleNetCents: safeCents(e.minus(l)),
    immediateCents: safeCents(i),
  }
}
