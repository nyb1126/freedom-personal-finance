export function monthIndex(m: string): number {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m) || Number(m.slice(0, 4)) < 1)
    throw new Error('月份格式错误')
  return Number(m.slice(0, 4)) * 12 + Number(m.slice(5)) - 1
}
export function addMonths(m: string, n: number): string {
  const x = monthIndex(m) + n
  if (!Number.isInteger(x) || x < 12 || x >= 120000) throw new Error('月份超出范围')
  return String(Math.floor(x / 12)).padStart(4, '0') + '-' + String((x % 12) + 1).padStart(2, '0')
}
export function daysInMonth(m: string): number {
  monthIndex(m)
  const y = Number(m.slice(0, 4)),
    n = Number(m.slice(5))
  return n === 2
    ? y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)
      ? 29
      : 28
    : [4, 6, 9, 11].includes(n)
      ? 30
      : 31
}
export function validDate(d: string): boolean {
  try {
    return (
      /^\d{4}-\d{2}-\d{2}$/.test(d) &&
      Number(d.slice(8)) >= 1 &&
      Number(d.slice(8)) <= daysInMonth(d.slice(0, 7))
    )
  } catch {
    return false
  }
}
export function localDate(d: Date): string {
  return (
    String(d.getFullYear()).padStart(4, '0') +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  )
}
export function ageAt(birth: string, month: string): number {
  return Math.floor((monthIndex(month) - monthIndex(birth)) / 12)
}
export function monthEnd(m: string): string {
  return m + '-' + daysInMonth(m)
}
