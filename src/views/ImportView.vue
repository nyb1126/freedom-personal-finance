<script setup lang="ts">
import { ref, reactive, computed, watch } from 'vue'
import { useAppStore } from '../stores/app'
import { ledger } from '../services/ledger.service'
import {
  readWorkbook,
  prepare,
  commitImport,
  exportWorkbook,
  type WorkbookData,
  type Mapping,
  type Prepared,
} from '../services/excel.service'
import { flowCategories } from '../domain/cashflow'
const app = useAppStore(),
  d = app.data!
const book = ref<WorkbookData | null>(null),
  sheet = ref(0),
  filename = ref(''),
  preview = ref<Prepared[]>([]),
  error = ref(''),
  replacements = reactive<Record<number, string>>({}),
  ready = ref(false)
const m = reactive<Mapping>({
  mode: 'LONG',
  header: 1,
  dateCol: 0,
  ownerCol: 1,
  typeCol: 2,
  amountCol: 3,
  noteCol: 4,
  dateFormat: 'ISO',
  year: ledger.today().slice(0, 4),
  firstMonthCol: 1,
  ownerMap: Object.create(null) as Record<string, string>,
  typeMap: Object.create(null) as Record<string, string>,
  wideMap: Object.create(null) as Mapping['wideMap'],
})
const selected = computed(() => book.value?.sheets[sheet.value])
const columns = computed(() =>
  Array.from(
    {
      length: Math.min(
        512,
        Math.max(0, ...(selected.value?.rows.slice(0, 20).map((r) => r.length) ?? [])),
      ),
    },
    (_, i) => ({
      index: i,
      label: String(i + 1) + ' · ' + (selected.value?.rows[m.header - 1]?.[i]?.text ?? ''),
    }),
  ),
)
const owners = computed(() => [
  ...new Set(
    (selected.value?.rows.slice(m.header) ?? [])
      .map((r) => r[m.ownerCol]?.text.trim())
      .filter((x): x is string => !!x && !/合计|总计|total/i.test(x)),
  ),
])
const types = computed(() => [
  ...new Set(
    (selected.value?.rows.slice(m.header) ?? [])
      .map((r) => r[m.typeCol]?.text.trim())
      .filter((x): x is string => !!x),
  ),
])
watch([sheet, () => m.header, () => m.ownerCol], () => {
  m.ownerMap = Object.create(null)
  m.typeMap = Object.create(null)
  m.wideMap = Object.create(null)
})
watch(
  m,
  () => {
    ready.value = false
  },
  { deep: true },
)
async function pick(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  error.value = ''
  book.value = null
  ready.value = false
  await app.run(async () => {
    book.value = await readWorkbook(file)
    filename.value = file.name
    sheet.value = 0
  }, '文件已解析，请映射字段')
}
async function check() {
  error.value = ''
  ready.value = false
  if (!selected.value || !book.value) return
  try {
    if (!Number.isInteger(m.header) || m.header < 0 || !/^\d{4}$/.test(m.year))
      throw new Error('标题行或年份无效')
    preview.value = await prepare(selected.value, book.value.hash, m)
    for (const k of Object.keys(replacements)) delete replacements[Number(k)]
    ready.value = true
  } catch (e) {
    error.value = e instanceof Error ? e.message : '预览失败'
  }
}
const count = computed(
  () => preview.value.filter((r) => r.flow && !r.error && !r.duplicate && !r.suspected).length,
)
async function commit() {
  if (!book.value || !ready.value || !window.confirm('将按预览写入收入记录？重复记录默认跳过。'))
    return
  if (
    await app.run(
      () => commitImport(preview.value, filename.value, book.value!.hash, replacements),
      '导入完成',
    )
  ) {
    ready.value = false
    preview.value = []
    book.value = null
  }
}
async function exportFile() {
  const year = window.prompt('导出年份', ledger.today().slice(0, 4))
  if (!year || !/^\d{4}$/.test(year)) return
  if (!window.confirm('Excel 包含明文财务数据，确定导出？')) return
  await app.run(async () => {
    const blob = await exportWorkbook(year),
      url = URL.createObjectURL(blob),
      a = document.createElement('a')
    a.href = url
    a.download = 'Freedom-' + year + '.xlsx'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }, 'Excel 已交给浏览器保存')
}
</script>
<template>
  <div class="page-head">
    <div>
      <div class="eyebrow">LOCAL IMPORT</div>
      <h1>Excel 导入与导出</h1>
    </div>
    <RouterLink to="/settings" class="button">返回设置</RouterLink>
  </div>
  <section class="panel stack">
    <h2>导出财务表格</h2>
    <p class="muted">导出收支、工资、账户、快照和年度汇总。表格不能代替完整加密备份。</p>
    <button @click="exportFile">导出 Excel</button>
  </section>
  <section class="panel stack">
    <h2>导入工资与其他收入</h2>
    <label
      >选择本地 XLSX 或 CSV（最多 20 MB）<input type="file" accept=".xlsx,.csv" @change="pick"
    /></label>
    <template v-if="book && selected">
      <div class="form-grid">
        <label
          >工作表<select v-model="sheet">
            <option v-for="(s, i) in book.sheets" :key="s.name" :value="i">{{ s.name }}</option>
          </select></label
        >
        <label
          >格式<select v-model="m.mode">
            <option value="LONG">长表</option>
            <option value="WIDE">月份横表</option>
          </select></label
        >
        <label
          >标题行号（无标题填0）<input
            v-model.number="m.header"
            type="number"
            min="0"
            :max="selected.rows.length"
        /></label>
        <label v-if="m.mode === 'WIDE'">年份<input v-model="m.year" maxlength="4" /></label>
      </div>
      <div class="form-grid">
        <label
          >{{ m.mode === 'LONG' ? '成员列' : '行名称列'
          }}<select v-model="m.ownerCol">
            <option v-for="c in columns" :key="c.index" :value="c.index">{{ c.label }}</option>
          </select></label
        >
        <template v-if="m.mode === 'LONG'">
          <label
            >日期或月份列<select v-model="m.dateCol">
              <option v-for="c in columns" :key="c.index" :value="c.index">{{ c.label }}</option>
            </select></label
          >
          <label
            >日期格式<select v-model="m.dateFormat">
              <option value="ISO">YYYY-MM-DD / YYYY-MM</option>
              <option value="YMD_SLASH">年/月/日</option>
              <option value="MDY">月/日/年</option>
              <option value="DMY">日/月/年</option>
              <option value="EXCEL_1900">Excel 1900 序号</option>
              <option value="EXCEL_1904">Excel 1904 序号</option>
            </select></label
          >
          <label
            >类型列<select v-model="m.typeCol">
              <option v-for="c in columns" :key="c.index" :value="c.index">{{ c.label }}</option>
            </select></label
          >
          <label
            >金额列<select v-model="m.amountCol">
              <option v-for="c in columns" :key="c.index" :value="c.index">{{ c.label }}</option>
            </select></label
          >
          <label
            >备注列<select v-model="m.noteCol">
              <option :value="-1">无</option>
              <option v-for="c in columns" :key="c.index" :value="c.index">{{ c.label }}</option>
            </select></label
          >
        </template>
        <label v-else
          >一月所在列（之后连续 12 列）<select v-model="m.firstMonthCol">
            <option v-for="c in columns" :key="c.index" :value="c.index">{{ c.label }}</option>
          </select></label
        >
      </div>
      <h3>成员与分类映射</h3>
      <div v-for="o in owners" :key="o" class="form-grid">
        <span>{{ o }}</span>
        <label v-if="m.mode === 'LONG'"
          >归属<select v-model="m.ownerMap[o]">
            <option :value="undefined">请选择</option>
            <option value="HOUSEHOLD">家庭共有</option>
            <option v-for="p in d.members.filter((x) => x.active)" :key="p.id" :value="p.id">
              {{ p.name }}
            </option>
          </select></label
        >
        <template v-else
          ><label
            >归属<select
              :value="m.wideMap[o]?.owner ?? ''"
              @change="
                m.wideMap[o] = {
                  owner: ($event.target as HTMLSelectElement).value,
                  category: m.wideMap[o]?.category ?? '',
                }
              "
            >
              <option value="">请选择</option>
              <option value="HOUSEHOLD">家庭共有</option>
              <option v-for="p in d.members.filter((x) => x.active)" :key="p.id" :value="p.id">
                {{ p.name }}
              </option>
            </select></label
          >
          <label
            >收入类别<select
              :value="m.wideMap[o]?.category ?? ''"
              @change="
                m.wideMap[o] = {
                  owner: m.wideMap[o]?.owner ?? '',
                  category: ($event.target as HTMLSelectElement).value,
                }
              "
            >
              <option value="">请选择</option>
              <option v-for="(label, k) in flowCategories.INCOME" :key="k" :value="k">
                {{ label }}
              </option>
            </select></label
          ></template
        >
      </div>
      <template v-if="m.mode === 'LONG'"
        ><label v-for="t in types" :key="t"
          >{{ t }} 的收入分类<select v-model="m.typeMap[t]">
            <option :value="undefined">请选择</option>
            <option v-for="(label, k) in flowCategories.INCOME" :key="k" :value="k">
              {{ label }}
            </option>
          </select></label
        ></template
      >
      <button @click="check">生成预览</button>
    </template>
    <p v-if="error" class="error">{{ error }}</p>
  </section>
  <section v-if="ready" class="panel stack">
    <h2>导入预览</h2>
    <p>
      共 {{ preview.length }} 条，直接新增 {{ count }} 条，错误
      {{ preview.filter((x) => x.error).length }} 条，重复或疑似重复
      {{ preview.filter((x) => x.duplicate || x.suspected).length }} 条。
    </p>
    <p class="muted small">公式仅使用缓存数值。前 20 条及全部错误列于下方。</p>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>位置</th>
            <th>金额</th>
            <th>状态</th>
            <th>处理</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(r, i) in preview" v-show="i < 20 || !!r.error || !!r.suspected" :key="i">
            <td>{{ r.row }} 行 {{ r.col }} 列</td>
            <td>{{ r.flow ? app.money(r.flow.amountCents) : '—' }}</td>
            <td>
              {{
                r.error ||
                (r.duplicate
                  ? '重复，跳过'
                  : r.suspected
                    ? '疑似重复'
                    : r.cached
                      ? '使用公式缓存'
                      : '新增')
              }}
            </td>
            <td>
              <select
                v-if="r.suspected && !r.duplicate"
                :value="replacements[i] ?? ''"
                @change="replacements[i] = ($event.target as HTMLSelectElement).value"
              >
                <option value="">跳过</option>
                <option :value="r.suspected">替换对应记录</option>
              </select>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <button class="primary" :disabled="app.busy" @click="commit">确认导入</button>
  </section>
</template>
