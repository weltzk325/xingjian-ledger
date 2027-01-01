import { test, expect } from '@playwright/test'
test('手机上用快捷模板记账并在离线时重开', async ({ page, context }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '早餐' }).click()
  await page.getByLabel('金额（元）').fill('12.50')
  await page.getByRole('button', { name: '保存账单' }).click()
  await expect(page.getByText('−12.50', { exact: true })).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText('−12.50', { exact: true })).toBeVisible()
})
test('先下必需的文件就能离线，其余图片随后在后台补齐', async ({ page, context }) => {
  await page.goto('/')
  const cached = () =>
    page.evaluate(async () => {
      const [name] = (await caches.keys()).filter((k) => k.endsWith('files'))
      return name ? (await (await caches.open(name)).keys()).map((r) => r.url) : []
    })
  const has = async (part: string) => (await cached()).filter((u) => u.includes(part)).length
  await page.evaluate(async () => void (await navigator.serviceWorker.ready))
  expect(await has('-home.webp')).toBe(3)
  expect(await has('/index.html')).toBe(1)
  // 三十六张画，三张剪影
  await expect.poll(() => has('-month-'), { timeout: 12000 }).toBe(39)
  await expect.poll(() => has('-unlock.webp')).toBe(3)
  await context.setOffline(true)
  const width = await page.evaluate(async () => {
    const img = new Image()
    img.src = './claude-month-6.avif'
    await img.decode()
    return img.width
  })
  expect(width).toBe(1080)
})
test('切换主题不影响示例数据，隐藏金额，退出示例后个人账本为空', async ({ page }) => {
  await page.goto('/?demo=1')
  for (const theme of ['GPT', 'Claude']) {
    await page.getByRole('button', { name: '切换主题' }).click()
    await page.getByRole('button', { name: theme, exact: true }).click()
    await page.getByRole('button', { name: '关闭' }).click()
    await expect(page.locator('.root')).toHaveAttribute('data-theme', theme.toLowerCase())
    await expect(page.getByText('−28.00', { exact: true })).toBeVisible()
    for (const width of [320, 375, 390, 430, 1280]) {
      await page.setViewportSize({ width, height: 844 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    }
  }
  await page.getByLabel('隐藏金额').click()
  await expect(page.getByText('−28.00', { exact: true })).toHaveCount(0)
  await page.getByText('退出示例').click()
  await expect(page.getByText('还没有账单')).toBeVisible()
})
test('新建分类和固定快捷键，撤销快捷账并编辑删除原账', async ({ page }) => {
  await page.goto('/')
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  await btn('记一笔').click()
  await btn('添加分类').click()
  await page.getByLabel('分类名称').fill('手作')
  await btn('确认添加').click()
  await page.getByLabel('金额（元）').fill('39.8')
  await page.getByLabel('备注').fill('陶艺')
  await page.getByLabel('同时设为固定快捷键').check()
  await btn('保存账单').click()
  await btn('陶艺').click()
  await expect(page.getByText('−39.80', { exact: true })).toHaveCount(2)
  await btn('撤销').click()
  await expect(page.getByText('−39.80', { exact: true })).toHaveCount(1)
  await page.getByText('−39.80', { exact: true }).click()
  await page.getByLabel('金额（元）').fill('30')
  await btn('保存账单').click()
  await page.getByText('−30.00', { exact: true }).click()
  await btn('删除账单').click()
  await btn('确认删除').click()
  await expect(page.getByText('还没有账单')).toBeVisible()
})
test('可预览恢复备份、切换月份并筛选支出', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('数据与设置').click()
  const b = {
    version: 1,
    categories: ['午饭'],
    presets: [],
    entries: [
      {
        id: 'a',
        kind: '支出',
        amount: 808,
        category: '午饭',
        channel: '现金',
        note: '面馆',
        date: '2025-01-11T11:11',
        source: '手记',
      },
    ],
  }
  await page.locator('input[type=file]').setInputFiles({
    name: 'test.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(b)),
  })
  await page.getByText('确认合并').click()
  await expect(page.getByText('−8.08', { exact: true })).toBeVisible()
  await page.getByLabel('上个月').click()
  await expect(page.getByText('还没有账单')).toBeVisible()
  await page.getByLabel('下个月').click()
  await page.getByLabel('搜索账单').click()
  await page.getByPlaceholder('搜索分类、备注、对象或场合').fill('超市')
  await expect(page.getByText('没有符合条件的账单')).toBeVisible()
})
for (const theme of ['GPT', 'Claude'])
  for (const view of ['账单', '统计', '空账本'])
    test(`插画上的文字与图标对比度 · ${theme} ${view}`, async ({ page }) => {
      await page.goto(view === '空账本' ? '/' : '/?demo=1')
      await page.getByLabel('切换主题').click()
      await page.getByRole('button', { name: theme, exact: true }).click()
      await page.getByRole('button', { name: '关闭' }).click()
      if (view === '统计') await page.getByRole('button', { name: view, exact: true }).click()
      await page.evaluate(async () => {
        for (const el of document.querySelectorAll('.world i, .world .cam')) {
          const src = getComputedStyle(el).backgroundImage.split('"')[1]
          if (!src) continue
          const img = new Image()
          img.src = src
          await img.decode()
        }
      })
      for (const width of [320, 390, 430, 1280, 1600]) {
        await page.setViewportSize({ width, height: 844 })
        const boxes = await page.evaluate(() => {
          const items: { label: string; color: string; icon: boolean; box: number[] }[] = []
          const scope = 'header, .hero, .period-bar, .report-top, main .heading'
          for (const area of document.querySelectorAll(scope))
            for (const el of area.querySelectorAll('*')) {
              // 自带底色的按钮由整页对比度测试覆盖，底栏不在插画上
              if (el.closest('.primary,.segment') || (width() < 821 && el.closest('nav'))) continue
              const css = getComputedStyle(el)
              const save = (r: DOMRect, icon: boolean) => {
                // 首屏以外截不到图，也没有插画
                if (r.width && r.height && r.bottom <= innerHeight)
                  items.push({
                    label:
                      el.closest('[aria-label]')?.getAttribute('aria-label') + ' ' + el.textContent,
                    color: css.color,
                    icon,
                    box: [r.x, r.y, r.width, r.height],
                  })
              }
              if (el.tagName === 'svg') save(el.getBoundingClientRect(), true)
              else
                for (const node of el.childNodes)
                  if (node.nodeType === 3 && node.textContent?.trim()) {
                    const range = new Range()
                    range.selectNodeContents(node)
                    save(range.getBoundingClientRect(), false)
                  }
            }
          function width() {
            return document.documentElement.clientWidth
          }
          return items
        })
        const style = await page.addStyleTag({
          content: 'header *, main * { visibility:hidden!important; transition:none!important }',
        })
        // 改完窗口大小要等重绘，否则 WebKit 偶尔截到上一个宽度的画面
        await page.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
        )
        const png = await page.screenshot({ scale: 'css' })
        await style.evaluate((el) => el.parentNode?.removeChild(el))
        const failures = await page.evaluate(
          async ({ boxes, src }) => {
            const img = new Image()
            img.src = src
            await img.decode()
            const c = document.createElement('canvas')
            c.width = img.width
            c.height = img.height
            const ctx = c.getContext('2d')!
            ctx.drawImage(img, 0, 0)
            const f = (n: number) => (n <= 10 ? n / 3294.6 : ((n / 255 + 0.055) / 1.055) ** 2.4)
            const light = (r: number, g: number, b: number) =>
              0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
            const results = []
            for (const { box, color, icon, label } of boxes) {
              const [r, g, b] = color.match(/\d+/g)!.map(Number)
              const fg = light(r, g, b)
              const data = ctx.getImageData(box[0], box[1], box[2], box[3]).data
              let ratio = 21
              for (let i = 0; i < data.length; i += 4) {
                const bg = light(data[i], data[i + 1], data[i + 2])
                ratio = Math.min(ratio, (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05))
              }
              if (ratio < (icon ? 3 : 4.5)) results.push(label + ' ' + ratio.toFixed(2))
            }
            return results
          },
          { boxes, src: 'data:image/png;base64,' + png.toString('base64') },
        )
        expect.soft(failures, `${theme} ${view} ${width}`).toEqual([])
      }
    })
