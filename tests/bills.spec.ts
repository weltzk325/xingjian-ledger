import { expect, test, type Page } from '@playwright/test'

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const at = (page: Page, time: string) => page.clock.setFixedTime(new Date(time))
/** 在日历上新增一份，返回后回到日历页。 */
async function add(page: Page, name: string, amount: string, start: string, auto = false) {
  await button(page, '新增').click()
  await page.getByLabel('名称').fill(name)
  if (amount) await page.getByLabel('金额（元）').fill(amount)
  await page.getByLabel('开始日期').fill(start)
  if (auto) await page.getByLabel(/到期自动记入/).check()
  await button(page, '保存').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}
const plan = (page: Page, name: string) => page.locator('.standing .due', { hasText: name })

test('定期账单：新增、改周期、设结束日期、删除，已记的账留着', async ({ page }) => {
  await at(page, '2026-12-10T09:00')
  await page.goto('/')
  await button(page, '日历').click()
  await add(page, '会员', '25', '2026-12-08')
  await expect(plan(page, '会员')).toContainText('每月 8 日')
  await expect(page.locator('[data-day="2026-12-08"]')).toHaveClass(/late/)
  await page.locator('[data-day="2026-12-08"]').click()
  await button(page, '记入会员').click()
  await expect(page.locator('[data-day="2026-12-08"]')).toHaveClass(/paid/)
  await plan(page, '会员').click()
  await button(page, '每周').click()
  await page.getByLabel('间隔').selectOption('2')
  await page.getByLabel('到某天为止').check()
  await page.getByLabel('结束日期').fill('2026-12-01')
  await button(page, '保存').click()
  await expect(page.getByRole('alert')).toHaveText('结束日期要在开始日期之后')
  await page.getByLabel('结束日期').fill('2026-12-25')
  await button(page, '保存').click()
  await expect(plan(page, '会员')).toContainText('每 2 周 · 周二')
  await expect(page.locator('.cell.has')).toHaveCount(2)
  await plan(page, '会员').click()
  await button(page, '删除').click()
  await button(page, '确认删除').click()
  await expect(plan(page, '会员')).toHaveCount(0)
  // 补记的账落在今天
  await page.locator('[data-day="2026-12-10"]').click()
  await expect(page.locator('.agenda .row')).toContainText('25.00')
  await button(page, '撤销').click()
  await expect(plan(page, '会员')).toHaveCount(1)
})
test('自动记入：到期打开就记上并说一声，撤销后不再自动，重新打开也不重记', async ({ page }) => {
  await at(page, '2026-12-10T09:00')
  await page.goto('/')
  await button(page, '日历').click()
  await add(page, '房租', '2500', '2026-12-05', true)
  // 开启之前就过期的不动
  await expect(page.locator('[data-day="2026-12-05"]')).toHaveClass(/late/)
  await add(page, '鲜花', '39.9', '2026-12-10', true)
  await expect(page.getByText('自动记入了鲜花')).toBeVisible()
  await expect(page.locator('[data-day="2026-12-10"]')).toHaveClass(/paid/)
  await at(page, '2027-01-06T09:00')
  await page.reload()
  await expect(page.getByText('自动记入了房租')).toBeVisible()
  await expect(page.getByText('−2,500.00', { exact: true })).toBeVisible()
  await button(page, '撤销').click()
  await expect(page.getByText('−2,500.00', { exact: true })).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.bill')).toContainText('房租')
  await expect(page.getByText('−2,500.00', { exact: true })).toHaveCount(0)
})
test('记一笔时勾上每个月都有，日历上就有了，这一笔算第一期', async ({ page }) => {
  await at(page, '2026-12-10T09:00')
  await page.goto('/')
  await button(page, '记一笔').click()
  await page.getByLabel('金额（元）').fill('88')
  await page.getByLabel('备注').fill('健身')
  await page.getByLabel('每个月这天都有这笔').check()
  await button(page, '保存账单').first().click()
  await button(page, '日历').click()
  await expect(plan(page, '健身')).toContainText('每月 10 日')
  await expect(page.locator('[data-day="2026-12-10"]')).toHaveClass(/paid/)
})
test('0.7 的每月几号升级成定期账单，升级前留了恢复点，快捷键还在', async ({ page }) => {
  await at(page, '2026-12-10T09:00')
  await page.goto('/')
  await expect(page.locator('.presets')).toBeVisible()
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok, no) => {
      const open = indexedDB.open('yuelian-v1', 1)
      open.onsuccess = () => ok(open.result)
      open.onerror = () => no(open.error)
    })
    const item = { category: '餐饮', note: '旧账', kind: '支出', amount: 100 }
    const book = {
      version: 1,
      categories: ['餐饮', '房租'],
      kinds: { 房租: '支出' },
      presets: [{ id: 'r', category: '房租', note: '房租', kind: '支出', amount: 250000, day: 31 }],
      entries: [{ ...item, id: 'e', date: '2026-12-01T09:00', source: '手记' }],
    }
    const tx = db.transaction('local', 'readwrite')
    tx.objectStore('local').put({ revision: 3, book }, 'ledger')
    await new Promise((ok) => (tx.oncomplete = ok))
    db.close()
  })
  await page.reload()
  await button(page, '日历').click()
  await expect(plan(page, '房租')).toContainText('每月 31 日')
  await expect(page.locator('[data-day="2026-12-31"]')).toHaveClass(/wait/)
  await button(page, '账单').click()
  await expect(page.locator('.presets')).toContainText('房租')
  const points = await page.evaluate(
    () =>
      new Promise<{ reason: string; count: number }[]>((ok) => {
        const open = indexedDB.open('yuelian-v1', 1)
        open.onsuccess = () => {
          const get = open.result.transaction('local').objectStore('local').get('points')
          get.onsuccess = () => ok(get.result)
        }
      }),
  )
  expect(points.map((p) => [p.reason, p.count])).toEqual([['改为定期账单', 1]])
})
test('到期提醒存成日历文件，里面没有金额', async ({ page }) => {
  await page.goto('/?demo=1')
  await button(page, '日历').click()
  await button(page, '到期提醒').click()
  await button(page, '提前 3 天').click()
  const file = page.waitForEvent('download')
  await button(page, '存成日历文件').click()
  const saved = await file
  expect(saved.suggestedFilename()).toBe('星笺定期账单.ics')
  const { readFileSync } = await import('node:fs')
  const text = readFileSync((await saved.path())!, 'utf8')
  expect(text).toContain('SUMMARY:付房租')
  expect(text).not.toMatch(/2,?300/)
})
test('定期账单的入口：日历标题旁、选中那天下面、设置里都能到', async ({ page }) => {
  await at(page, '2026-12-10T09:00')
  await page.goto('/')
  await button(page, '日历').click()
  for (const name of ['新增定期账单', '记下房租、话费、会员', '10 号有要定期付的']) {
    await button(page, name).click()
    await expect(page.getByLabel('开始日期')).toHaveValue('2026-12-10')
    await button(page, '关闭').click()
  }
  await button(page, '账单').click()
  await button(page, '数据与设置').click()
  await page.getByRole('button', { name: /定期账单/ }).click()
  await expect(page.locator('.standing')).toBeInViewport()
})
test('月报：首页提一句，统计页一排随时能翻，前后月直接切', async ({ page }) => {
  await page.goto('/?demo=1')
  // 有到期账单时也照样提
  await expect(page.locator('.bill:not(.notice)')).toHaveCount(1)
  await expect(page.locator('.notice')).toContainText('月连成了一个星座')
  await button(page, '统计').click()
  const cards = page.locator('.shelf .cards button')
  expect(await cards.count()).toBeGreaterThan(11)
  await expect(cards.first()).toContainText('到今天')
  await cards.first().click()
  const dialog = page.getByRole('dialog')
  await expect(button(page, '更近一个月')).toBeDisabled()
  const now = await dialog.locator('.turn span').innerText()
  await button(page, '更早一个月').click()
  await expect(dialog.locator('.turn span')).not.toHaveText(now)
  await expect(button(page, '更近一个月')).toBeEnabled()
})
