import { describe, it, expect } from 'vitest'
import { dayDistance, reminders } from '../../src/domain/reminders'
describe('本地提醒', () => {
  it('跨月和闰日准确', () => {
    expect(dayDistance('2024-02-28', '2024-03-01')).toBe(2)
  })
  it('到期和备份按日期生成', () => {
    const r = reminders(
      [{ id: 'a', name: '测试', active: true, maturityDate: '2026-04-03', category: 'BANK_TERM' }],
      '2026-03-31',
      '2026-02-01T00:00:00.000Z',
      30,
      false,
    )
    expect(r).toHaveLength(3)
    expect(r[0].key).toContain('week')
  })
})
