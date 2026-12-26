import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  dueBills,
  fresh,
  merge,
  record,
  restore,
  suits,
  upgrade,
  validate,
  type Book,
  type Kind,
} from '../src/model.ts'
import { revise } from '../src/options.ts'
import { isGift, people, recentPeople } from '../src/gifts.ts'

const entry = (category: string, kind: Kind, amount = 100, date = '2026-05-01T12:00', extra = {}) =>
  record({ id: '', category, kind, note: '', amount, ...extra }, date)
/** 0.6 的账本：没有分类归属，也没有新分类。 */
function old(): Book {
  const { kinds: _, ...b } = fresh()
  return {
    ...b,
    categories: ['餐饮', '工资', '其他', '宠物', '稿费', '拼单', '闲置'],
    presets: b.presets.slice(0, 1),
    entries: [
      entry('宠物', '支出'),
      entry('稿费', '收入'),
      entry('拼单', '支出'),
      entry('拼单', '收入'),
      entry('工资', '支出'),
    ],
  }
}
const side = (b: Book, kind: Kind) => b.categories.filter((c) => suits(b.kinds, c, kind))

test('支出看不到工资，收入看不到支出分类，投资、人情、其他两边都有', () => {
  const b = fresh()
  assert.ok(!side(b, '支出').includes('工资'))
  assert.deepEqual(side(b, '收入'), ['工资', '奖金', '兼职', '投资', '人情', '其他'])
  for (const c of ['房租', '投资', '人情', '其他']) assert.ok(side(b, '支出').includes(c))
})
test('旧账本升级：自带分类按名称，自建分类按记录，账单不变，只升级一次', () => {
  const before = old()
  const b = validate(upgrade(before))
  assert.deepEqual(b.entries, before.entries)
  assert.ok(!side(b, '支出').includes('工资'), '误记过一次支出的工资仍归收入')
  assert.deepEqual(side(b, '收入'), [
    '工资',
    '奖金',
    '兼职',
    '投资',
    '人情',
    '其他',
    '稿费',
    '拼单',
    '闲置',
  ])
  assert.ok(side(b, '支出').includes('宠物') && !side(b, '收入').includes('宠物'))
  assert.deepEqual(
    b.presets.map((p) => p.note),
    ['早餐', '房租', '投资', '人情'],
  )
  const trimmed = revise(b, '房租', '', '其他')
  assert.ok(!upgrade(trimmed).categories.includes('房租'), '删掉的新分类不会再回来')
  assert.equal(upgrade(b), b)
})
test('旧备份可以合并进新账本，本机的分类归属优先，不带回新增项', () => {
  const local = revise(fresh(), '人情', '', '其他')
  const { book } = merge(local, restore(JSON.stringify(old())))
  assert.ok(!book.categories.includes('人情'))
  assert.ok(!side(book, '收入').includes('宠物'))
  assert.ok(side(book, '收入').includes('稿费') && !side(book, '支出').includes('稿费'))
  assert.ok(!side(book, '支出').includes('工资'))
  assert.deepEqual(book.entries.length, 5)
})
test('改名带着归属走，可以改成另一边或通用，特殊名称安全', () => {
  const b = fresh()
  assert.ok(!suits(revise(b, '工资', '薪水').kinds, '薪水', '支出'))
  const both = revise(b, '工资', '工资', undefined, '通用')
  assert.ok(side(both, '支出').includes('工资'))
  const moved = revise(both, '工资', '工资', undefined, '支出')
  assert.ok(!side(moved, '收入').includes('工资'))
  for (const name of ['constructor', '__proto__']) {
    const odd = restore(JSON.stringify(revise(b, '', name, undefined, '收入')))
    assert.ok(suits(odd.kinds, name, '收入') && !suits(odd.kinds, name, '支出'), name)
  }
  // 旧版应用改过名的备份会留下多余的归属，不能因此打不开
  assert.ok(validate({ ...b, kinds: { ...b.kinds, 不存在: '支出' } }))
  for (const kinds of [[], null, 'x', { 餐饮: '别的' }])
    assert.throws(() => validate({ ...b, kinds } as never))
})
test('每月账单：到日子才提示，记过或跳过就不再提示，小月按月底算', () => {
  const b = fresh()
  const rent = b.presets.find((p) => p.note === '房租')!
  Object.assign(rent, { day: 31, amount: 250000 })
  validate(b)
  const due = (book: Book, day: string) => dueBills(book, day).map((p) => p.note)
  assert.deepEqual(due(b, '2026-02-27'), [])
  assert.deepEqual(due(b, '2026-02-28'), ['房租'])
  assert.deepEqual(due(b, '2026-03-30'), [])
  const paid = {
    ...b,
    entries: [entry('房租', '支出', 260000, '2026-02-10T09:00', { note: '房租 2 月' })],
  }
  assert.deepEqual(due(paid, '2026-02-28'), [])
  assert.deepEqual(due(paid, '2026-03-31'), ['房租'])
  // 同分类的别的账单不算
  const other = {
    ...b,
    entries: [entry('房租', '支出', 100, '2026-02-10T09:00', { note: '中介费' })],
  }
  assert.deepEqual(due(other, '2026-02-28'), ['房租'])
  const skipped = {
    ...b,
    presets: b.presets.map((p) => (p === rent ? { ...p, skip: '2026-02' } : p)),
  }
  assert.deepEqual(due(validate(skipped), '2026-02-28'), [])
  assert.deepEqual(due(skipped, '2026-04-30'), ['房租'])
  const made = record(rent, '2026-02-28T09:00')
  assert.ok(!('day' in made) && !('skip' in made))
  for (const bad of [{ day: 0 }, { day: 32 }, { day: 1.5 }, { skip: '2月' }])
    assert.throws(() => validate({ ...b, presets: [{ ...rent, ...bad }] }))
})
test('人情按人汇总：净额是收礼减随礼，没写对象的排最后', () => {
  const rows = [
    entry('人情', '支出', 60000, '2025-01-01T12:00', { person: '小林', occasion: '婚礼' }),
    entry('人情', '收入', 80000, '2026-02-01T12:00', { person: '小林' }),
    entry('随礼', '支出', 50000, '2026-03-01T12:00', { person: '表姐' }),
    entry('人情', '支出', 99900),
    entry('餐饮', '支出', 100),
  ]
  assert.deepEqual(
    people(rows).map((p) => [p.name, p.given, p.received, p.net, p.entries.length]),
    [
      ['表姐', 50000, 0, -50000, 1],
      ['小林', 60000, 80000, 20000, 2],
      ['', 99900, 0, -99900, 1],
    ],
  )
  assert.deepEqual(recentPeople(rows), ['表姐', '小林'])
  assert.ok(isGift('人情往来') && !isGift('餐饮'))
  const b = { ...fresh(), entries: [rows[0]] }
  assert.deepEqual(restore(JSON.stringify(b)).entries[0], rows[0])
  for (const bad of [{ person: '' }, { person: 3 }, { occasion: 'x'.repeat(33) }])
    assert.throws(() => validate({ ...b, entries: [{ ...rows[0], ...bad }] } as never))
})
