import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { cp } from 'node:fs/promises'
const exec = promisify(execFile)
test('更新提示保护未保存表单并保留账本', async ({ page }) => {
  test.setTimeout(180000)
  await page.goto('/?testDb=' + randomUUID())
  await page.getByLabel('家庭名称').fill('更新测试')
  await page.getByLabel('本人昵称').fill('测试成员')
  await page.getByLabel('出生年月').fill('1990-01')
  await page.getByRole('button', { name: '下一步' }).click()
  await page.getByRole('button', { name: '下一步' }).click()
  await page.getByRole('button', { name: '创建账本' }).click()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.getByRole('link', { name: '添加账户' }).first().click()
  await page.getByLabel('账户名称').fill('更新保护账户')
  await page.getByLabel('余额', { exact: true }).fill('100')
  const other = await page.context().newPage()
  const ledgerUrl = new URL(page.url())
  ledgerUrl.hash = '/assets/new'
  await other.goto(ledgerUrl.toString())
  await other.getByLabel('账户名称').fill('另一个未保存账户')
  await exec(
    process.execPath,
    ['node_modules/vite/bin/vite.js', 'build', '--mode', 'test', '--outDir', '.tmp/update-build'],
    { env: { ...process.env, FREEDOM_BUILD_ID: 'update-test' }, maxBuffer: 5 * 1024 * 1024 },
  )
  await cp('.tmp/update-build', 'dist-e2e', { recursive: true, force: true })
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration()
    await reg?.update()
  })
  await expect(page.getByRole('button', { name: '更新应用' })).toBeVisible({ timeout: 30000 })
  await page.getByRole('button', { name: '更新应用' }).click()
  await expect(page.getByText('请先保存或放弃未保存的表单')).toBeVisible()
  await expect(page.getByLabel('账户名称')).toHaveValue('更新保护账户')
  await page.getByRole('button', { name: '保存账户' }).click()
  await expect(page.getByText('更新保护账户')).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: '更新应用' }).click()
  await expect(page.locator('meta[name="freedom-build"]')).toHaveAttribute(
    'content',
    'update-test',
    { timeout: 30000 },
  )
  await expect(page.getByText('更新保护账户')).toBeVisible()
  await expect(other.getByLabel('账户名称')).toHaveValue('另一个未保存账户')
  await expect(other.getByRole('button', { name: '更新应用' })).toBeVisible()
  await other.close()
})