test('窄屏九位数收入显示完整，分类可使用普通英文单词，CSV 导出可读', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/')
  await page.getByRole('button', { name: '记一笔', exact: true }).click()
  await page.getByRole('button', { name: '收入', exact: true }).click()
  await page.getByLabel('添加分类').click()
  await page.getByLabel('分类名称').fill('constructor')
  await page.getByText('确认添加').click()
  await page.getByLabel('金额（元）').fill('999999999.99')
  await page.getByRole('button', { name: '保存账单' }).click()
  await expect(page.getByText('+999,999,999.99', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await page.getByLabel('数据与设置').click()
  const download = page.waitForEvent('download')
  await page.getByText('导出 CSV 明细').click()
  const { readFile } = await import('node:fs/promises')
  expect(await readFile(await (await download).path(), 'utf8')).toContain(
    '收入,constructor,999999999.99,99999999999',
  )
})
test('新设备首次恢复保留备份中的固定模板，重复合并不增账', async ({ page }) => {
  await page.goto('/')
  const b = {
    version: 1,
    categories: ['餐饮'],
    presets: [
      {
        id: 'default0',
        kind: '支出',
        amount: 1050,
        category: '餐饮',
        channel: '现金',
        note: '面包',
      },
    ],
    entries: [],
  }
  async function upload() {
    await page.getByLabel('数据与设置').click()
    await page.locator('input[type=file]').setInputFiles({
      name: 'test.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(b)),
    })
    await page.getByText('确认合并').click()
  }
  await upload()
  await page.getByRole('button', { name: '面包' }).click()
  await expect(page.getByText('−10.50', { exact: true })).toBeVisible()
  await upload()
  await expect(page.getByText('−10.50', { exact: true })).toHaveCount(1)
})
