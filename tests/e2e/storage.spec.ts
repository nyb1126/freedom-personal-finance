import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'

test('拒绝持久化仍可使用账本', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'storage', {
      value: {
        estimate: async () => ({ usage: 0, quota: 1000000 }),
        persisted: async () => false,
        persist: async () => false,
      },
    })
  })
  await page.goto('/?testDb=' + randomUUID())
  await page.getByLabel('家庭名称').fill('测试家庭')
  await page.getByLabel('本人昵称').fill('测试成员')
  await page.getByLabel('出生年月').fill('1990-01')
  await page.getByRole('button', { name: '下一步' }).click()
  await page.getByRole('button', { name: '下一步' }).click()
  await page.getByRole('button', { name: '创建账本' }).click()
  await page.getByRole('link', { name: '我的', exact: true }).first().click()
  await page.getByRole('button', { name: '申请持久化存储' }).click()
  await expect(page.getByText('未获得持久化，请定期备份')).toBeVisible()
  await expect(page.getByRole('heading', { name: '我的账本' })).toBeVisible()
})

test('数据库打开失败显示错误而非新建账本', async ({ page }) => {
  await page.addInitScript(() => {
    indexedDB.open = () => {
      throw new DOMException('存储不可用', 'SecurityError')
    }
  })
  await page.goto('/?testDb=' + randomUUID())
  await expect(page.getByText('无法打开本地数据库。', { exact: false })).toBeVisible()
  await expect(page.getByRole('heading', { name: '家庭资料' })).toHaveCount(0)
})
