import { describe, it, expect } from 'vitest'
import { normalizeDate, safeText } from '../../src/services/excel.service'
describe('表格边界', () => {
  it('显式映射日期系统', () => {
    expect(normalizeDate('1', 'EXCEL_1900', '2026-03-31')).toBe('1900-01-01')
    expect(normalizeDate('60', 'EXCEL_1900', '2026-03-31')).toBe('')
    expect(normalizeDate('0', 'EXCEL_1904', '2026-03-31')).toBe('1904-01-01')
    expect(normalizeDate('2024/2/29', 'YMD_SLASH', '2026-03-31')).toBe('2024-02-29')
    expect(normalizeDate('2026-03', 'ISO', '2026-03-15')).toBe('2026-03-15')
  })
  it('导出文本避免公式前缀', () => {
    expect(safeText(' =1+1')).toBe("' =1+1")
    expect(safeText('普通备注')).toBe('普通备注')
  })
})
