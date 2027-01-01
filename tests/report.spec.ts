import { test, expect, type Page } from '@playwright/test'

const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const day = (d: string, i: number) => ({
  id: 'e' + i,
  kind: '支出',
  amount: 1234,
  category: '餐饮',
  note: '早饭',
  date: d + 'T08:00',
  source: '手记',
})
/** 从某天起连续记 n 天。 */
const run = (from: string, n: number) =>
  Array.from({ length: n }, (_, i) =>
    day(new Date(Date.parse(from) + i * 86400000).toISOString().slice(0, 10), i),
  )
async function load(page: Page, entries: { category: string }[]) {
  await btn(page, '数据与设置').click()
  await page.locator('input[type=file]').setInputFiles({
    name: 'b.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        version: 1,
        categories: [...new Set(entries.map((e) => e.category))],
        presets: [],
        entries,
      }),
    ),
  })
  await page.getByText('确认合并').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}
test('星图只告知一行、不带数字；点开先看有用的数，点亮才揭晓星座，存图默认不带金额', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-01T09:00'))
  await page.goto('/')
  await load(page, run('2026-11-01', 5))
  await page.reload()
  const notice = page.locator('.notice')
  await expect(notice).toContainText('十一月连成了一个星座')
  await expect(notice).not.toContainText(/\d/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.locator('.notice .text').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.tally')).toContainText('61.7')
  await expect(dialog.locator('.share')).toContainText('餐饮')
  await expect(dialog.locator('.share')).toContainText('100%')
  await expect(dialog).toContainText('没有上传')
  await expect(dialog.locator('.aside')).toHaveCount(0)
  await page.getByText('点一下，连起来看看').click()
  await expect(dialog.getByRole('img', { name: '餐盘座' })).toBeVisible()
  await expect(dialog.locator('.aside')).toContainText('综合来看，十一月连成了一只餐盘')
  const download = page.waitForEvent('download')
  await expect(dialog.getByLabel('图里带金额')).not.toBeChecked()
  await btn(page, '保存图片').click()
  expect((await download).suggestedFilename()).toBe('星图-2026-11.jpg')
  await btn(page, '关闭').click()
  await expect(notice).toHaveCount(0)
  await page.reload()
  await expect(btn(page, '数据与设置')).toBeVisible()
  await expect(notice).toHaveCount(0)
})
test('隐藏金额时月报不显示金额，也不能写进图里，可在提醒里关掉告知，没看过就一直提到看过为止', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-01T09:00'))
  await page.goto('/')
  await load(page, run('2026-11-01', 5))
  await btn(page, '下个月').click()
  await btn(page, '隐藏金额').click()
  await page.locator('.notice .text').click()
  await expect(page.getByRole('dialog').locator('.share')).toBeVisible()
  await expect(page.getByRole('dialog')).not.toContainText(/61\.7/)
  await expect(page.getByLabel('图里带金额')).toHaveCount(0)
  await btn(page, '关闭').click()
  await btn(page, '数据与设置').click()
  await page.getByText('记账提醒', { exact: true }).click()
  await page.getByLabel('月初告诉我上个月的星图画好了').uncheck()
  await page.evaluate(() => localStorage.removeItem('yl-report'))
  await page.reload()
  await expect(btn(page, '数据与设置')).toBeVisible()
  await expect(page.locator('.notice')).toHaveCount(0)
  await page.evaluate(() => localStorage.setItem('yl-report-notify', 'on'))
  await page.reload()
  await expect(page.locator('.notice')).toBeVisible()
  await page.clock.setFixedTime(new Date('2026-12-21T09:00'))
  await page.reload()
  await page.locator('.notice .text').click()
  await btn(page, '关闭').click()
  await expect(page.locator('.notice')).toHaveCount(0)
})
test('以前的月份在统计页打开星图，本月还没过完时没有', async ({ page }) => {
  await page.goto('/?demo=1')
  await btn(page, '统计').click()
  const link = page.getByRole('button', { name: '这个月的星图' })
  await expect(link).toHaveCount(0)
  await btn(page, '上一月').click()
  await link.click()
  await expect(page.getByRole('dialog')).toContainText('月的星图')
})
test('连续三十天解锁画面，之前不出现', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T09:00'))
  await page.goto('/')
  await load(page, run('2026-09-01', 29))
  await btn(page, '切换主题').click()
  const reward = page.locator('.reward')
  await expect(page.getByLabel('显示插画')).toBeVisible()
  await expect(reward).toHaveCount(0)
  await btn(page, '关闭').click()
  await page.clock.setFixedTime(new Date('2026-09-30T09:00'))
  await page.reload()
  await page.locator('nav .new').click()
  await page.getByLabel('金额（元）').fill('5')
  await btn(page, '保存账单').click()
  await expect(page.locator('.notice')).toContainText('连续 30 天了，有张画给你')
  await page.locator('.notice .text').click()
  await expect(page.locator('.unlocked')).toBeVisible()
  await expect
    .poll(() => page.locator('.unlocked').evaluate((i: HTMLImageElement) => i.naturalHeight))
    .toBe(1824)
  await btn(page, '关闭').click()
  await expect(page.locator('.notice')).toHaveCount(0)
  // 之后断了也不会收回
  await page.clock.setFixedTime(new Date('2026-10-20T09:00'))
  await page.reload()
  await btn(page, '切换主题').click()
  await expect(reward).toContainText('连续 30 天的画')
})
test('三天没来会说一句，隔一天不说，当天只说一次', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-01T09:00'))
  await page.goto('/')
  await expect(btn(page, '早餐')).toBeVisible()
  await page.clock.setFixedTime(new Date('2026-12-03T09:00'))
  await page.reload()
  await expect(btn(page, '早餐')).toBeVisible()
  await expect(page.locator('.say')).toHaveCount(0)
  await page.clock.setFixedTime(new Date('2026-12-06T09:00'))
  await page.reload()
  await expect(page.locator('.say')).toHaveText('三天了。……我没有在数。')
  await page.reload()
  await expect(btn(page, '早餐')).toBeVisible()
  await expect(page.locator('.say')).toHaveCount(0)
})
test('每个分类的图形都能连成星座', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-01T09:00'))
  await page.goto('/')
  const names = ['零食', '娱乐', '交通', '自建的']
  await load(
    page,
    names.map((category, i) => ({
      ...day(`2026-${String(11 - i).padStart(2, '0')}-05`, i),
      category,
    })),
  )
  await btn(page, '统计').first().click()
  for (const figure of ['糖果座', '手柄座', '夜车座', '无名座']) {
    await page.getByText('这个月的星图').click()
    await page.getByText('点一下，连起来看看').click()
    await expect(page.getByRole('img', { name: figure })).toBeVisible()
    await btn(page, '关闭').click()
    await btn(page, '上一月').click()
  }
})

