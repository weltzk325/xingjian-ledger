import test from 'node:test'
import assert from 'node:assert/strict'
import { cents } from '../src/model.ts'

test('以分存储人民币，拒绝隐式取整、负数、空值和异常大额', () => {
  assert.equal(cents('1.05'), 105)
  assert.equal(cents('10.1'), 1010)
  for (const n of ['1.006', '0', '-1', '', '3e5', '1234567890123']) assert.throws(() => cents(n))
})

import { fresh, record, summary } from '../src/model.ts'
test('固定模板可重复使用，跨月收支与余额按本地日期分开', () => {
  const book = fresh()
  const preset = { ...book.presets[0]!, amount: 105 }
  const a = record(preset, '2026-01-31T23:59'),
    b = record(preset, '2026-01-31T23:59')
  assert.notEqual(a.id, b.id)
  assert.deepEqual(
    summary(
      [
        a,
        b,
        record({ ...preset, kind: '收入', amount: 300 }, a.date),
        record(preset, '2026-02-01T00:00'),
      ],
      '2026-01',
    ),
    { income: 300, expense: 210, balance: 90 },
  )
})

import { restore, merge } from '../src/model.ts'
test('JSON 恢复分类和模板，合并时保留本地修改且重复导入不增账，坏文件整批拒绝', () => {
  const b = fresh()
  b.categories.push('手作')
  b.entries = [record({ ...b.presets[0], amount: 300, category: '手作' }, '2026-02-28T10:00')]
  const snapshot = restore(JSON.stringify(b))
  assert.deepEqual(snapshot, b)
  const local = merge(fresh(), snapshot).book
  local.entries[0].amount = 400
  const result = merge(local, snapshot)
  assert.equal(result.conflicts, 1)
  assert.deepEqual(result.book.entries, [{ ...b.entries[0], amount: 400 }])
  for (const patch of [
    { amount: 1.1 },
    { date: '2026-02-30T00:00' },
    { category: '未定义' },
    { id: '' },
    { source: null },
  ])
    assert.throws(() => restore(JSON.stringify({ ...b, entries: [{ ...b.entries[0], ...patch }] })))
  assert.throws(() => restore(JSON.stringify({ ...b, entries: [...b.entries, ...b.entries] })))
})
import { revise } from '../src/options.ts'
test('分类改名和删除不丢账', () => {
  const b = fresh()
  b.entries.push(record({ ...b.presets[0], amount: 301 }, '2026-01-01T12:00'))
  const renamed = revise(b, '餐饮', '吃饭')
  assert.equal(renamed.presets[0].category, '吃饭')
  assert.throws(() => revise(renamed, '吃饭', ''))
  const moved = revise(renamed, '吃饭', '', '其他')
  assert.equal(moved.entries[0].category, '其他')
  assert.equal(moved.entries[0].amount, 301)
  assert.equal(moved.presets[0].category, '其他')
  assert.throws(() => revise(moved, '学习', '其他'))
})
test('旧备份里的渠道原样保留，新账单不再写入渠道', () => {
  const b = fresh()
  const old = { ...record({ ...b.presets[0], amount: 301 }, '2026-01-01T12:00'), channel: '微信' }
  const book = restore(JSON.stringify({ ...b, channels: ['微信'], entries: [old] }))
  assert.equal(book.entries[0].channel, '微信')
  assert.equal(revise(book, '餐饮', '吃饭').entries[0].channel, '微信')
  assert.equal(merge(fresh(), book).book.entries[0].channel, '微信')
  assert.ok(
    !('channel' in record({ ...b.presets[0], amount: 1, channel: '微信' }, '2026-01-02T12:00')),
  )
})
