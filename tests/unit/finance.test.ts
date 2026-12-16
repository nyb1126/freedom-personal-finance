import { describe, it, expect } from 'vitest'
import fixture from '../../finance-fixtures.json'
import { summarizeAssets, type AssetValuation } from '../../src/domain/assets'
import { summarizeCashflows, type FlowKind } from '../../src/domain/cashflow'
import { project, type ProjectionInputs } from '../../src/domain/projection'
import { parseMoney } from '../../src/domain/money'
import { addMonths, ageAt, validDate } from '../../src/domain/calendar'
describe('固定财务向量', () => {
  for (const f of fixture.assets)
    it(f.id, () => expect(summarizeAssets(f.input as AssetValuation[])).toEqual(f.expected))
  for (const f of fixture.cashflow)
    it(f.id, () =>
      expect(summarizeCashflows(f.input as { kind: FlowKind; amountCents: number }[])).toEqual(
        f.expected,
      ),
    )
  for (const f of fixture.projection)
    it(f.id, () => {
      const input = { ...fixture.projectionDefaults, ...f.input } as unknown as ProjectionInputs
      const result = project(input)
      expect(result).toEqual(f.expected)
      for (const r of result.rows) {
        expect(
          r.openingCents -
            r.shockLossCents +
            r.investmentReturnCents +
            r.baseInCents +
            r.eventInCents -
            r.paidCents,
        ).toBe(r.closingCents)
        expect(r.baseOutCents + r.eventOutCents - r.paidCents).toBe(r.shortfallCents)
        expect(r.closingCents).toBeGreaterThanOrEqual(0)
      }
    })
  it('增加初始资产不会提前出现资金不足，结果可重复', () => {
    const base = {
      ...fixture.projectionDefaults,
      retirementMonth: '2026-01',
      endMonth: '2030-12',
      retirementExpenseCents: 10000,
      retiredReturnBps: 300,
      inflationBps: 200,
    } as ProjectionInputs
    let previous = -1
    for (let amount = 0; amount <= 500000; amount += 10000) {
      const input = { ...base, initialAssetCents: amount }
      const result = project(input)
      expect(project(input)).toEqual(result)
      const first = result.rows.findIndex((row) => row.shortfallCents > 0)
      const index = first < 0 ? Infinity : first
      expect(index).toBeGreaterThanOrEqual(previous)
      previous = index
      result.rows.forEach((row, i) => {
        if (i > 0) expect(row.openingCents).toBe(result.rows[i - 1].closingCents)
        expect(row.shockLossCents).toBeLessThanOrEqual(row.openingCents)
        expect(row.paidCents).toBeGreaterThanOrEqual(0)
        expect(row.shortfallCents).toBeGreaterThanOrEqual(0)
      })
    }
  })
  it('拒绝超范围规划参数', () => {
    const base = fixture.projectionDefaults as ProjectionInputs
    expect(() => project({ ...base, initialAssetCents: Number.MAX_SAFE_INTEGER + 1 })).toThrow()
    expect(() => project({ ...base, retiredReturnBps: 10001 })).toThrow()
    expect(() => project({ ...base, endMonth: '2200-01' })).toThrow()
  })
  it('拒绝非法金额', () => {
    for (const v of ['', '-1', 'NaN', '1.234', '1,23']) expect(() => parseMoney(v)).toThrow()
    expect(parseMoney('1,234.56')).toBe(123456)
  })
  it('日历边界', () => {
    expect(addMonths('2024-12', 1)).toBe('2025-01')
    expect(validDate('2024-02-29')).toBe(true)
    expect(validDate('2023-02-29')).toBe(false)
    expect(ageAt('1996-12', '2026-11')).toBe(29)
  })
})

