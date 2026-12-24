import { test, expect, type Page } from '@playwright/test'

async function lowContrast(page: Page) {
  return page.evaluate(() => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    function layer(colours: string[]) {
      canvas.clearRect(0, 0, 1, 1)
      for (const c of colours) {
        canvas.fillStyle = c
        canvas.fillRect(0, 0, 1, 1)
      }
      return canvas.getImageData(0, 0, 1, 1).data
    }
    const light = (d: Uint8ClampedArray) => {
      const [r, g, b] = [d[0], d[1], d[2]].map((n) =>
        n <= 10 ? n / 3294.6 : ((n / 255 + 0.055) / 1.055) ** 2.4,
      )
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const bad: string[] = []
    const scope = document.querySelector('dialog[open]') ?? document.body
    const walk = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) {
      const el = walk.currentNode.parentElement!
      const text = walk.currentNode.textContent!.trim()
      // 插图上的文字由月卡像素测试覆盖
      if (
        !text ||
        el.closest('.hero,.art,.world,header,.period-bar,.report-top,script,style,option') ||
        !el.getClientRects().length
      )
        continue
      const stack: string[] = []
      for (let e: Element | null = el; e; e = e.parentElement)
        stack.unshift(getComputedStyle(e).backgroundColor)
      const bg = light(layer(stack))
      const fg = light(layer([...stack, getComputedStyle(el).color]))
      const ratio = (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05)
      if (ratio < 4.5) bad.push(text + ' ' + ratio.toFixed(2))
    }
    return bad
  })
}
for (const theme of ['GPT', 'Claude', 'Gemini'])
  test(theme + ' 主题的列表、统计、录入与设置文字对比度', async ({ page }) => {
    await page.goto('/?demo=1')
    const btn = (name: string) => page.getByRole('button', { name, exact: true })
    await btn('切换主题').click()
    await btn(theme).click()
    const check = async (where: string) => {
      await page.waitForTimeout(250)
      expect.soft(await lowContrast(page), where).toEqual([])
    }
    await check('主题选择')
    // 三张主题卡都有自己的艺术字
    for (const name of ['gpt', 'claude', 'gemini'])
      await expect(page.locator(`.art[data-theme=${name}] b`)).toHaveCSS(
        'background-image',
        new RegExp('word-' + name),
      )
    await btn('关闭').click()
    await check('账单')
    await btn('统计').click()
    await check('统计')
    await btn('记一笔').click()
    await check('录入')
    await btn('关闭').click()
    await page.getByLabel('数据与设置').click()
    await check('设置')
  })
test('旧主题并入 GPT，主题与插画开关会保留，画面随页面变化', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('yl-theme')) localStorage.setItem('yl-theme', 'dragon')
  })
  await page.goto('/')
  const root = page.locator('.root')
  const world = page.locator('.world')
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(root).toHaveAttribute('data-theme', 'gpt')
  await btn('切换主题').click()
  await btn('Claude').click()
  await btn('关闭').click()
  await page.reload()
  await expect(root).toHaveAttribute('data-theme', 'claude')
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', '#faf6ef')
  await expect(world.locator('.home')).toHaveCSS('background-image', /claude-home/)
  await expect(world.locator('.home')).toHaveCSS('opacity', '1')
  await btn('统计').click()
  await expect(world.locator('.stats-view')).toHaveCSS('background-image', /claude-stats/)
  await expect(world.locator('.stats-view')).toHaveCSS('opacity', '1')
  await expect(world.locator('.home')).toHaveCSS('opacity', '0')
  await btn('切换主题').click()
  await page.getByLabel('显示插画').uncheck()
  await btn('关闭').click()
  await page.reload()
  await expect(world).toBeHidden()
})
test('圆环图点选分类显示占比，可打开明细，与列表总额一致', async ({ page }) => {
  await page.goto('/')
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  for (const [name, amount] of [
    ['早餐', '75'],
    ['地铁', '25'],
  ]) {
    await btn(name).click()
    await page.getByLabel('金额（元）').fill(amount)
    await btn('保存账单').click()
    await expect(page.getByText('−' + amount + '.00', { exact: true })).toBeVisible()
  }
  await btn('统计').click()
  const ring = page.locator('.donut')
  await expect(ring).toContainText('100.00')
  await expect(ring.getByRole('img')).toHaveAttribute(
    'aria-label',
    '支出构成：餐饮 75.0%，交通 25.0%',
  )
  await ring.scrollIntoViewIfNeeded()
  const box = (await ring.boundingBox())!
  // 从正上方顺时针：餐饮占四分之三，右侧是餐饮，左上是交通
  const scale = box.width / 200
  await page.mouse.click(box.x + (100 + 76) * scale, box.y + 100 * scale)
  await expect(ring.locator('.core')).toContainText('餐饮')
  await expect(ring.locator('.core')).toContainText('75.0%')
  await page.mouse.click(box.x + (100 - 54) * scale, box.y + (100 - 54) * scale)
  await expect(ring.locator('.core')).toContainText('25.0%')
  await ring.getByRole('button').click()
  await expect(page.getByRole('dialog')).toContainText('交通 · 支出')
  await expect(page.getByRole('dialog')).toContainText('1 笔 · ¥ 25.00')
})
test('月度预算显示剩余与超支，隐藏金额时不泄露，历史月份不显示，可取消', async ({ page }) => {
  await page.goto('/')
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  const spend = async (amount: string) => {
    await btn('早餐').click()
    await page.getByLabel('金额（元）').fill(amount)
    await btn('保存账单').click()
  }
  await btn('数据与设置').click()
  await page.getByText('每月预算').click()
  await page.getByLabel('预算金额（元）').fill('100')
  await btn('保存预算').click()
  const line = page.locator('.budget')
  await expect(line).toHaveText('预算还剩 ¥ 100.00')
  await spend('85.5')
  await expect(line).toHaveText('预算还剩 ¥ 14.50')
  await expect(line).toHaveClass(/near/)
  await spend('20')
  await expect(line).toHaveText('超出预算 ¥ 5.50')
  await page.reload()
  await expect(line).toHaveText('超出预算 ¥ 5.50')
  await btn('隐藏金额').click()
  await expect(line).toHaveText('超出预算 ••••')
  await btn('数据与设置').click()
  await expect(page.getByRole('dialog')).not.toContainText('100.00')
  await btn('关闭').click()
  await btn('上个月').click()
  await expect(line).toHaveCount(0)
  await btn('本月').click()
  await btn('数据与设置').click()
  await page.getByText('每月预算').click()
  await btn('取消预算').click()
  await expect(line).toHaveCount(0)
})
test('Gemini 主题：三处画面、手绘图标，关闭插画后换回线条图标', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?demo=1')
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  await btn('切换主题').click()
  await btn('Gemini').click()
  await btn('关闭').click()
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', '#211d31')
  await expect(page.locator('.world .home')).toHaveCSS('background-image', /gemini-home/)
  const badge = page.locator('.presets .badge').first()
  await expect(badge).toHaveCSS('background-image', /gemini-icons/)
  await expect(badge.locator('svg')).toBeHidden()
  await btn('切换主题').click()
  await page.getByLabel('显示插画').uncheck()
  await btn('关闭').click()
  await expect(badge.locator('svg')).toBeVisible()
  await expect(page.locator('.world')).toBeHidden()
})
