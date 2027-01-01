import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  chinese,
  drawn,
  monthReport,
  previousMonth,
  remark,
  streaks,
  tiles,
  unlit,
} from '../src/report.ts'
import { readdirSync, readFileSync } from 'node:fs'
import { labelOf } from '../src/labels.ts'
import { fresh, record, type Kind } from '../src/model.ts'

const entry = (category: string, amount: number, date: string, note = '', kind: Kind = '支出') =>
  record({ id: '', category, kind, note, amount }, date + 'T12:00')

test('月份和天数读成中文，上个月能跨年', () => {
  assert.deepEqual([1, 9, 10, 11, 12, 20, 31, 99, 120].map(chinese), [
    '一',
    '九',
    '十',
    '十一',
    '十二',
    '二十',
    '三十一',
    '九十九',
    '120',
  ])
  assert.equal(previousMonth('2027-01'), '2026-12')
  assert.equal(previousMonth('2026-11'), '2026-10')
})
test('星座由最大的一笔的分类决定，每月固定的账不参选', () => {
  const b = fresh()
  const name = (...entries: typeof b.entries) =>
    monthReport({ ...b, entries }, '2026-11')!.figure.name
  const day = '2026-11-02'
  assert.equal(name(entry('餐饮', 9000, day), entry('购物', 500000, day, '新手机')), '提袋座')
  assert.equal(name(entry('餐饮', 9000, day, '和老王吃火锅'), entry('交通', 300, day)), '餐盘座')
  assert.equal(name(entry('餐饮', 9000, day), entry('交通', 300, day)), '餐盘座')
  assert.equal(name(entry('房租', 300000, day), entry('居家', 9000, day, '猫粮')), '屋檐座')
  assert.equal(name(entry('房租', 300000, day)), '钥匙座', '只有房租时就是钥匙')
  assert.equal(name(entry('工资', 900000, day, '', '收入'), entry('学习', 100, day)), '书页座')
  assert.equal(name(entry('工资', 900000, day, '', '收入')), '金币座')
  assert.equal(name(entry('constructor', 100, day)), '无名座')
  const net = { ...b.presets[0], category: '学习', note: '网课', day: 3 }
  const entries = [entry('学习', 90000, day, '网课'), entry('零食', 900, day)]
  assert.equal(monthReport({ ...b, presets: [net], entries }, '2026-11')!.figure.name, '糖果座')
})
test('标签认得出备注里的东西，格子和图集对得上，像的词不认错', () => {
  const ids = (file: string) =>
    [...readFileSync(file, 'utf8').matchAll(/<g id="([a-z-]+)"/g)].map((m) => m[1])
  const labels = ids('public/gpt-labels.svg')
  assert.equal(labels.length, 28)
  assert.equal(ids('public/gpt-icons.svg').length, 20)
  for (const [note, id] of [
    ['新手机', 'phone'],
    ['苹果手机', 'phone'],
    ['和老王吃火锅', 'hotpot'],
    ['猫粮', 'cat'],
    ['宠物', 'dog'],
    ['打车', 'car'],
    ['电影票', 'clapperboard'],
    ['酒店', 'bed'],
    ['理发', 'scissors'],
    ['手办', 'bear'],
  ])
    assert.equal(labels[labelOf(note)!], id, note)
  for (const note of ['', '早饭', '热狗', '桌游', '起床气', '地铁'])
    assert.equal(labelOf(note), undefined, note)
})
test('登记过专属插画的月份都有图，有图的都登记了', () => {
  for (const theme of ['gpt', 'claude', 'gemini'] as const) {
    const listed = Object.keys(drawn[theme] ?? {}).map(Number)
    const files = readdirSync('public')
      .map((f) => new RegExp(`^${theme}-month-(\\d+)\\.avif$`).exec(f)?.[1])
      .filter((m) => m)
      .map(Number)
    assert.deepEqual(
      listed,
      files.sort((a, b) => a - b),
      theme,
    )
  }
})
test('月报先给有用的数：花了多少、比上月、三大类、变化最大的一类', () => {
  const b = fresh()
  b.entries = [
    entry('餐饮', 40000, '2026-11-02'),
    entry('购物', 50000, '2026-11-20'),
    entry('交通', 10000, '2026-11-20'),
    entry('工资', 900000, '2026-11-08', '', '收入'),
    entry('餐饮', 38000, '2026-10-08'),
    entry('购物', 20000, '2026-10-09'),
    entry('娱乐', 22000, '2026-10-10'),
  ]
  const r = monthReport({ ...b, budget: 125000 }, '2026-11')!
  assert.deepEqual(r.parts, [
    { name: '购物', amount: 50000, share: 0.5 },
    { name: '餐饮', amount: 40000, share: 0.4 },
    { name: '交通', amount: 10000, share: 0.1 },
  ])
  assert.deepEqual(r.notes, ['涨得最多的是购物，比上月多了一倍以上。', '娱乐这个月几乎没花。'])
  assert.deepEqual(tiles(r, true), [
    ['支出', '1,000'],
    ['比上月', '+25%'],
    ['预算用了', '80%'],
  ])
  assert.deepEqual(tiles(r, false), [
    ['比上月', '+25%'],
    ['预算用了', '80%'],
    ['记账', '3 天'],
  ])
  assert.equal(monthReport(b, '2026-09'), undefined)
  assert.deepEqual(tiles(monthReport({ ...b, entries: [b.entries[3]] }, '2026-11')!, true), [
    ['记账', '1 天'],
    ['进账', '9,000'],
  ])
})
test('不带金额的图里没有任何金额和备注，她的话在最后单独成段', () => {
  const b = fresh()
  for (let d = 1; d <= 28; d++)
    b.entries.push(
      entry(
        d % 3 ? '餐饮' : '购物',
        12345 + d * 777,
        `2026-11-${String(d).padStart(2, '0')}`,
        '私密备注' + d,
      ),
      entry('餐饮', 45678 + d, `2026-10-${String(d).padStart(2, '0')}`, '旧备注'),
    )
  for (const budget of [undefined, 100000, 99999999]) {
    const r = monthReport({ ...b, budget }, '2026-11')!
    for (const theme of ['gpt', 'claude', 'gemini'] as const) {
      const text = [...tiles(r, false).flat(), ...r.notes, remark(r, theme)].join('|')
      assert.ok(!/元|备注|私密|\d{4,}|\d[.,]\d/.test(text), text)
    }
    assert.match(remark(r, 'gemini'), /^十一月连成了.+你居然说像.+28 颗星.+稳稳接住了/)
    assert.match(remark(r, 'claude'), /^十一月连成了.+我不会说谎：这 28 颗星/)
    assert.match(remark(r, 'gpt'), /^综合来看，十一月连成了.+但不能排除是.+有待进一步说明。$/)
  }
})
test('连续天数：同一天多笔算一天，今天没记不算断，断了重新数，最长的留着', () => {
  const days = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) =>
      new Date(Date.UTC(2026, 0, from + i)).toISOString().slice(0, 16),
    )
  assert.deepEqual(streaks([], '2026-02-01'), { best: 0, current: 0 })
  assert.deepEqual(streaks([...days(1, 31), ...days(5, 6)], '2026-01-31'), {
    best: 31,
    current: 31,
  })
  assert.deepEqual(streaks(days(1, 30), '2026-01-31'), { best: 30, current: 30 })
  assert.deepEqual(streaks(days(1, 30), '2026-02-01'), { best: 30, current: 0 })
  assert.deepEqual(streaks([...days(1, 10), ...days(12, 14)], '2026-01-14'), {
    best: 10,
    current: 3,
  })
  assert.deepEqual(streaks(days(1, 40), '2026-01-05'), { best: 5, current: 5 }, '预记的将来不算')
})
test('安卓外壳按扩展名放行文件，用到的图片格式都在名单里', () => {
  const java = readFileSync(
    'android/app/src/main/java/app/xingjian/ledger/MainActivity.java',
    'utf8',
  )
  const allowed = java.match(/TYPES = Map\.of\(([^)]+)\)/)![1]
  for (const type of new Set(readdirSync('public').map((f) => f.split('.').pop())))
    assert.ok(allowed.includes(`"${type}"`), type)
})

test('没点亮的月份从这个月往后排，哪年记过都算点亮，每个主题都有剪影', () => {
  assert.deepEqual(unlit(['2026-12', '2026-10'], '2026-12'), [1, 2, 3, 4, 5, 6, 7, 8, 9, 11])
  // 新的一月还没记账，去年的十二月仍是亮的
  assert.deepEqual(unlit(['2026-12'], '2027-01'), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  const all = Array.from({ length: 12 }, (_, i) => `2025-${String(i + 1).padStart(2, '0')}`)
  assert.deepEqual(unlit(all, '2026-12'), [])
  const files = readdirSync('public')
  for (const theme of Object.keys(drawn)) assert.ok(files.includes(theme + '-month-shade.webp'))
})
