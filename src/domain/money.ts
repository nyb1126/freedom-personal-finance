import Decimal from 'decimal.js'
Decimal.set({ precision: 48, rounding: Decimal.ROUND_HALF_UP })
export { Decimal }
export const MAX_ENTRY_CENTS = 1_000_000_000_000
export function safeCents(value: Decimal.Value): number {
  const d = new Decimal(value)
  if (!d.isFinite() || !d.isInteger() || d.abs().gt(Number.MAX_SAFE_INTEGER))
    throw new Error('金额超出安全范围')
  return d.toNumber()
}
export function rounded(value: Decimal.Value): number {
  return safeCents(new Decimal(value).toDecimalPlaces(0, Decimal.ROUND_HALF_UP))
}
export function parseMoney(input: string, signed = false): number {
  const s = input.trim()
  if (
    !(
      signed
        ? /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/
        : /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/
    ).test(s)
  )
    throw new Error('请输入最多两位小数的有效金额')
  const n = new Decimal(s.replaceAll(',', '')).mul(100)
  if (n.abs().gt(MAX_ENTRY_CENTS)) throw new Error('单笔金额超出范围')
  return safeCents(n)
}
export function formatMoney(cents: number): string {
  return new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY' }).format(
    safeCents(cents) / 100,
  )
}
export function moneyInput(cents: number): string {
  return new Decimal(safeCents(cents)).div(100).toFixed(2)
}
export function sumCents(values: Iterable<number>): number {
  let total = new Decimal(0)
  for (const value of values) total = total.plus(safeCents(value))
  return safeCents(total)
}
