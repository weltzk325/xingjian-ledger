import { test, expect, type Page } from '@playwright/test'

async function android(page: Page) {
  await page.addInitScript(() => {
    let enabled = false
    let sources: string[] = []
    const shell = {
      insets: () => '0,0',
      paint: () => {},
      remind: () => {},
      askNotify: () => {},
      save: () => {},
      share: () => {},
      paymentStatus: () =>
        JSON.stringify({
          enabled,
          sources,
          granted: !!sessionStorage.access,
          connected: !!sessionStorage.access,
        }),
      configurePayments: (on: boolean, names: string) => {
        enabled = on
        sources = JSON.parse(names)
        return true
      },
      paymentAccess: () => {
        sessionStorage.access = '1'
        window.dispatchEvent(new Event('xj-payments'))
      },
      payments: () => sessionStorage.payments || '[]',
      acknowledgePayments: () => {
        if (sessionStorage.interrupt) return false
        sessionStorage.payments = '[]'
        return true
      },
    }
    Object.assign(window, { XingjianApp: shell })
  })
}

test('安卓个人账本选来源、主动授权、可暂停，示例和网页不显示入口', async ({ page }) => {
  const settings = page.getByLabel('数据与设置')
  const auto = page.getByRole('button', { name: /消费自动记账/ })
  await page.goto('/')
  await settings.click()
  await expect(auto).toHaveCount(0)
  await android(page)
  await page.goto('/?demo=1')
  await settings.click()
  await expect(auto).toHaveCount(0)
  await page.goto('/')
  await settings.click()
  await page.getByText('功能指南').click()
  await expect(page.getByText('消费自动记账', { exact: true })).toBeVisible()
  await expect(page.getByText('分享图', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '关闭', exact: true }).click()
  await auto.click()
  await expect(page.getByText('未开启', { exact: true })).toBeVisible()
  await page.getByLabel('微信支付', { exact: true }).check()
  await page.getByRole('button', { name: '开启并去授权' }).click()
  await expect(page.getByText('正在自动记账')).toBeVisible()
  await page.getByRole('button', { name: '暂停自动记账' }).click()
  await expect(page.getByText('已暂停')).toBeVisible()
})
async function incoming(page: Page, interrupt = false) {
  await page.evaluate((stop) => {
    const d = new Date()
    const date = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
    if (stop) sessionStorage.interrupt = 'yes'
    sessionStorage.payments = JSON.stringify([
      {
        id: 'pay-1',
        seq: 1,
        amount: 1250,
        date,
        source: '微信支付',
        category: '餐饮',
        note: '晨光面馆',
      },
    ])
    window.dispatchEvent(new Event('xj-payments'))
  }, interrupt)
}

test('收到消费后写入个人流水，重开不重复，搜索来源并可修改', async ({ page }) => {
  await android(page)
  await page.goto('/')
  await page.getByText('还没有账单').waitFor()
  await incoming(page)
  await expect(page.getByText('晨光面馆', { exact: true })).toBeVisible()
  await expect(page.getByText('−12.50', { exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(() => sessionStorage.payments)).toBe('[]')
  await page.reload()
  await incoming(page)
  await page.getByLabel('搜索账单').click()
  await page.getByRole('searchbox').fill('自动')
  await expect(page.locator('.journal .row')).toHaveCount(1)
  await page.getByText('晨光面馆', { exact: true }).click()
  await page.getByLabel('金额（元）').fill('13')
  await page.getByRole('button', { name: '保存账单' }).click()
  await expect(page.getByText('−13.00', { exact: true })).toBeVisible()
})

test('输入期间不打断，撤销后安卓重试也不会把账单带回来', async ({ page }) => {
  await android(page)
  await page.goto('/')
  await page.getByRole('button', { name: '早餐', exact: true }).click()
  await page.getByLabel('金额（元）').fill('77.23')
  await incoming(page, true)
  await expect(page.getByLabel('金额（元）')).toHaveValue('77.23')
  await page.getByRole('button', { name: '关闭', exact: true }).click()
  await page.getByText('晨光面馆', { exact: true }).waitFor()
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(page.getByText('还没有账单')).toBeVisible()
  await page.evaluate(() => sessionStorage.removeItem('interrupt'))
  await page.reload()
  await expect.poll(() => page.evaluate(() => sessionStorage.payments)).toBe('[]')
  await expect(page.getByText('还没有账单')).toBeVisible()
})

test('示例不能消耗后台流水，写入失败时保留到重开重试', async ({ page }) => {
  await android(page)
  await page.goto('/?demo=1')
  await incoming(page)
  await expect(page.getByText('晨光面馆', { exact: true })).toHaveCount(0)
  await page.addInitScript(() => {
    if (!sessionStorage.failOnce) {
      sessionStorage.failOnce = 'yes'
      IDBObjectStore.prototype.put = () => {
        throw new DOMException('空间不足', 'QuotaExceededError')
      }
    }
  })
  await page.goto('/')
  await expect(page.getByText(/消费未同步/)).toBeVisible()
  await expect(page.getByText('还没有账单')).toBeVisible()
  await page.reload()
  await expect(page.getByText('晨光面馆', { exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(() => sessionStorage.payments)).toBe('[]')
})

test('两个窗口账本版本冲突时，不确认消费，重新打开保留两方的账', async ({ page, context }) => {
  await android(page)
  await page.goto('/')
  await page.getByText('还没有账单').waitFor()
  const other = await context.newPage()
  await other.goto('/')
  await other.getByRole('button', { name: '早餐', exact: true }).click()
  await other.getByLabel('金额（元）').fill('7')
  await other.getByRole('button', { name: '保存账单' }).click()
  await expect(other.getByText('−7.00', { exact: true })).toBeVisible()
  await other.close()
  await incoming(page)
  await expect(page.getByText(/消费未同步/)).toBeVisible()
  await page.reload()
  await expect(page.getByText('−12.50', { exact: true })).toBeVisible()
  await expect(page.getByText('−7.00', { exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(() => sessionStorage.payments)).toBe('[]')
})

test('空间不够留恢复点时，自动记的账照样存下', async ({ page }) => {
  await android(page)
  await page.goto('/')
  await page.getByText('还没有账单').waitFor()
  await incoming(page)
  await expect(page.getByText('晨光面馆', { exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(() => sessionStorage.payments)).toBe('[]')
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value, key) {
      if (String(key).startsWith('point')) throw new DOMException('空间不足', 'QuotaExceededError')
      return put.call(this, value, key)
    }
  })
  await page.reload()
  await page.getByText('晨光面馆', { exact: true }).waitFor()
  await page.evaluate(() => {
    sessionStorage.payments = JSON.stringify([
      {
        id: 'pay-2',
        seq: 2,
        amount: 660,
        date: new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16),
        source: '支付宝',
        category: '零食',
        note: '青禾茶铺',
      },
    ])
    window.dispatchEvent(new Event('xj-payments'))
  })
  await expect(page.getByText('青禾茶铺', { exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(() => sessionStorage.payments)).toBe('[]')
})

test('搜一个「手」字，不会把所有手记的账都翻出来', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '早餐', exact: true }).click()
  await page.getByLabel('金额（元）').fill('7')
  await page.getByRole('button', { name: '保存账单' }).click()
  await page.getByLabel('搜索账单').click()
  await expect(page.locator('.journal .row')).toHaveCount(1)
  await page.getByRole('searchbox').fill('手')
  await expect(page.locator('.journal .row')).toHaveCount(0)
})
