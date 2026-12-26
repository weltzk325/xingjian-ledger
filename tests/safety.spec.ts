import { test, expect, type Page } from '@playwright/test'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const entry = (id: string, amount: number) => ({
  id,
  kind: '支出',
  amount,
  category: '餐饮',
  channel: '现金',
  note: id,
  date: '2026-12-01T12:00',
  source: '手记',
})
async function spend(page: Page, amount: string) {
  await button(page, '早餐').click()
  await page.getByLabel('金额（元）').fill(amount)
  await button(page, '保存账单').click()
  await expect(page.getByText('−' + Number(amount).toFixed(2), { exact: true })).toBeVisible()
}
async function importBook(page: Page, entries: object[]) {
  await button(page, '数据与设置').click()
  await page.locator('input[type=file]').setInputFiles({
    name: 'b.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 1, categories: ['餐饮'], presets: [], entries })),
  })
  await page.getByText('确认合并').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}
/** 直接读写本机库，用来制造和检查应用界面做不到的状态。 */
const idb = (page: Page, key: string, value?: unknown) =>
  page.evaluate(
    ([key, value]) =>
      new Promise<any>((resolve, reject) => {
        const open = indexedDB.open('yuelian-v1', 1)
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction('local', 'readwrite')
          const got = value
            ? tx.objectStore('local').put(value, key as string)
            : tx.objectStore('local').get(key as string)
          tx.oncomplete = () => {
            open.result.close()
            resolve(got.result)
          }
        }
      }),
    [key, value] as const,
  )

test('导入前自动留恢复点，恢复后可撤销且重开仍在', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T09:00'))
  await page.goto('/')
  await spend(page, '12')
  await importBook(page, [entry('a', 500), entry('b', 600)])
  await button(page, '数据与设置').click()
  await page.getByText('恢复点').click()
  await expect(page.getByRole('dialog')).toContainText('导入前 · 1 笔')
  await page.getByText('导入前 · 1 笔').click()
  await expect(page.getByRole('dialog')).toContainText('当时的 1 笔，现在有 3 笔')
  await button(page, '确认恢复').click()
  await expect(page.getByText('−5.00', { exact: true })).toHaveCount(0)
  await button(page, '撤销').click()
  await expect(page.getByText('−5.00', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByText('−5.00', { exact: true })).toBeVisible()
  expect((await idb(page, 'points')).map((p: any) => p.reason)).toContain('恢复前')
})
test('每日恢复点一天一份，最多七份，过期正文一并删除', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-01T09:00'))
  await page.goto('/')
  await spend(page, '1')
  let first = ''
  for (let day = 2; day <= 10; day++) {
    await page.clock.setFixedTime(new Date(`2026-12-${String(day).padStart(2, '0')}T09:00`))
    await spend(page, String(day))
    if (day === 2) {
      await spend(page, '2.5')
      const points = await idb(page, 'points')
      expect(points).toHaveLength(1)
      expect(points[0].count).toBe(1)
      first = points[0].id
    }
  }
  const points = await idb(page, 'points')
  expect(points).toHaveLength(7)
  expect(points[0].time).toBe('2026-12-10T09:00')
  expect(await idb(page, 'point:' + first)).toBeUndefined()
  expect((await idb(page, 'point:' + points[0].id)).entries).toHaveLength(points[0].count)
})
test('空间不足时照常记账，高风险操作则停止且不改动账本', async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value, key) {
      if (String(key).startsWith('point')) throw new DOMException('空间不足', 'QuotaExceededError')
      return put.call(this, value, key)
    }
  })
  await page.goto('/')
  await spend(page, '3')
  await spend(page, '4')
  let warning = ''
  page.on('dialog', (d) => {
    warning = d.message()
    void d.accept()
  })
  await button(page, '数据与设置').click()
  await page.getByText('分类管理').click()
  await button(page, '编辑旅行').click()
  await button(page, '删除分类').click()
  await button(page, '确认删除').click()
  await expect.poll(() => warning).toContain('未保存')
  const saved = await idb(page, 'ledger')
  expect(saved.book.categories).toContain('旅行')
  expect(saved.book.entries).toHaveLength(2)
})
test('账本损坏时可导出原始数据并从恢复点找回', async ({ page }) => {
  await page.goto('/')
  await spend(page, '12')
  await importBook(page, [entry('a', 500)])
  const old = await idb(page, 'ledger')
  await idb(page, 'ledger', { ...old, book: { ...old.book, entries: [{ id: 'broken' }] } })
  await page.reload()
  await expect(page.getByText('账本暂时无法打开')).toBeVisible()
  const download = page.waitForEvent('download')
  await button(page, '导出原始数据').click()
  expect(await readFile(await (await download).path(), 'utf8')).toContain('broken')
  await page.getByText('导入前 · 1 笔').click()
  await button(page, '确认恢复').click()
  await expect(page.getByText('−12.00', { exact: true })).toBeVisible()
})
test('记录上次导出日期', async ({ page }) => {
  await page.goto('/')
  await spend(page, '12')
  await button(page, '数据与设置').click()
  await expect(page.getByText('还没有导出过')).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByText('导出 JSON 备份').click()
  await download
  await expect(page.getByText('上次导出 20')).toBeVisible()
  await page.reload()
  await button(page, '数据与设置').click()
  await expect(page.getByText('上次导出 20')).toBeVisible()
})
test('新版本就绪后提示，点击才切换', async ({ page }) => {
  let release = 1
  const types: Record<string, string> = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.svg': 'image/svg+xml',
  }
  const server = createServer(async (req, res) => {
    const path = new URL(req.url!, 'http://x').pathname
    const file = path === '/' ? '/index.html' : path
    try {
      let body: Buffer | string = await readFile(join('dist', file))
      if (file === '/sw.js') body = body.toString() + '\n// release ' + release
      res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream')
      res.setHeader('cache-control', 'no-store')
      res.end(body)
    } catch {
      res.statusCode = 404
      res.end()
    }
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  await page.addInitScript(() => localStorage.setItem('yl-guide', '1'))
  try {
    await page.goto(`http://127.0.0.1:${(server.address() as any).port}/`)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    const notice = button(page, '新版本已就绪，点此更新')
    await expect(notice).toHaveCount(0)
    release = 2
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update())
    await expect(notice).toBeVisible()
    await page.evaluate(() => ((window as any).before = true))
    await notice.click()
    await page.waitForFunction(() => !(window as any).before)
    await expect(button(page, '早餐')).toBeVisible()
    await expect(notice).toHaveCount(0)
  } finally {
    server.closeAllConnections()
    server.close()
  }
})
