import 'fake-indexeddb/auto'
import { describe, it, expect } from 'vitest'
import { FreedomDB } from '../../src/db/database'
import { LedgerService } from '../../src/services/ledger.service'
import { prepare, commitImport, type Mapping, type Sheet } from '../../src/services/excel.service'
describe('收入导入', () => {
  it('重复文件跳过，修改后需重新预览，确认月份回到草稿', async () => {
    const db = new FreedomDB('freedom-test-' + crypto.randomUUID()),
      ledger = new LedgerService(db, () => '2026-03-31')
    try {
      const h = await ledger.init('测试', '本人', '1996-01')
      const sheet: Sheet = {
        name: '收入',
        rows: [
          ['日期', '成员', '类型', '金额'],
          ['2026-02', '本人', '工资', '1234.56'],
          ['2026-04', '本人', '工资', '10'],
          ['2026-02', '合计', '工资', '1234.56'],
        ].map((r) => r.map((text) => ({ text, cached: false, invalid: false }))),
      }
      const mapping: Mapping = {
        mode: 'LONG',
        header: 1,
        dateCol: 0,
        ownerCol: 1,
        typeCol: 2,
        amountCol: 3,
        noteCol: -1,
        dateFormat: 'ISO',
        year: '2026',
        firstMonthCol: 0,
        ownerMap: { 本人: h.referenceMemberId },
        typeMap: { 工资: 'SALARY' },
        wideMap: {},
      }
      const first = await prepare(sheet, 'hash1', mapping, ledger)
      expect(first.filter((r) => r.error)).toHaveLength(1)
      await ledger.confirmMonth('2026-02')
      await expect(commitImport(first, 'test.csv', 'hash1', {}, ledger)).rejects.toThrow('其他窗口')
      const fresh = await prepare(sheet, 'hash1', mapping, ledger)
      await commitImport(fresh, 'test.csv', 'hash1', {}, ledger)
      expect(await db.all('cashflows')).toHaveLength(1)
      expect((await db.all('monthClosings'))[0].status).toBe('DRAFT')
      const repeat = await prepare(sheet, 'hash1', mapping, ledger)
      expect(repeat[0].duplicate).toBeTruthy()
      await commitImport(repeat, 'test.csv', 'hash1', {}, ledger)
      expect(await db.all('cashflows')).toHaveLength(1)
      const edited = await prepare(sheet, 'hash2', mapping, ledger)
      expect(edited[0].suspected).toBeTruthy()
      await commitImport(edited, 'test.csv', 'hash2', { 0: edited[0].suspected! }, ledger)
      expect(await db.all('cashflows')).toHaveLength(1)
    } finally {
      await db.delete()
    }
  })
})
