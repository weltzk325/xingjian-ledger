import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const inside = async (page: Page, inner: string, outer: string) => {
  const a = (await page.locator(inner).filter({ visible: true }).first().boundingBox())!
  const b = (await page.locator(outer).boundingBox())!
  return (
    a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height
  )
}
test.describe('第一次打开', () => {
  test.use({ storageState: { cookies: [], origins: [] } })
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [1280, 800],
  ])
    test(`空账本走一遍引导，照亮的是真实按钮 · ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.goto('/')
      const tour = page.getByRole('dialog', { name: '新手引导' })
      for (const [i, target] of [
        '.presets',
        '.new',
        'nav button:nth-of-type(4)',
        '.settings',
      ].entries()) {
        await expect(tour).toContainText(`${i + 1} / 4`)
        await expect.poll(() => inside(page, target, '.spot')).toBe(true)
        const card = (await page.locator('.guide-card').boundingBox())!
        const spot = (await page.locator('.spot').boundingBox())!
        expect(card.x).toBeGreaterThanOrEqual(0)
        expect(card.x + card.width).toBeLessThanOrEqual(width)
        expect(card.y).toBeGreaterThanOrEqual(0)
        expect(card.y + card.height).toBeLessThanOrEqual(height)
        expect(card.y >= spot.y + spot.height || card.y + card.height <= spot.y).toBe(true)
        await tour.getByRole('button', { name: i < 3 ? '下一步' : '开始记账' }).click()
      }
      await expect(tour).toHaveCount(0)
      await page.reload()
      await expect(btn(page, '早餐')).toBeVisible()
      await expect(tour).toHaveCount(0)
      await btn(page, '数据与设置').click()
      await page.getByText('功能指南').click()
      await expect(page.getByRole('dialog')).toContainText('定期账单')
      await btn(page, '带我走一遍').click()
      await btn(page, '跳过').click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
    })
  test('已在用的账本不弹引导，只在设置上点星标，看过就消失', async ({ page }) => {
    await page.goto('/')
    const tour = page.getByRole('dialog', { name: '新手引导' })
    await expect(tour).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(tour).toHaveCount(0)
    await btn(page, '早餐').click()
    await page.getByLabel('金额（元）').fill('6')
    await btn(page, '保存账单').click()
    await expect(page.getByText('−6.00', { exact: true })).toBeVisible()
    await page.evaluate(() => localStorage.removeItem('yl-guide'))
    await page.reload()
    const settings = btn(page, '数据与设置')
    await expect(settings).toHaveClass(/fresh/)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await settings.click()
    await page.getByText('有新功能').click()
    await page.reload()
    await expect(settings).not.toHaveClass(/fresh/)
  })
})
test('支出和收入各列各的分类，切换时自动换到能用的分类', async ({ page }) => {
  await page.goto('/')
  await page.locator('nav .new').click()
  const shelf = page.locator('.categories')
  await expect(shelf).toContainText('房租')
  await expect(shelf).not.toContainText('工资')
  await btn(page, '收入').click()
  await expect(shelf.locator('[aria-pressed=true]')).toHaveText('工资')
  await expect(shelf).not.toContainText('餐饮')
  // 新增的分类归到当前这一边
  await btn(page, '添加分类').click()
  await page.getByLabel('分类名称').fill('稿费')
  await btn(page, '确认添加').click()
  await btn(page, '支出').click()
  await expect(shelf).not.toContainText('稿费')
  await shelf.getByRole('button', { name: '人情' }).click()
  await btn(page, '收入').click()
  await expect(shelf.locator('[aria-pressed=true]')).toHaveText('人情')
})
test('人情：平时不显示，填写后能搜到、按人算净额并导出', async ({ page }) => {
  await page.goto('/')
  await btn(page, '早餐').click()
  await expect(page.getByLabel('对象')).toHaveCount(0)
  await btn(page, '关闭').click()
  const gift = async (kind: string, amount: string, occasion: string) => {
    await btn(page, '人情').click()
    await btn(page, kind).click()
    await expect(page.locator('.categories [aria-pressed=true]')).toBeInViewport({ ratio: 0.95 })
    await page.getByLabel('金额（元）').fill(amount)
    await btn(page, occasion).click()
    await page.getByLabel('对象').fill('小林')
    await btn(page, '保存账单').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await gift('支出', '600', '婚礼')
  await gift('收入', '800', '满月')
  await btn(page, '搜索账单').click()
  const search = page.getByPlaceholder('搜索分类、备注、对象或场合')
  await search.fill('小林')
  await expect(page.locator('.journal .row')).toHaveCount(2)
  await search.fill('婚礼')
  await expect(page.locator('.journal .row')).toHaveCount(1)
  await btn(page, '统计').click()
  const card = page.locator('.gifts')
  await expect(card).toContainText('收礼 800.00 − 随礼 600.00 = +200.00')
  await card.getByRole('button', { name: /小林/ }).click()
  await expect(page.getByRole('dialog')).toContainText('2 笔 · 收 ¥ 800.00 · 支 ¥ 600.00')
  // 换成别的分类后，对象和场合一并去掉
  await page.getByRole('dialog').getByRole('button', { name: /婚礼/ }).click()
  await btn(page, '餐饮').click()
  await btn(page, '保存账单').click()
  await expect(card).toContainText('收礼 800.00 − 随礼 0.00 = +800.00')
  await btn(page, '隐藏金额').click()
  await expect(card).not.toContainText('800')
  await btn(page, '数据与设置').click()
  const download = page.waitForEvent('download')
  await page.getByText('导出 CSV 明细').click()
  const text = await readFile(await (await download).path(), 'utf8')
  expect(text).toMatch(/收入,人情,800\.00,80000,.*,小林,满月/)
  expect(text).not.toContain('婚礼')
})
test('小屏选中人情后，对象和场合露在数字键上方', async ({ page }) => {
  for (const [width, height] of [
    [320, 568],
    [390, 664],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await page.locator('nav .new').click()
    await page.locator('.categories').getByRole('button', { name: '人情' }).click()
    const till = page.locator('.till')
    const gap = async () => {
      const a = (await page.locator('.gift').boundingBox())!
      return (await till.boundingBox())!.y - a.y - a.height
    }
    await expect.poll(gap).toBeGreaterThanOrEqual(0)
    expect((await page.getByLabel('对象').boundingBox())!.y).toBeGreaterThan(0)
    await btn(page, '生日').click()
    await expect(page.getByLabel('场合')).toHaveValue('生日')
  }
})
test('首页提一句要付的：一点记入，也能跳过和撤销，点名字去日历那天', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T09:00'))
  await page.goto('/')
  const bill = page.locator('.bill:not(.notice)')
  await expect(bill).toHaveCount(0)
  await btn(page, '日历').click()
  await btn(page, '新增').click()
  await page.getByLabel('名称').fill('房租')
  await page.getByLabel('金额（元）').fill('2500')
  await page.getByLabel('开始日期').fill('2026-12-12')
  await expect(page.getByRole('dialog')).toContainText('每月 12 日，下一次 12 月 12 日')
  await btn(page, '保存').click()
  await btn(page, '账单').click()
  await expect(bill).toContainText('后天 · ¥ 2,500.00')
  await btn(page, '跳过房租').click()
  await expect(bill).toHaveCount(0)
  await btn(page, '撤销').click()
  await btn(page, '在日历里看房租').click()
  await expect(page.locator('.cell[aria-pressed=true]')).toHaveAttribute('data-day', '2026-12-12')
  await btn(page, '账单').click()
  await btn(page, '记入房租').click()
  await expect(page.getByText('−2,500.00', { exact: true })).toBeVisible()
  await expect(bill).toHaveCount(0)
  await page.clock.setFixedTime(new Date('2027-01-14T09:00'))
  await page.reload()
  await expect(bill).toContainText('过期 2 天')
})
test('样式表的安全区与键盘变量有效', async ({ page }) => {
  await page.goto('/')
  const read = () =>
    page.evaluate(() =>
      ['--safe-top', '--safe-bottom', '--keyboard'].map((v) =>
        getComputedStyle(document.documentElement).getPropertyValue(v).trim(),
      ),
    )
  expect(await read()).toEqual(['0px', '0px', '0px'])
})
