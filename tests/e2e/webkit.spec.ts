import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
test('WebKit 手机尺寸录入与持久化', async ({ page }) => {
  await page.goto('/?testDb=' + randomUUID())
  await page.getByLabel('家庭名称').fill('测试家庭')
  await page.getByLabel('本人昵称').fill('测试成员')
  await page.getByLabel('出生年月').fill('1990-01')
  await page.getByRole('button', { name: '下一步' }).click({ force: true })
  await page.getByRole('button', { name: '下一步' }).click({ force: true })
  await page.getByRole('button', { name: '创建账本' }).click({ force: true })
  await page.getByRole('link', { name: '添加账户' }).first().click({ force: true })
  await page.getByLabel('账户名称').fill('WebKit 测试账户')
  await page.getByLabel('余额', { exact: true }).fill('123')
  await page.getByRole('button', { name: '保存账户' }).click({ force: true })
  await expect(page.getByText('WebKit 测试账户')).toBeVisible()
  await page.reload()
  await expect(page.getByText('WebKit 测试账户')).toBeVisible()
})
