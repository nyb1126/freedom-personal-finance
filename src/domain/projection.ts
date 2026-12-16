import { Decimal, rounded, safeCents } from './money'
import { addMonths, ageAt, monthIndex } from './calendar'
export interface Stream {
  name: string
  type: 'SALARY' | 'PENSION' | 'OTHER'
  amountCents: number
  startMonth: string
  endMonth: string | null
  growthBps: number
  priceBasis: 'BASELINE' | 'AT_START'
  memberId?: string | null
}
export interface Event {
  name: string
  type: 'OUTFLOW' | 'INFLOW'
  startMonth: string
  endMonth: string
  frequency: 'ONCE' | 'MONTHLY' | 'ANNUAL'
  amountCents: number
  growthBps: number
  priceBasis: 'BASELINE' | 'AT_START'
  enabled?: boolean
}
export interface Shock {
  id: string
  month: string
  lossBps: number
  enabled: boolean
  name?: string
}
export interface ProjectionInputs {
  referenceBirthMonth: string
  baselineMonth: string
  retirementMonth: string
  endMonth: string
  mode: 'SIMPLE' | 'DETAILED'
  initialAssetCents: number
  workSavingCents: number
  retirementExpenseCents: number
  workReturnBps: number
  retiredReturnBps: number
  inflationBps: number
  savingGrowthBps: number
  reserveCents: number
  workExpenseCents: number
  workExpenseGrowthBps: number
  incomeStreams: Stream[]
  events: Event[]
  shocks: Shock[]
}
export interface MonthlyRow {
  month: string
  ageYears: number
  phase: 'WORK' | 'RETIRED'
  openingCents: number
  shockLossCents: number
  investmentReturnCents: number
  baseInCents: number
  baseOutCents: number
  eventInCents: number
  eventOutCents: number
  paidCents: number
  shortfallCents: number
  closingCents: number
  realClosingCents: number
}
export interface ProjectionResult {
  modelVersion: 1
  rows: MonthlyRow[]
  retirementOpeningCents: number
  retirementOpeningRealCents: number
  firstRetirementBaseExpenseCents: number
  firstShortfallMonth: string | null
  firstZeroBalanceMonth: string | null
  firstBelowReserveMonth: string | null
  finalBalanceCents: number
  totalShortfallCents: number
  totalReturnCents: number
  totalShockLossCents: number
}
const factor = (bps: number, months: number) =>
  new Decimal(1).plus(new Decimal(bps).div(10000)).pow(new Decimal(months).div(12))
const grow = (amount: number, bps: number, months: number) =>
  rounded(new Decimal(amount).mul(factor(bps, months)))
