import { test, expect, type Page } from '@playwright/test'

const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const drawn = (page: Page) => page.locator('.gallery figure:not(.drawing) img')
async function open(page: Page, theme: string) {
  await page.addInitScript((t) => {
    localStorage.setItem('yl-theme', t)
    localStorage.setItem('yl-guide', '1')
  }, theme)
  await page.goto('/?demo=1')
  await btn(page, '统计').click()
}
/** 第 i 张图的宽高，和它的内容摘要。 */
const look = (page: Page, i: number) =>
  page
    .locator('.gallery img')
    .nth(i)
    .evaluate(async (img: HTMLImageElement) => {
      await img.decode()
      const blob = await (await fetch(img.src)).blob()
      const hash = await crypto.subtle.digest('SHA-1', await blob.arrayBuffer())
      return {
        size: [img.naturalWidth, img.naturalHeight],
        id: [...new Uint8Array(hash)].join(),
        type: blob.type,
      }
    })
for (const theme of ['gpt', 'claude', 'gemini'])
  test(`${theme}：分享图周、月、年都画得出三种，全程不联网、不报错`, async ({ page }) => {
    const wrong: string[] = []
    page.on('pageerror', (e) => wrong.push(e.message))
    page.on('request', (r) => {
      if (!/^(http:\/\/(127\.0\.0\.1|localhost)|blob:|data:)/.test(r.url())) wrong.push(r.url())
    })
    await open(page, theme)
    for (const unit of ['周', '月', '年']) {
      await page.locator('.period-bar .segment button', { hasText: unit }).click()
      await btn(page, '分享').click()
      await expect(drawn(page)).toHaveCount(3, { timeout: 20000 })
      await expect(page.getByRole('alert')).toHaveCount(0)
      const all = await Promise.all([0, 1, 2].map((i) => look(page, i)))
      for (const one of all) {
        expect(one.size).toEqual([1080, 1440])
        expect(one.type).toBe('image/jpeg')
      }
      expect(new Set(all.map((o) => o.id)).size).toBe(3)
      await btn(page, '关闭').click()
    }
    expect(wrong).toEqual([])
  })
test('分享图：点掉一条就重画，没画完之前不能存；弹窗里不出现金额，长图是 9:16', async ({
  page,
}) => {
  await open(page, 'claude')
  await btn(page, '分享').click()
  const dialog = page.getByRole('dialog')
  await expect(drawn(page)).toHaveCount(3, { timeout: 20000 })
  await expect(dialog).toContainText('没有金额、备注和人名')
  await expect(dialog).not.toContainText(/¥|\d\.\d\d/)
  const picks = dialog.locator('.picks button')
  await expect(dialog.locator('.picks [aria-pressed=true]')).toHaveCount(3)
  const before = await look(page, 0)
  const text = (await picks.first().textContent())!
  // 同一次点击之后马上看：旧图还在，但按钮已经停用
  const stale = await picks.first().evaluate(async (b: HTMLElement) => {
    b.click()
    await new Promise((done) => setTimeout(done))
    return document.querySelector<HTMLButtonElement>('.actions .primary')!.disabled
  })
  expect(stale).toBe(true)
  await expect(btn(page, '保存图片')).toBeEnabled()
  expect((await look(page, 0)).id).not.toBe(before.id)
  await expect(dialog.getByRole('img').first()).not.toHaveAttribute('alt', new RegExp(text))
  await expect(dialog.locator('.picks [aria-pressed=true]')).toHaveCount(2)

  // 换一种样子，选项跟着换，图滑到中间
  await btn(page, '一页信').click()
  await expect(btn(page, '一页信')).toHaveAttribute('aria-pressed', 'true')
  await expect(picks.filter({ hasText: '餐饮' })).toHaveAttribute('aria-pressed', 'true')
  await expect
    .poll(async () => {
      const [a, b] = [
        await page.locator('.gallery').boundingBox(),
        await page.locator('.gallery figure').nth(2).boundingBox(),
      ]
      return Math.abs(a!.x + a!.width / 2 - b!.x - b!.width / 2)
    })
    .toBeLessThan(3)
  await dialog.getByLabel('长一点').check()
  await expect(drawn(page)).toHaveCount(3, { timeout: 20000 })
  expect((await look(page, 2)).size).toEqual([1080, 1920])
  const download = page.waitForEvent('download')
  await btn(page, '保存图片').click()
  expect((await download).suggestedFilename()).toMatch(/^星笺-.+月-3\.jpg$/)
})
test('手机上点一下就弹系统菜单，图已经备好；关掉菜单不算失败', async ({ page }) => {
  await page.addInitScript(() => {
    const seen = ((window as unknown as { sent: unknown[] }).sent = [] as unknown[])
    const match = window.matchMedia.bind(window)
    window.matchMedia = (q) =>
      q === '(pointer: coarse)' ? ({ matches: true } as MediaQueryList) : match(q)
    Object.assign(navigator, {
      canShare: () => true,
      share: (d: ShareData) => {
        const f = d.files![0]
        seen.push([f.name, f.type, f.size > 50000, Object.keys(d).join()])
        return Promise.reject(new DOMException('', 'AbortError'))
      },
    })
  })
  await open(page, 'gemini')
  await btn(page, '分享').click()
  await expect(btn(page, '分享或保存')).toBeEnabled({ timeout: 20000 })
  // 点下去的当时就要调用，晚一步 iPhone 会拦掉
  const sent = await btn(page, '分享或保存').evaluate((b: HTMLElement) => {
    b.click()
    return (window as unknown as { sent: unknown[] }).sent
  })
  expect(sent).toEqual([[expect.stringMatching(/^星笺-.+-1\.jpg$/), 'image/jpeg', true, 'files']])
  await expect(btn(page, '分享或保存')).toBeEnabled()
})
test('没有记录的时间段没有分享按钮；窄屏放得下', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await open(page, 'gpt')
  await page.locator('.period-bar .segment button', { hasText: '周' }).click()
  await btn(page, '上一周').click()
  await expect(btn(page, '分享')).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await btn(page, '分享').click()
  await expect(drawn(page)).toHaveCount(3, { timeout: 20000 })
  expect(
    await page.locator('.sheet').evaluate((e) => e.scrollWidth - e.clientWidth),
  ).toBeLessThanOrEqual(0)
  await btn(page, '关闭').click()
  // 元旦前后，上一周可能在去年。从本周进入年度统计，下一年才一定没有示例账。
  await btn(page, '本周').click()
  await page.locator('.period-bar .segment button', { hasText: '年' }).click()
  await btn(page, '下一年').click()
  await expect(btn(page, '分享')).toHaveCount(0)
})