test('没记过账的月份只有剪影，点不开，也不会提前去取那张画', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:00:00'))
  const asked: string[] = []
  page.on('request', (r) => asked.push(r.url().split('/').at(-1)!))
  await page.goto('/')
  await load(page, [...run('2026-10-01', 2), { ...day('2026-12-02', 9) }])
  await btn(page, '统计').click()
  const shelf = page.locator('.shelf')
  await shelf.scrollIntoViewIfNeeded()
  await expect(shelf.locator('button')).toHaveText([/12 月/, /10 月/])
  await expect(shelf.locator('.dim b')).toHaveText(
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 11].map((m) => m + ' 月'),
  )
  await expect(page.getByRole('img', { name: '十一月的星图，还没点亮' })).toBeAttached()
  await shelf.locator('.dim').first().click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // 剪影真的取到了，没点亮的原图一张也没取
  await expect.poll(() => asked.filter((f) => f.endsWith('-month-shade.webp')).length).toBe(1)
  const size = await page.evaluate(async () => {
    const url = getComputedStyle(document.querySelector('.dim i')!).webkitMaskImage.slice(5, -2)
    const img = new Image()
    img.src = url
    await img.decode()
    return [img.naturalWidth, img.naturalHeight]
  })
  expect(size).toEqual([2592, 306])
  const drawn = asked.filter((f) => /month-\d+\.avif/.test(f)).map((f) => f.match(/\d+/)![0])
  expect([...new Set(drawn)].sort()).toEqual(['10', '12'])
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0)
})
