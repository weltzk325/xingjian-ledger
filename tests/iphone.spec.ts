import { test, expect } from '@playwright/test'

test('iPhone 12 预览：刘海不遮内容，底栏避开横条，数字键与保存同在底部', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1060 })
  await page.goto('/?preview=1')
  const app = page.frameLocator('iframe')
  const box = async (locator: ReturnType<typeof page.locator>) => (await locator.boundingBox())!
  await expect(app.getByRole('button', { name: '早餐', exact: true })).toBeVisible()
  const phone = await box(page.locator('.screen'))
  expect([phone.width, phone.height]).toEqual([390, 844])
  const camera = await box(page.locator('.camera'))
  expect((await box(app.locator('.toolbar'))).y).toBeGreaterThanOrEqual(camera.y + camera.height)
  const bar = await box(page.locator('.home-bar'))
  const add = app.locator('nav .new')
  await expect.poll(async () => (await box(add)).y + (await box(add)).height).toBeLessThan(bar.y)
  await add.click()
  const amount = app.getByLabel('金额（元）')
  const pad = page.locator('.pad')
  const save = app.getByRole('button', { name: '保存账单' })
  const key = (name: string) => app.locator('.keys').getByRole('button', { name, exact: true })
  // 金额用应用自带的数字键，系统键盘不弹出
  await expect(key('5')).toBeVisible()
  await expect(pad).toHaveCount(0)
  expect((await box(save)).y + (await box(save)).height).toBeLessThanOrEqual(bar.y)
  expect((await box(key('1'))).y).toBeGreaterThan(phone.y + phone.height / 2)
  expect((await box(amount)).y + (await box(amount)).height).toBeLessThanOrEqual(
    (await box(key('1'))).y,
  )
  for (const k of ['5', '2', '小数点', '3', '9', '9']) await key(k).click()
  await expect(amount).toHaveValue('52.39')
  await key('退格').click()
  await key('9').click()
  // 写备注时换成系统键盘，保存仍在键盘上方
  await app.getByLabel('备注').click()
  await expect(pad).toHaveClass(/letters/)
  await expect(app.locator('.keys')).toHaveCount(0)
  await expect
    .poll(async () => (await box(save)).y + (await box(save)).height)
    .toBeLessThanOrEqual((await box(pad)).y)
  await amount.click()
  await expect(key('5')).toBeVisible()
  await save.click()
  await expect(app.getByText('−52.39', { exact: true })).toBeVisible()
  await expect(pad).toHaveCount(0)
  await page.getByLabel('打开方式').selectOption('safari')
  expect((await box(page.locator('iframe'))).height).toBe(664)
})
test('真实安全区数值下，首页与录入都不压住底部横条', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', '只有 Chromium 能模拟 env(safe-area-inset-*)')
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34 } })
  await page.goto('/?demo=1')
  const edge = async (name: string) => {
    const b = (await page.getByRole('button', { name, exact: true }).last().boundingBox())!
    return b.y + b.height
  }
  expect((await page.locator('.toolbar').boundingBox())!.y).toBeGreaterThanOrEqual(47)
  expect(await edge('统计')).toBeLessThanOrEqual(844 - 34)
  await page.locator('nav .new').click()
  expect(await edge('保存账单')).toBeLessThanOrEqual(844 - 34)
})
test('小屏与手机宽度下，数字键和保存都在屏内且够大', async ({ page }) => {
  await page.goto('/?demo=1')
  for (const [width, height] of [
    [320, 568],
    [390, 664],
    [390, 797],
  ]) {
    await page.setViewportSize({ width, height })
    await page.getByRole('button', { name: '早餐', exact: true }).click()
    for (const name of ['加', '除', '1', '0', '退格', '保存账单']) {
      const b = (await page.getByRole('button', { name, exact: true }).boundingBox())!
      expect(b.y + b.height).toBeLessThanOrEqual(height)
      expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44)
    }
    await expect(page.getByLabel('金额（元）')).toBeInViewport()
    await page.getByRole('button', { name: '关闭' }).click()
  }
})
test('应用一直开着跨年，自动翻到 1 月，隔夜的表单记到当天', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-31T23:50:00') })
  await page.goto('/')
  await expect(page.getByText('2026 年 12 月')).toBeVisible()
  await page.locator('nav .new').click()
  await page.clock.fastForward('20:00')
  await page.getByLabel('金额（元）').fill('8')
  await page.getByRole('button', { name: '保存账单' }).click()
  await expect(page.getByText('2027 年 1 月')).toBeVisible()
  await expect(page.getByText('−8.00', { exact: true })).toBeVisible()
  await expect(page.locator('.day')).toContainText('今天')
  await page.getByRole('button', { name: '统计', exact: true }).click()
  await expect(page.getByText('2027年1月')).toBeVisible()
})
test('不操作也会在零点翻月，正在看的旧月份不被打断', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-31T23:50:00') })
  await page.goto('/')
  await page.clock.fastForward('20:00')
  await expect(page.getByText('2027 年 1 月')).toBeVisible()
  await page.getByLabel('上个月').click()
  await page.clock.fastForward('25:00:00')
  await expect(page.getByText('2026 年 12 月')).toBeVisible()
})
test('记账时可以加减乘除，实时显示得数，保存的是得数', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: '早餐', exact: true }).click()
  const key = (name: string) => page.locator('.keys').getByRole('button', { name, exact: true })
  const cash = page.getByLabel('金额（元）')
  const sum = page.getByLabel('得数')
  for (const k of ['1', '2', '小数点', '5', '加', '8', '乘', '2']) await key(k).click()
  await expect(cash).toHaveValue('12.5+8×2')
  await expect(sum).toHaveText('= 28.50')
  await key('保存账单').click()
  await expect(page.getByText('−28.50', { exact: true })).toBeVisible()
  // 编辑已有账单时，运算符接在原金额后面
  await page.locator('.journal .row').first().click()
  for (const k of ['除', '3']) await key(k).click()
  await expect(cash).toHaveValue('28.50÷3')
  await expect(sum).toHaveText('= 9.50')
  await key('保存账单').click()
  await expect(page.getByText('−9.50', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '早餐', exact: true }).click()
  for (const k of ['5', '减', '8']) await key(k).click()
  await key('保存账单').click()
  await expect(page.getByRole('alert')).toHaveText('金额需大于零')
})