function checkInt(n: number, min: number, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new Error('规划参数超出范围')
}
export function project(p: ProjectionInputs): ProjectionResult {
  const start = monthIndex(p.baselineMonth),
    retire = monthIndex(p.retirementMonth),
    end = monthIndex(p.endMonth)
  monthIndex(p.referenceBirthMonth)
  if (
    start > retire ||
    retire > end ||
    end - start >= 1440 ||
    monthIndex(p.referenceBirthMonth) > start
  )
    throw new Error('规划月份范围无效')
  checkInt(p.initialAssetCents, 0)
  checkInt(p.workSavingCents, -Number.MAX_SAFE_INTEGER)
  checkInt(p.retirementExpenseCents, 0)
  checkInt(p.workExpenseCents, 0)
  checkInt(p.reserveCents, 0)
  for (const n of [p.workReturnBps, p.retiredReturnBps, p.savingGrowthBps, p.workExpenseGrowthBps])
    checkInt(n, -9900, 10000)
  checkInt(p.inflationBps, -500, 3000)
  const range = (a: string, b: string | null) => {
    const x = monthIndex(a),
      y = b === null ? end : monthIndex(b)
    if (x < start || y < x || y > end) throw new Error('事件月份超出规划范围')
  }
  for (const s of p.incomeStreams) {
    range(s.startMonth, s.endMonth)
    checkInt(s.amountCents, 0)
    checkInt(s.growthBps, -9900, 10000)
  }
  for (const e of p.events) {
    range(e.startMonth, e.endMonth)
    checkInt(e.amountCents, 0)
    checkInt(e.growthBps, -9900, 10000)
    if (e.frequency === 'ONCE' && e.endMonth !== e.startMonth) throw new Error('一次事件月份无效')
  }
  for (const s of p.shocks) {
    range(s.month, s.month)
    checkInt(s.lossBps, 0, 10000)
  }
  const rows: MonthlyRow[] = []
  let balance = p.initialAssetCents,
    retirementOpeningCents = 0,
    retirementOpeningRealCents = 0,
    firstRetirementBaseExpenseCents = 0
  let firstShortfallMonth: string | null = null,
    firstZeroBalanceMonth: string | null = balance === 0 ? p.baselineMonth : null,
    firstBelowReserveMonth: string | null = null
  let totalShortfallCents = 0,
    totalReturnCents = 0,
    totalShockLossCents = 0
  const rates = [factor(p.workReturnBps, 1).minus(1), factor(p.retiredReturnBps, 1).minus(1)]
  for (let t = 0; t <= end - start; t++) {
    const month = addMonths(p.baselineMonth, t),
      retired = start + t >= retire,
      openingCents = balance
    if (start + t === retire) {
      retirementOpeningCents = balance
      retirementOpeningRealCents = rounded(new Decimal(balance).div(factor(p.inflationBps, t)))
    }
    let adjusted = balance,
      shockLossCents = 0
    for (const s of p.shocks
      .filter((s) => s.enabled && s.month === month)
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
      const loss = rounded(new Decimal(adjusted).mul(s.lossBps).div(10000))
      adjusted -= loss
      shockLossCents += loss
    }
    const investmentReturnCents = rounded(new Decimal(adjusted).mul(rates[retired ? 1 : 0]))
    let baseInCents = 0,
      baseOutCents = 0,
      eventInCents = 0,
      eventOutCents = 0
    if (p.mode === 'SIMPLE') {
      if (retired) baseOutCents = grow(p.retirementExpenseCents, p.inflationBps, t)
      else {
        const saving = grow(p.workSavingCents, p.savingGrowthBps, t)
        baseInCents = Math.max(0, saving)
        baseOutCents = Math.max(0, -saving)
      }
    } else {
      baseOutCents = retired
        ? grow(p.retirementExpenseCents, p.inflationBps, t)
        : grow(p.workExpenseCents, p.workExpenseGrowthBps, t)
      for (const s of p.incomeStreams) {
        const x = monthIndex(s.startMonth)
        if (start + t >= x && (s.endMonth === null || month <= s.endMonth))
          baseInCents = safeCents(
            new Decimal(baseInCents).plus(
              grow(s.amountCents, s.growthBps, s.priceBasis === 'BASELINE' ? t : start + t - x),
            ),
          )
      }
    }
    if (start + t === retire) firstRetirementBaseExpenseCents = baseOutCents
    for (const e of p.events) {
      const x = monthIndex(e.startMonth),
        delta = start + t - x
      if (
        e.enabled === false ||
        delta < 0 ||
        month > e.endMonth ||
        (e.frequency === 'ONCE' && delta !== 0) ||
        (e.frequency === 'ANNUAL' && delta % 12 !== 0)
      )
        continue
      const amount = grow(e.amountCents, e.growthBps, e.priceBasis === 'BASELINE' ? t : delta)
      if (e.type === 'INFLOW') eventInCents = safeCents(new Decimal(eventInCents).plus(amount))
      else eventOutCents = safeCents(new Decimal(eventOutCents).plus(amount))
    }
    const available = safeCents(
      new Decimal(adjusted).plus(investmentReturnCents).plus(baseInCents).plus(eventInCents),
    )
    const requested = safeCents(new Decimal(baseOutCents).plus(eventOutCents))
    const paidCents = Math.min(available, requested),
      shortfallCents = requested - paidCents
    balance = safeCents(new Decimal(available).minus(paidCents))
    const realClosingCents = rounded(new Decimal(balance).div(factor(p.inflationBps, t + 1)))
    rows.push({
      month,
      ageYears: ageAt(p.referenceBirthMonth, month),
      phase: retired ? 'RETIRED' : 'WORK',
      openingCents,
      shockLossCents,
      investmentReturnCents,
      baseInCents,
      baseOutCents,
      eventInCents,
      eventOutCents,
      paidCents,
      shortfallCents,
      closingCents: balance,
      realClosingCents,
    })
    if (shortfallCents > 0 && !firstShortfallMonth) firstShortfallMonth = month
    if (balance === 0 && !firstZeroBalanceMonth) firstZeroBalanceMonth = month
    if (balance < p.reserveCents && !firstBelowReserveMonth) firstBelowReserveMonth = month
    totalShortfallCents = safeCents(new Decimal(totalShortfallCents).plus(shortfallCents))
    totalReturnCents = safeCents(new Decimal(totalReturnCents).plus(investmentReturnCents))
    totalShockLossCents = safeCents(new Decimal(totalShockLossCents).plus(shockLossCents))
  }
  return {
    modelVersion: 1,
    rows,
    retirementOpeningCents,
    retirementOpeningRealCents,
    firstRetirementBaseExpenseCents,
    firstShortfallMonth,
    firstZeroBalanceMonth,
    firstBelowReserveMonth,
    finalBalanceCents: balance,
    totalShortfallCents,
    totalReturnCents,
    totalShockLossCents,
  }
}
export function annualRows(rows: MonthlyRow[]) {
  const years = new Map<
    string,
    {
      year: string
      start: string
      end: string
      openingCents: number
      closingCents: number
      inCents: number
      outCents: number
      returnCents: number
      shortfallCents: number
    }
  >()
  for (const r of rows) {
    const year = r.month.slice(0, 4),
      v = years.get(year) ?? {
        year,
        start: r.month,
        end: r.month,
        openingCents: r.openingCents,
        closingCents: 0,
        inCents: 0,
        outCents: 0,
        returnCents: 0,
        shortfallCents: 0,
      }
    v.end = r.month
    v.closingCents = r.closingCents
    v.inCents = safeCents(new Decimal(v.inCents).plus(r.baseInCents).plus(r.eventInCents))
    v.outCents = safeCents(new Decimal(v.outCents).plus(r.baseOutCents).plus(r.eventOutCents))
    v.returnCents = safeCents(
      new Decimal(v.returnCents).plus(r.investmentReturnCents).minus(r.shockLossCents),
    )
    v.shortfallCents = safeCents(new Decimal(v.shortfallCents).plus(r.shortfallCents))
    years.set(year, v)
  }
  return [...years.values()]
}
