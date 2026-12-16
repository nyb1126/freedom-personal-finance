import { test, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
async function initialize(page: Page) {
  await page.goto('/?testDb=' + randomUUID())
  await expect(page.getByRole('heading', { name: '家庭资料' })).toBeVisible()
  await page.getByLabel('家庭名称').fill('测试家庭')
  await page.getByLabel('本人昵称').fill('测试成员')
  await page.getByLabel('出生年月').fill('1990-01')
  await page.getByRole('button', { name: '下一步' }).click()
  await page.getByRole('button', { name: '下一步' }).click()
  await page.getByRole('button', { name: '创建账本' }).click()
  await expect(page.getByRole('heading', { name: '财务概览' })).toBeVisible()
}
test('账户录入与收支在刷新后保留', async ({ page }) => {
  await initialize(page)
  await page.getByRole('link', { name: '添加账户' }).first().click()
  await page.getByLabel('账户名称').fill('测试存款')
  await page.getByLabel('余额', { exact: true }).fill('1234.56')
  await page.getByRole('button', { name: '保存账户' }).click()
  await expect(page.getByText('测试存款')).toBeVisible()
  await page.reload()
  await expect(page.getByText('测试存款')).toBeVisible()
  await page.getByRole('link', { name: '收支', exact: true }).first().click()
  await page.getByRole('button', { name: '添加记录' }).click()
  await page.getByLabel('金额', { exact: true }).fill('2000')
  await page.getByRole('button', { name: '保存记录' }).click()
  await expect(page.getByText('工资', { exact: true })).toBeVisible()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: '确认本月完整' }).click()
  await expect(page.getByText('已确认', { exact: true })).toBeVisible()
})
test('账户可从资产列表编辑并删除无历史引用的记录', async ({ page }) => {
  await initialize(page)
  await page.getByRole('link', { name: '添加账户' }).first().click()
  await page.getByLabel('账户名称').fill('待维护账户')
  await page.getByLabel('余额', { exact: true }).fill('850.35')
  await page.getByRole('button', { name: '保存账户' }).click()

  const row = page.getByRole('row', { name: /待维护账户/ })
  await row.getByRole('link', { name: '编辑' }).click()
  await expect(page.getByRole('heading', { name: '编辑账户' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '账户历史快照' })).toBeVisible()
  await page.getByLabel('账户名称').fill('已编辑账户')
  await page.getByRole('button', { name: '保存账户' }).click()
  await expect(page.getByRole('row', { name: /已编辑账户/ })).toBeVisible()

  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('row', { name: /已编辑账户/ }).getByRole('button', { name: '删除' }).click()
  await expect(page.getByText('暂无匹配账户')).toBeVisible()
})
test('移动布局与金额隐藏', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await initialize(page)
  await page.getByRole('button', { name: '隐藏金额' }).click()
  await expect(page.getByRole('button', { name: '显示金额' })).toBeVisible()
  const sizes = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: window.innerWidth,
  }))
  expect(sizes.scroll).toBeLessThanOrEqual(sizes.width)
  await page.getByRole('link', { name: '资产', exact: true }).click()
  await expect(page.getByRole('heading', { name: '资产账户' })).toBeVisible()
})
test('生产 PWA 缓存完成后离线打开核心页面', async ({ page, context }) => {
  await initialize(page)
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: '财务概览' })).toBeVisible()
  await page.getByRole('link', { name: '规划', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: '退休规划' })).toBeVisible()
  await page.getByRole('link', { name: '我的', exact: true }).first().click()
  await page.getByRole('link', { name: '加密备份与恢复' }).click()
  await expect(page.getByRole('heading', { name: '备份与恢复' })).toBeVisible()
})
test('规划保存与收入文件映射', async ({ page }) => {
  await initialize(page)
  await page.getByRole('link', { name: '规划', exact: true }).first().click()
  await page.getByRole('link', { name: '新建方案' }).click()
  await page.getByLabel('初始资金', { exact: true }).fill('100000')
  await page.getByLabel('工作期月净储蓄').fill('1000')
  await page.getByLabel('退休月生活费').fill('5000')
  await page.getByRole('button', { name: '预览模拟' }).click()
  await expect(page.getByRole('heading', { name: '模拟结果' })).toBeVisible()
  await page.getByRole('button', { name: '保存方案' }).click()
  await expect(page.getByText('基础退休方案')).toBeVisible()
  await page.getByRole('link', { name: '我的', exact: true }).first().click()
  await page.getByRole('link', { name: 'Excel 导入' }).click()
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'synthetic.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('日期,成员,类型,金额,备注\n2020-01,本人,工资,123.45,测试'),
    })
  await page
    .getByRole('combobox', { name: '归属', exact: true })
    .selectOption({ label: '测试成员' })
  await page.getByRole('combobox', { name: '工资 的收入分类' }).selectOption('SALARY')
  await page.getByRole('button', { name: '生成预览' }).click()
  await expect(page.getByRole('heading', { name: '导入预览' })).toBeVisible()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: '确认导入' }).click()
  await expect(page.getByText('导入完成', { exact: true })).toBeVisible()
})
test('加密备份下载与恢复', async ({ page }) => {
  await initialize(page)
  await page.getByRole('link', { name: '添加账户' }).first().click()
  await page.getByLabel('账户名称').fill('测试备份账户')
  await page.getByLabel('余额', { exact: true }).fill('1234')
  await page.getByRole('button', { name: '保存账户' }).click()
  await page.getByRole('link', { name: '我的', exact: true }).first().click()
  await page.getByRole('link', { name: '加密备份与恢复' }).click()
  const password = 'synthetic-browser-password'
  await page.getByLabel('备份密码（至少12字符）').fill(password)
  await page.getByLabel('确认密码').fill(password)
  page.once('dialog', (d) => d.accept())
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '生成加密备份' }).click()
  const download = await downloadPromise,
    path = await download.path()
  expect(path).toBeTruthy()
  const content = await readFile(path!)
  await page.getByRole('link', { name: '返回', exact: true }).click()
  await page.getByRole('link', { name: '首页', exact: true }).first().click()
  await page.getByRole('link', { name: '我的', exact: true }).first().click()
  await page.getByRole('link', { name: '加密备份与恢复' }).click()
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'synthetic.freedom-backup.json',
      mimeType: 'application/json',
      buffer: content,
    })
  await page.getByLabel('备份密码（明文备份可留空）').fill(password)
  await page.getByRole('button', { name: '校验文件' }).click()
  await expect(page.getByRole('heading', { name: '恢复预览' })).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: '确认替换并恢复' }).click()
  await expect(page.getByRole('heading', { name: '财务概览' })).toBeVisible()
})
test('响应式宽度与请求来源', async ({ page }) => {
  const origins = new Set<string>()
  page.on('request', (r) => origins.add(new URL(r.url()).origin))
  await initialize(page)
  for (const width of [320, 375, 430, 768, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    const size = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      width: window.innerWidth,
    }))
    expect(size.scroll).toBeLessThanOrEqual(size.width)
  }
  expect([...origins].filter((o) => o !== 'http://127.0.0.1:4173')).toEqual([])
})
