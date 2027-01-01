import { expect, test, type Page } from '@playwright/test'

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
async function open(page: Page, theme = 'gpt') {
  await page.addInitScript((t) => localStorage.setItem('yl-theme', t), theme)
  await page.goto('/?demo=1')
  await button(page, '日历').click()
  await expect(page.locator('main:not(.ghost) .almanac')).toBeVisible()
  // 等切页动效走完再量位置
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.playState === 'finished' || a.effect?.getTiming().iterations === Infinity),
  )
}
const local = (days: number) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`
}

test('日历：今天的账单和定期账单都在，记入后变成已付，撤销后还原', async ({ page }) => {
  await open(page)
  await expect(page.locator('.cell[aria-pressed=true]')).toHaveAttribute(
    'aria-label',
    new RegExp('^' + local(0) + '，今天'),
  )
  await expect(page.locator('.agenda .row')).toHaveCount(4)
  // 水费每次金额不同，记入时先打开录入页
  await button(page, '记入水费').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('备注')).toHaveValue('水费')
  await dialog.getByLabel('金额（元）').fill('86.5')
  await dialog.getByRole('button', { name: /保存/ }).first().click()
  const water = page.locator('.agenda .due', { hasText: '水费' })
  await expect(water).toHaveClass(/paid/)
  await expect(water).toContainText('86.50')
  await button(page, '撤销').click()
  await expect(water).toHaveClass(/wait/)
})
test('日历：跳过这一期可以恢复，不影响下个月', async ({ page }) => {
  await open(page)
  await button(page, '跳过水费').click()
  const water = page.locator('.agenda .due', { hasText: '水费' })
  await expect(water).toContainText('本次跳过')
  await button(page, '下个月').click()
  await expect(water).toContainText('待付')
  await button(page, '上个月').click()
  await button(page, '恢复水费').click()
  await expect(water).toHaveClass(/wait/)
})
/** 从今天起往后 n 个月，标题里的月份。 */
const ahead = (n: number) => {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth() + n, 1).getMonth() + 1 + ' 月'
}
test('日历：GPT 的刻度环能拨、能点，停稳后重新对上焦，回到本月选中今天', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page)
  const title = page.locator('.crown h2')
  const box = (await page.locator('.bezel').boundingBox())!
  // 环上的一点，角度从正上方起顺时针
  const at = (deg: number): [number, number] => {
    const [turn, r] = [(deg * Math.PI) / 180, box.width / 2 - 12]
    return [box.x + box.width / 2 + Math.sin(turn) * r, box.y + box.height / 2 - Math.cos(turn) * r]
  }
  await page.mouse.move(...at(-60))
  await page.mouse.down()
  for (let deg = -60; deg >= -120; deg -= 6) await page.mouse.move(...at(deg))
  // 停一下再松手，不带惯性
  await page.waitForTimeout(150)
  await page.mouse.up()
  await expect(title).toContainText(ahead(2))
  await expect(page.locator('.days')).toHaveCSS('filter', 'none')
  await page.mouse.click(...at(-30))
  await expect(title).toContainText(ahead(1))
  await button(page, '本月').click()
  await expect(title).toContainText(ahead(0))
  await expect(page.locator('.cell[aria-pressed=true]')).toHaveClass(/today/)
})
for (const theme of ['gpt', 'claude', 'gemini'])
  test(`日历：${theme} 横着划换月，划得不够就弹回来，竖着划不换`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await open(page, theme)
    const title = page.locator('.crown h2')
    const box = (await page.locator('.days').boundingBox())!
    const [x, y] = [box.x + box.width * 0.75, box.y + box.height / 2]
    async function drag(dx: number, dy: number) {
      await page.mouse.move(x, y)
      await page.mouse.down()
      for (let i = 1; i <= 8; i++) await page.mouse.move(x + (dx * i) / 8, y + (dy * i) / 8)
      await page.waitForTimeout(120)
      await page.mouse.up()
    }
    await drag(-150, 4)
    await expect(title).toContainText(ahead(1))
    await expect(page.locator('.desk > *')).toHaveCount(0)
    await drag(-40, 0)
    await expect(page.locator('.desk > *')).toHaveCount(0)
    await expect(title).toContainText(ahead(1))
    // 按过的格子都回到原来大小
    if (theme !== 'gpt')
      await expect
        .poll(() =>
          page
            .locator('.cell .body')
            .evaluateAll((all) =>
              all.every((e) => Math.abs(new DOMMatrix(getComputedStyle(e).transform).d - 1) < 0.02),
            ),
        )
        .toBe(true)
  })
test('日历：Claude 的折角一按就撕到下个月', async ({ page }) => {
  await open(page, 'claude')
  await page.locator('.corner').click()
  await expect(page.locator('.crown h2')).toContainText(ahead(1))
})
test('日历：Claude 掀到一半，底下就是下个月，标题等撕下来才变', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page, 'claude')
  const title = page.locator('.crown h2')
  const box = (await page.locator('.days').boundingBox())!
  const y = box.y + box.height * 0.6
  await page.mouse.move(box.x + box.width * 0.9, y)
  await page.mouse.down()
  for (let i = 1; i <= 6; i++) await page.mouse.move(box.x + box.width * 0.9 - i * 20, y)
  const under = page.locator('.pane:not(.leaf) > .days .cell').first()
  await expect(under).toHaveAttribute('aria-label', new RegExp('^' + ahead(1) + ' 1 日'))
  await expect(title).toContainText(ahead(0))
  await page.waitForTimeout(120)
  await page.mouse.up()
  await expect(title).toContainText(ahead(1))
  await expect(page.locator('.desk > *')).toHaveCount(0)
})
for (const [theme, got, won] of [
  ['gemini', /抱住喵|抓到喵|是我的喵/, '接住喵！'],
  ['claude', /夹住了|不给|我的笔/, '……还给你。写字用的。'],
] as const)
  test(`日历：${theme} 拿东西逗进日历里，她追过去抱住，松手算她赢，然后回窗沿`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await open(page, theme)
    await page.waitForTimeout(1200)
    const toy = (await page.locator('.twins i').first().boundingBox())!
    const days = (await page.locator('.days').boundingBox())!
    await page.mouse.move(toy.x + toy.width / 2, toy.y + toy.height / 2)
    await page.mouse.down()
    const [x, y] = [days.x + days.width * 0.45, days.y + days.height * 0.5]
    for (let i = 1; i <= 8; i++)
      await page.mouse.move(toy.x + ((x - toy.x) * i) / 8, toy.y + ((y - toy.y) * i) / 8)
    await expect(page.locator('.bubble')).toHaveText(got, { timeout: 7000 })
    await page.mouse.up()
    await expect(page.locator('.bubble')).toHaveText(won)
    const seat = (await page.locator('.pane').boundingBox())!.y
    const top = () => page.locator('.chibi').evaluate((e) => e.getBoundingClientRect().y)
    // 机器忙时动画走得慢，多等一会儿
    test.setTimeout(40000)
    await expect.poll(async () => (await top()) - seat, { timeout: 15000 }).toBeLessThan(20)
  })
/** 把鼠标当成手指。 */
const fingers = (page: Page) =>
  page.addInitScript(() =>
    Object.defineProperty(PointerEvent.prototype, 'pointerType', { get: () => 'touch' }),
  )
/** 一步一步拖，一下子拽过去她会脱手。 */
async function haul(page: Page, [x, y]: number[], [tx, ty]: number[], steps = 24) {
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(x + ((tx - x) * i) / steps, y + ((ty - y) * i) / steps)
    await page.waitForTimeout(16)
  }
}
test('日历：抓哪儿算哪儿，她吊在手指下面隔着一小段，拖得太快会脱手，再自己回来', async ({
  page,
}) => {
  await fingers(page)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page, 'claude')
  await page.waitForTimeout(1200)
  const her = page.locator('.chibi')
  const at = () => her.evaluate((e) => [e.getBoundingClientRect().x, e.getBoundingClientRect().y])
  test.setTimeout(60000)
  // 从她脚底正中往右、往上数，抓的是哪儿
  for (const [part, dx, dy, line] of [
    ['belly', 0, 32, /挠|痒/],
    ['side', 28, 32, /钳子|夹/],
    ['feet', 3, 7, /脚|头晕/],
  ] as const) {
    const [hx, hy] = await at()
    const [x, y] = [hx + dx, hy - dy]
    await page.mouse.move(x, y)
    await page.mouse.down()
    // 话只留几秒，一拎起来就看，不等拖完
    await haul(page, [x, y], [x, y + 24], 6)
    await expect(her).toHaveAttribute('data-part', part)
    await expect(page.locator('.bubble')).toHaveText(line)
    await haul(page, [x, y + 24], [180, y + 90])
    // 整个人都在手指下面，离得不远
    await expect.poll(async () => (await at())[1] - y - 90).toBeGreaterThan(70)
    expect((await at())[1] - y - 90).toBeLessThan(100)
    expect(Math.abs((await at())[0] - 180)).toBeLessThan(24)
    await page.mouse.up()
    // 放下以后说那天的事，再回到沿口上
    await expect(page.locator('.bubble')).toHaveText(/ 号/)
    const seat = (await page.locator('.pane').boundingBox())!.y
    await expect.poll(async () => (await at())[1] - seat, { timeout: 9000 }).toBeLessThan(4)
    await expect(her).toHaveAttribute('data-pose', /idle|blink/)
    await page.waitForTimeout(300)
  }
  const [hx, hy] = await at()
  await page.mouse.move(hx, hy - 30)
  await page.mouse.down()
  await haul(page, [hx, hy - 30], [hx - 60, hy + 40], 12)
  await page.mouse.move(hx - 280, hy + 60)
  await expect(her).not.toHaveClass(/up/)
  await page.mouse.up()
})
test('日历：逗猫棒和铅笔握着尾巴用，彗星就在指尖前面', async ({ page }) => {
  await fingers(page)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  for (const [theme, wands] of [
    ['gemini', 1],
    ['claude', 1],
    ['gpt', 0],
  ] as const) {
    await open(page, theme)
    await page.waitForTimeout(500)
    const r = (await page.locator('.twins i').first().boundingBox())!
    const [x, y] = [r.x + r.width / 2, r.y + r.height / 2]
    await page.mouse.move(x, y)
    await page.mouse.down()
    await haul(page, [x, y], [x - 60, y + 160], 12)
    await expect(page.locator('.wand')).toHaveCount(wands)
    await page.mouse.up()
    await expect(page.locator('.wand')).toHaveCount(0)
  }
})
test('日历：Gemini 的毛线球能拨能点，球停在几月就是几月', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page, 'gemini')
  const title = page.locator('.crown h2')
  const track = (await page.locator('.track').boundingBox())!
  const month = new Date().getMonth()
  const at = (n: number) => track.x + (track.width * n) / 11
  const y = track.y + track.height - 28
  const to = month > 5 ? month - 3 : month + 3
  await page.mouse.move(at(month), y)
  await page.mouse.down()
  for (let i = 1; i <= 12; i++) await page.mouse.move(at(month + ((to - month) * i) / 12), y)
  await page.waitForTimeout(150)
  await page.mouse.up()
  await expect(title).toContainText(to + 1 + ' 月')
  await page.mouse.click(at(month), y)
  await expect(title).toContainText(ahead(0))
  await expect
    .poll(
      async () => {
        const ball = (await page.locator('.ball').boundingBox())!
        return Math.abs(ball.x + ball.width / 2 - at(month))
      },
      { timeout: 7000 },
    )
    .toBeLessThan(3)
})
test('切页时旧页滑走就收掉，点过的印子也不留', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page, 'gemini')
  await button(page, '统计').click()
  await expect(page.locator('main:not(.ghost) .almanac')).toHaveCount(0)
  await expect(page.locator('.ghost, .stamp')).toHaveCount(0)
  await button(page, '账单').click()
  await expect(page.locator('main:not(.ghost) .hero')).toBeVisible()
  await expect(page.locator('.ghost, .stamp')).toHaveCount(0)
})
for (const theme of ['gpt', 'claude', 'gemini'])
  test(`日历：${theme} 的小兽放到哪天就选中哪天，说完自己跳回去`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await open(page, theme)
    const her = page.locator('.chibi')
    await expect(her.locator('canvas')).toBeVisible()
    await page.waitForTimeout(1200)
    const spot = () =>
      her.evaluate((e) => [e.getBoundingClientRect().x, e.getBoundingClientRect().y])
    const cell = (await page.locator('.cell').nth(9).boundingBox())!
    // 落在哪天看她的脚，她吊在手底下，所以手要高出一个她
    const [tx, ty] = [cell.x + cell.width / 2, cell.y + cell.height / 2 - 94]
    // 猫闲不住，抓不到就再抓一次
    const seat = async () => (await page.locator('.pane').boundingBox())!.y
    let [fx, fy] = [0, 0]
    await expect(async () => {
      const [x, y] = await spot()
      await page.mouse.move(x, y - 30)
      await page.mouse.down()
      // 一下子拽开会算成拖得太快，她会脱手
      for (let k = 1; k <= 4; k++) {
        ;[fx, fy] = [x - 6 * k, y - 30 + 3 * k]
        await page.mouse.move(fx, fy)
        await page.waitForTimeout(24)
      }
      const pose = await her.getAttribute('data-pose')
      if (pose !== 'held') await page.mouse.up()
      expect(pose).toBe('held')
    }).toPass()
    // 等她在手指下面挂稳，再从手指现在的位置慢慢拖过去，太快会脱手
    await page.waitForTimeout(600)
    for (let i = 1; i <= 14; i++) {
      await page.mouse.move(fx + ((tx - fx) * i) / 14, fy + ((ty - fy) * i) / 14)
      await page.waitForTimeout(24)
    }
    await page.waitForTimeout(200)
    await page.mouse.up()
    await expect(page.locator('.cell').nth(9)).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.bubble')).toHaveText(/^10 号，/)
    await expect(her).toHaveAttribute('data-pose', /idle|blink/)
    await expect
      .poll(async () => (await spot())[1] - (await seat()), { timeout: 6000 })
      // 猫会在沿口上蹦，龙坐在圆镜的弧上，都不会再往下掉
      .toBeLessThan(40)
  })
test('日历：关掉插画或互动就没有小兽和星云，隐藏金额时一个数都不露', async ({ page }) => {
  await open(page)
  await expect(page.locator('.chibi')).toHaveCount(1)
  await button(page, '切换主题').click()
  await page.getByLabel('立绘互动').uncheck()
  await button(page, '关闭').click()
  await expect(page.locator('.chibi, .nebula, .twins')).toHaveCount(0)
  await button(page, '账单').click()
  await button(page, '隐藏金额').click()
  await button(page, '日历').click()
  expect(await page.locator('.almanac').innerText()).not.toMatch(/\d[.,]\d\d/)
  expect(
    await page
      .locator('.cell')
      .evaluateAll((c) => c.map((e) => e.getAttribute('aria-label')).join()),
  ).not.toMatch(/\d\.\d\d/)
})
for (const width of [320, 390, 430])
  test(`底栏五格在 ${width} 宽时都露得出来，日历不横向溢出`, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 })
    await open(page)
    const tabs = page.locator('nav > button')
    await expect(tabs).toHaveCount(5)
    for (const tab of await tabs.all()) {
      const box = (await tab.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(width)
      expect(box.height).toBeGreaterThanOrEqual(44)
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0)
  })
