import { meta, changed, conflict } from '../db/database'
import { type Cashflow, parseRow, checkFlow } from '../db/schema'
import { flowCategories } from '../domain/cashflow'
import { parseMoney, sumCents } from '../domain/money'
import { validDate, daysInMonth, monthIndex } from '../domain/calendar'
import { ledger } from './ledger.service'
export interface Cell {
  text: string
  cached: boolean
  invalid: boolean
}
export interface Sheet {
  name: string
  rows: Cell[][]
}
export interface WorkbookData {
  sheets: Sheet[]
  hash: string
}
const encoder = new TextEncoder()
async function hash(data: BufferSource) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')
}
function csv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [],
    field = '',
    quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = !quoted
    } else if (c === ',' && !quoted) {
      row.push(field)
      field = ''
    } else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += c
  }
  if (quoted) throw new Error('CSV 引号未闭合')
  if (field || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows
}
function zipGuard(buffer: ArrayBuffer) {
  const v = new DataView(buffer),
    len = v.byteLength
  let end = -1
  for (let i = len - 22; i >= Math.max(0, len - 65557); i--)
    if (v.getUint32(i, true) === 0x06054b50) {
      end = i
      break
    }
  if (end < 0) throw new Error('Excel 文件格式无效')
  const count = v.getUint16(end + 10, true)
  let pos = v.getUint32(end + 16, true),
    total = 0
  if (count > 10000) throw new Error('文件内容过多')
  for (let i = 0; i < count; i++) {
    if (pos + 46 > len || v.getUint32(pos, true) !== 0x02014b50) throw new Error('压缩目录无效')
    if (v.getUint16(pos + 8, true) & 1) throw new Error('不支持加密工作簿')
    total += v.getUint32(pos + 24, true)
    if (total > 100 * 1024 * 1024) throw new Error('解压后文件超过限制')
    pos +=
      46 + v.getUint16(pos + 28, true) + v.getUint16(pos + 30, true) + v.getUint16(pos + 32, true)
  }
}
export async function readWorkbook(file: File): Promise<WorkbookData> {
  if (file.size > 20 * 1024 * 1024) throw new Error('文件超过 20 MB')
  const buffer = await file.arrayBuffer(),
    sourceHash = await hash(buffer)
  let sheets: Sheet[]
  if (/\.csv$/i.test(file.name)) {
    const rows = csv(new TextDecoder().decode(buffer).replace(/^\uFEFF/, ''))
    sheets = [
      {
        name: 'CSV',
        rows: rows.map((r) => r.map((text) => ({ text, cached: false, invalid: false }))),
      },
    ]
  } else if (/\.xlsx$/i.test(file.name)) {
    zipGuard(buffer)
    const Excel = (await import('exceljs')).default
    const book = new Excel.Workbook()
    await book.xlsx.load(buffer)
    sheets = book.worksheets.map((ws) => {
      const rows: Cell[][] = []
      if (ws.rowCount > 50001 || ws.columnCount > 512) throw new Error('工作表超出行列限制')
      for (let r = 1; r <= ws.rowCount; r++) {
        const row: Cell[] = []
        for (let c = 1; c <= ws.columnCount; c++) {
          const value = ws.getCell(r, c).value
          let text = '',
            cached = false,
            invalid = false
          if (value instanceof Date) text = value.toISOString().slice(0, 10)
          else if (typeof value === 'string' || typeof value === 'number') text = String(value)
          else if (value && typeof value === 'object') {
            if ('formula' in value || 'sharedFormula' in value) {
              cached = true
              const result = 'result' in value ? value.result : undefined
              if (typeof result === 'number' && Number.isFinite(result)) text = String(result)
              else invalid = true
            } else if ('richText' in value) text = value.richText.map((x) => x.text).join('')
            else invalid = true
          }
          row.push({ text, cached, invalid })
        }
        rows.push(row)
      }
      return { name: ws.name, rows }
    })
  } else throw new Error('仅支持 xlsx 或 csv')
  if (sheets.some((s) => s.rows.length > 50001)) throw new Error('行数超过限制')
  return { sheets, hash: sourceHash }
}
export interface Mapping {
  mode: 'LONG' | 'WIDE'
  header: number
  dateCol: number
  ownerCol: number
  typeCol: number
  amountCol: number
  noteCol: number
  dateFormat: 'ISO' | 'YMD_SLASH' | 'MDY' | 'DMY' | 'EXCEL_1900' | 'EXCEL_1904'
  year: string
  firstMonthCol: number
  ownerMap: Record<string, string>
  typeMap: Record<string, string>
  wideMap: Record<string, { owner: string; category: string }>
}
export function normalizeDate(raw: string, format: Mapping['dateFormat'], today: string): string {
  if (format === 'ISO') return /^\d{4}-\d{2}$/.test(raw) ? monthDate(raw, today) : raw
  if (format === 'EXCEL_1900' || format === 'EXCEL_1904') {
    if (!/^\d+$/.test(raw)) return ''
    const serial = Number(raw)
    if (
      !Number.isSafeInteger(serial) ||
      serial > 2958465 ||
      (format === 'EXCEL_1900' && serial === 60)
    )
      return ''
    const epoch = format === 'EXCEL_1904' ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 31)
    const days = format === 'EXCEL_1900' && serial > 60 ? serial - 1 : serial
    const date = new Date(epoch + days * 86400000)
    return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : ''
  }
  const parts = raw.split('/')
  if (parts.length !== 3 || parts.some((p) => !/^\d+$/.test(p))) return ''
  const [y, m, d] =
    format === 'YMD_SLASH'
      ? parts
      : format === 'MDY'
        ? [parts[2], parts[0], parts[1]]
        : [parts[2], parts[1], parts[0]]
  return y.padStart(4, '0') + '-' + m.padStart(2, '0') + '-' + d.padStart(2, '0')
}
export interface Prepared {
  row: number
  col: number
  flow: Cashflow | null
  error: string
  cached: boolean
  duplicate: string | null
  suspected: string | null
  revision: unknown
}
export async function prepare(
  sheet: Sheet,
  sourceHash: string,
  m: Mapping,
  service = ledger,
): Promise<Prepared[]> {
  const d = await service.read()
  if (!d.household) throw new Error('账本不存在')
  const hid = d.household.id,
    today = service.today(),
    out: Prepared[] = []
  const byKey = new Map(d.cashflows.filter((f) => f.importKey).map((f) => [f.importKey!, f.id]))
  const byValue = new Map(
    d.cashflows
      .filter((f) => f.kind === 'INCOME')
      .map((f) => [
        JSON.stringify([f.month, f.ownerMemberId, f.categoryCode, f.amountCents]),
        f.id,
      ]),
  )
  const add = async (
    r: number,
    c: number,
    date: string,
    owner: string,
    category: string,
    cell: Cell,
    note: string,
  ) => {
    if (!cell.text.trim() && !cell.invalid) return
    const result: Prepared = {
      row: r + 1,
      col: c + 1,
      flow: null,
      error: '',
      cached: cell.cached,
      duplicate: null,
      suspected: null,
      revision: d.settings.find((s) => s.key === 'dataRevision')?.value,
    }
    try {
      if (cell.invalid) throw new Error('公式无数值缓存或单元格无效')
      const amount = parseMoney(cell.text)
      if (amount === 0) return
      if (!validDate(date) || date > today) throw new Error('日期无效或属于未来')
      if (!flowCategories.INCOME[category]) throw new Error('未映射收入分类')
      if (!owner || (owner !== 'HOUSEHOLD' && !d.members.some((x) => x.id === owner && x.active)))
        throw new Error('未映射成员')
      const importKey = await hash(
        encoder.encode(
          JSON.stringify([hid, sourceHash, sheet.name, r, c, owner, category, date.slice(0, 7)]),
        ),
      )
      const f: Cashflow = {
        ...meta(hid),
        date,
        month: date.slice(0, 7),
        kind: 'INCOME',
        categoryCode: category,
        ownerType: owner === 'HOUSEHOLD' ? 'HOUSEHOLD' : 'MEMBER',
        ownerMemberId: owner === 'HOUSEHOLD' ? null : owner,
        amountCents: amount,
        note: note.slice(0, 500) || null,
        source: 'IMPORT',
        importKey,
        fromAccountId: null,
        toAccountId: null,
        summary: true,
      }
      checkFlow(f, d.members, today)
      result.flow = f
      result.duplicate = byKey.get(importKey) ?? null
      result.suspected =
        byValue.get(JSON.stringify([f.month, f.ownerMemberId, category, amount])) ?? null
    } catch (e) {
      result.error = e instanceof Error ? e.message : '无效记录'
    }
    out.push(result)
  }
  const text = (row: Cell[], col: number) => row[col]?.text.trim() ?? ''
  for (let r = m.header; r < sheet.rows.length; r++) {
    const row = sheet.rows[r]
    if (m.mode === 'LONG') {
      const raw = text(row, m.dateCol),
        date = normalizeDate(raw, m.dateFormat, today)
      if (/合计|总计|total/i.test(text(row, m.ownerCol))) continue
      const cell = row[m.amountCol]
      if (cell)
        await add(
          r,
          m.amountCol,
          date,
          m.ownerMap[text(row, m.ownerCol)] ?? '',
          m.typeMap[text(row, m.typeCol)] ?? '',
          cell,
          text(row, m.noteCol),
        )
    } else {
      const label = text(row, m.ownerCol),
        mapping = m.wideMap[label]
      if (!mapping || /合计|总计|total/i.test(label)) continue
      for (let n = 0; n < 12; n++) {
        const month = m.year + '-' + String(n + 1).padStart(2, '0')
        monthIndex(month)
        const cell = row[m.firstMonthCol + n]
        if (cell)
          await add(
            r,
            m.firstMonthCol + n,
            monthDate(month, today),
            mapping.owner,
            mapping.category,
            cell,
            '',
          )
      }
    }
    if (out.length > 50000) throw new Error('导入记录超过 50,000 条')
  }
  return out
}
function monthDate(month: string, today: string) {
  try {
    return month === today.slice(0, 7) ? today : month + '-' + daysInMonth(month)
  } catch {
    return ''
  }
}
export async function commitImport(
  rows: Prepared[],
  filename: string,
  sourceHash: string,
  replace: Record<number, string>,
  service = ledger,
) {
  const db = service.db,
    h = await service.household()
  if (!h) throw new Error('账本不存在')
  await db.write(async () => {
    const revision = (await db.all('settings')).find((s) => s.key === 'dataRevision')?.value
    if (rows.some((r) => r.revision !== revision)) conflict()
    const members = await db.all('members'),
      existing = await db.all('cashflows'),
      keys = new Set(existing.flatMap((f) => (f.importKey ? [f.importKey] : []))),
      months = new Set<string>()
    const insert: Cashflow[] = [],
      remove: string[] = []
    for (let i = 0; i < rows.length; i++) {
      const f = rows[i].flow
      if (!f || rows[i].error || keys.has(f.importKey!)) continue
      checkFlow(f, members, service.today())
      const target = replace[i]
      if (rows[i].suspected && !target) continue
      if (target) {
        const old = existing.find((x) => x.id === target)
        if (!old || old.id !== rows[i].suspected || remove.includes(old.id))
          throw new Error('替换记录已变化，请重新预览')
        months.add(old.month)
        remove.push(old.id)
      }
      insert.push(parseRow('cashflows', f))
      keys.add(f.importKey!)
      months.add(f.month)
    }
    await db.t('cashflows').bulkDelete(remove)
    if (insert.length) await db.t('cashflows').bulkAdd(insert)
    for (const month of months) {
      const old = await db
        .t('monthClosings')
        .where('[householdId+month]')
        .equals([h.id, month])
        .first()
      await db.put(
        'monthClosings',
        old
          ? changed({ ...old, status: 'DRAFT', confirmedAt: null })
          : { ...meta(h.id), month, status: 'DRAFT', confirmedAt: null },
      )
    }
    await db.add('importBatches', {
      ...meta(h.id),
      filename: filename.slice(0, 255),
      sourceHash,
      importedAt: new Date().toISOString(),
      rowCount: insert.length,
      format: 'XLSX_CSV',
      note: null,
    })
  })
}
export function safeText(s: string) {
  return /^[\s]*[=+@\-\t\r]/.test(s) ? "'" + s : s
}
export async function exportWorkbook(year: string) {
  const d = await ledger.read(),
    items = await ledger.snapshotItems(),
    Excel = (await import('exceljs')).default,
    book = new Excel.Workbook()
  const flows = book.addWorksheet('收支明细（元）')
  flows.addRow(['日期', '成员', '类型', '分类', '金额（元）', '备注'])
  for (const f of d.cashflows.filter((f) => f.month.startsWith(year + '-')))
    flows.addRow([
      f.date,
      safeText(d.members.find((m) => m.id === f.ownerMemberId)?.name ?? '家庭共有'),
      f.kind,
      f.categoryCode,
      f.amountCents / 100,
      safeText(f.note ?? ''),
    ])
  const salary = book.addWorksheet('工资台账（元）')
  salary.addRow(['成员', ...Array.from({ length: 12 }, (_, i) => i + 1 + '月'), '全年收入'])
  for (const m of [...d.members, { id: null, name: '家庭共有' }]) {
    const income = d.cashflows.filter(
      (f) => f.kind === 'INCOME' && f.ownerMemberId === m.id && f.month.startsWith(year + '-'),
    )
    salary.addRow([
      safeText(m.name),
      ...Array.from(
        { length: 12 },
        (_, i) =>
          sumCents(
            income
              .filter(
                (f) =>
                  f.month === year + '-' + String(i + 1).padStart(2, '0') &&
                  f.categoryCode === 'SALARY',
              )
              .map((f) => f.amountCents),
          ) / 100,
      ),
      sumCents(income.map((f) => f.amountCents)) / 100,
    ])
  }
  const accounts = book.addWorksheet('账户（元）')
  accounts.addRow(['名称', '类别', '归属', '余额（元）', '日期'])
  for (const a of d.accounts)
    accounts.addRow([
      safeText(a.name),
      a.category,
      safeText(d.members.find((m) => m.id === a.ownerMemberId)?.name ?? '家庭共有'),
      a.balanceCents / 100,
      a.balanceDate,
    ])
  const snapshots = book.addWorksheet('快照（元）')
  snapshots.addRow(['月份', '版本', '状态', '账户', '余额（元）'])
  for (const s of d.snapshots.filter((s) => s.month.startsWith(year + '-')))
    for (const i of items.filter((i) => i.snapshotId === s.id))
      snapshots.addRow([
        s.month,
        s.revision,
        s.state,
        safeText(i.nameAtSnapshot),
        i.balanceCents / 100,
      ])
  const summary = book.addWorksheet('年度汇总（元）')
  summary.addRow(['月份', '收入', '消费', '净储蓄', '状态'])
  const { summarizeCashflows } = await import('../domain/cashflow')
  for (let i = 1; i <= 12; i++) {
    const month = year + '-' + String(i).padStart(2, '0'),
      t = summarizeCashflows(d.cashflows.filter((f) => f.month === month))
    summary.addRow([
      month,
      t.incomeCents / 100,
      t.expenseCents / 100,
      t.savingCents / 100,
      d.monthClosings.find((c) => c.month === month)?.status ?? '未录入',
    ])
  }
  const buffer = await book.xlsx.writeBuffer()
  return new Blob([new Uint8Array(buffer)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}
