import test from 'node:test'
import { calc, press } from '../src/calc.ts'
import assert from 'node:assert/strict'
import {
  budgetState,
  fresh,
  merge,
  record,
  restore,
  summary,
  validate,
  type Entry,
} from '../src/model.ts'
import { revise } from '../src/options.ts'
import { period, trend } from '../src/period.ts'
import { readLook } from '../src/theme.ts'
import { hues, slices } from '../src/slices.ts'

test('预算按分计算，八成提醒，超支为负，未设置时不显示', () => {
  assert.equal(budgetState(undefined, 500), undefined)
  assert.deepEqual(budgetState(1000, 799), { left: 201, ratio: 0.799, level: 'ok' })
  assert.equal(budgetState(1000, 800)!.level, 'near')
  assert.equal(budgetState(1000, 1000)!.level, 'near')
  assert.deepEqual(budgetState(1000, 1001), { left: -1, ratio: 1, level: 'over' })
})
test('旧备份没有预算仍可恢复，合并时本机预算优先，坏预算拒绝', () => {
  assert.equal(restore(JSON.stringify(fresh())).budget, undefined)
  const withBudget = { ...fresh(), budget: 300000 }
  assert.equal(merge(fresh(), withBudget).book.budget, 300000)
  assert.equal(merge({ ...fresh(), budget: 100 }, withBudget).book.budget, 100)
  assert.ok(!('budget' in merge(fresh(), fresh()).book))
  assert.equal(revise(withBudget, '餐饮', '吃饭').budget, 300000)
  for (const budget of [0, -1, 1.5, NaN, '100', 1e12])
    assert.throws(() => validate({ ...fresh(), budget } as never))
})
test('旧主题并入两个整体主题，旧的无图选择变为关闭插画', () => {
  const look = (saved: Record<string, string>) => {
    const { talk, ...rest } = readLook((key) => saved[key] ?? null)
    assert.equal(talk, true)
    return rest
  }
  assert.deepEqual(look({}), { theme: 'gpt', art: true })
  assert.deepEqual(look({ 'yl-theme': 'dragon' }), { theme: 'gpt', art: true })
  assert.deepEqual(look({ 'yl-theme': 'plain' }), { theme: 'gpt', art: false })
  assert.deepEqual(look({ 'yl-theme': 'claude', 'yl-scene-claude': 'claude-study' }), {
    theme: 'claude',
    art: true,
  })
  assert.deepEqual(look({ 'yl-theme': 'claude', 'yl-scene-claude': 'none' }).art, false)
  assert.deepEqual(look({ 'yl-scene-gpt': 'none', 'yl-art': 'on' }).art, true)
})
test('圆环最多六块，合并后总额不变，分类颜色不随月份变化', () => {
  const book = fresh()
  const add = (category: string, amount: number, date: string) =>
    book.entries.push(record({ id: '', category, note: '', kind: '支出', amount }, date))
  book.categories.slice(0, 10).forEach((c, i) => add(c, 1000 - i * 50, '2026-01-02T09:00'))
  add('旅行', 99, '2026-02-02T09:00')
  const color = hues(book.entries, '支出')
  assert.equal(new Set([...color.values()].slice(0, 8)).size, 8)
  assert.equal([...color.values()][9], 'var(--c0)')
  const list = book.entries.slice(0, 10).map((e): [string, number] => [e.category, e.amount])
  const parts = slices(list, color)
  assert.equal(parts.length, 6)
  assert.equal(parts[5].categories.length, 5)
  assert.equal(
    parts.reduce((s, p) => s + p.value, 0),
    list.reduce((s, r) => s + r[1], 0),
  )
  assert.equal(slices([['餐饮', 1]], color)[0].color, parts[0].color)
  assert.equal(slices(list.slice(0, 6), color).length, 6)
})
test('五万笔账本的校验与切月计算保持在预算内', () => {
  const book = fresh()
  book.entries = Array.from({ length: 50000 }, (_, i): Entry => {
    const d = new Date(Date.UTC(2022, 0, 1) + i * 52 * 60000)
    return {
      id: 'e' + i,
      kind: i % 20 ? '支出' : '收入',
      amount: 100 + (i % 9000),
      category: '餐饮',
      channel: '微信',
      note: '',
      source: '手记',
      date: d.toISOString().slice(0, 16),
    }
  })
  const time = (run: () => void) => {
    const samples = Array.from({ length: 20 }, () => {
      const t = performance.now()
      run()
      return performance.now() - t
    }).sort((a, b) => a - b)
    return samples[18]
  }
  const month = time(() => {
    const rows = book.entries
      .filter((r) => r.date.startsWith('2024-06'))
      .sort((a, b) => b.date.localeCompare(a.date))
    summary(rows)
    trend(rows, period('2024-06-01', '月'), '支出')
  })
  const check = time(() => validate(book))
  console.log(`五万笔 P95：切月 ${month.toFixed(1)} ms，保存前校验 ${check.toFixed(1)} ms`)
  assert.ok(month < 200 && check < 1000)
})

test('自带数字键：替换选区、补零、限两位小数、退格', () => {
  const type = (keys: string[], text = '', start = text.length, end = text.length) => {
    for (const k of keys) {
      const r = press(text, start, end, k)
      if (r) {
        text = r.text
        start = end = r.caret
      }
    }
    return text
  }
  assert.equal(type(['5', '2', '.', '3', '9', '1', '.']), '52.39')
  assert.equal(type(['.', '5']), '0.5')
  assert.equal(type(['0', '0', '7']), '7')
  assert.equal(type(['8'], '12.50', 0, 5), '8')
  assert.equal(type(['⌫', '⌫'], '12'), '')
  assert.equal(type(['⌫']), '')
  assert.equal(type(['00'], '99999999'), '99999999')
  // 运算符：接在原数后面，连按以后一个为准，每个数各自限两位小数
  assert.equal(type(['+', '3'], '12.50', 0, 5), '12.50+3')
  assert.equal(type(['5', '+', '×', '2']), '5×2')
  assert.equal(type(['−', '7']), '7')
  assert.equal(type(['1', '.', '2', '5', '9', '÷', '.', '5', '0', '0']), '1.25÷0.50')
  assert.equal(type(['8', '−', '0', '0', '6']), '8−6')
  assert.equal(type(['⌫', '⌫'], '12+3'), '12')
  assert.equal(type(['9'], '1+2', 1, 1), '19+2')
  assert.ok(type(Array(60).fill('1+').join('').split('')).length <= 40)
})
test('金额算式：先乘除后加减，精确到分，拒绝无效结果', () => {
  for (const [text, value] of [
    ['12.5', 1250],
    ['0.1+0.2', 30],
    ['12.5+8×2', 2850],
    ['100−20÷4', 9500],
    ['100÷3', 3333],
    ['200÷3', 6667],
    ['100÷3×3', 10000],
    ['19.99×3−5.5', 5447],
    ['0.01÷2', 1],
    ['88+', 8800],
    ['12.+3.', 1500],
    ['3*4 / 2-1', 500],
    ['999999999.99', 99999999999],
  ] as const)
    assert.equal(calc(text), value, text)
  for (const text of [
    '',
    '+',
    '0',
    '5−5',
    '3−8',
    '6÷0',
    '1++2',
    '1.234+1',
    '0.01÷9',
    '999999999×2',
    'abc',
  ])
    assert.throws(() => calc(text), Error, text)
})
