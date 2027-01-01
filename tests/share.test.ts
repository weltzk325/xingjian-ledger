import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh, record, type Entry, type Kind } from '../src/model.ts'
import { period, rowsIn } from '../src/period.ts'
import { choices, facts, flip, heading, marks, portions, spoken } from '../src/share.ts'

const entry = (date: string, category: string, note = '', amount = 1000, kind: Kind = '支出') =>
  record({ id: '', category, kind, note, amount }, date + 'T12:00')
const month = period('2026-11-01', '月')
const book = (...entries: Entry[]) => ({ ...fresh(), entries })

test('分享图里的小事只数次数，备注原文和人名都不出现', () => {
  const b = book(
    ...Array.from({ length: 14 }, (_, i) =>
      entry(`2026-11-${String(i + 1).padStart(2, '0')}`, '零食', '和小林喝咖啡'),
    ),
    entry('2026-11-03', '学习', '书店，给阿梅买的'),
    entry('2026-11-03', '学习', '书店'),
    entry('2026-11-20', '购物', '咖啡机', 90000),
    entry('2026-12-02', '零食', '咖啡'),
    { ...entry('2026-11-09', '人情', '婚礼', 88800), person: '表姐' },
    entry('2026-11-10', '医疗', '挂号'),
    entry('2026-11-10', '私房钱', '不要说'),
    entry('2026-11-15', '工资', '咖啡店工资', 600000, '收入'),
  )
  const list = facts(b, rowsIn(b.entries, month)).map(spoken)
  assert.deepEqual(list.slice(0, 2), ['喝了 14 杯咖啡', '去了 2 次书店'])
  // 咖啡机算添置，不算一杯咖啡
  assert.ok(list.includes('添置了 1 次东西'))
  assert.ok(list.includes('记了 16 天账'))
  assert.doesNotMatch(list.join(), /小林|阿梅|表姐|婚礼|挂号|医疗|私房钱|工资|不要说/)
})
test('自动扣的会员不算她做过的事', () => {
  const paid = { ...entry('2026-11-01', '娱乐', '健身', 9900), plan: 'p', due: '2026-11-01' }
  const b = book(paid, entry('2026-11-02', '娱乐', '健身'))
  assert.equal(spoken(facts(b, b.entries)[0]), '做了 1 次运动')
})
test('一格一天：看病、住宿、喝酒、钱的来去默认只画成星，点亮了才露', () => {
  const rows = [
    entry('2026-11-01', '医疗', '感冒药'),
    entry('2026-11-02', '旅行', '酒店'),
    entry('2026-11-03', '餐饮', '啤酒'),
    entry('2026-11-04', '人情', '红包'),
    entry('2026-11-05', '餐饮', '奶茶'),
    entry('2026-11-05', '房租', ''),
    entry('2026-11-06', '私房钱', '不要说'),
    entry('2026-11-07', '工资', '月薪', 600000, '收入'),
  ]
  const { kinds, days } = marks(rows, month, 'gpt')
  assert.equal(days.size, 7)
  assert.deepEqual(days.get('2026-11-07'), [])
  const items = choices('days', { facts: [], kinds, parts: [] })
  assert.deepEqual(
    items.filter((i) => i.on).map((i) => i.text),
    ['奶茶'],
  )
  assert.doesNotMatch(items.map((i) => i.text).join(), /私房钱|其他|工资/)
  // Gemini 没有备注小物的图，用分类的
  assert.ok(marks(rows, month, 'gemini').kinds.every((k) => k.thing === undefined))
})
test('一天里先挑少见的图标，整月才有变化', () => {
  const rows = [
    ...['01', '02', '03'].map((d) => entry('2026-11-' + d, '餐饮')),
    entry('2026-11-02', '娱乐', '电影票'),
  ]
  const { kinds, days } = marks(rows, month, 'gpt')
  const name = (key: string) => kinds.find((k) => k.key === key)!.name
  assert.deepEqual(days.get('2026-11-02')!.map(name), ['电影', '吃饭'])
})
test('占比里自建分类、医疗和人情默认不写名字；最多三件事、五类', () => {
  const rows = [
    entry('2026-11-01', '给小林', '', 50000),
    entry('2026-11-01', '医疗', '', 20000),
    ...['餐饮', '零食', '交通', '购物', '学习', '娱乐'].map((c, i) =>
      entry('2026-11-02', c, '', 9000 - i * 1000),
    ),
  ]
  const parts = portions(rows)
  assert.ok(Math.abs(parts.reduce((n, p) => n + p.share, 0) - 1) < 1e-9)
  const on = choices('keep', { facts: [], kinds: [], parts }).filter((i) => i.on)
  assert.deepEqual(
    on.map((i) => i.key),
    ['餐饮', '零食', '交通', '购物', '学习'],
  )
  assert.deepEqual(
    flip(
      'keep',
      on.map((i) => i.key),
      '娱乐',
    ),
    ['零食', '交通', '购物', '学习', '娱乐'],
  )
  assert.deepEqual(flip('me', ['a', 'b', 'c'], 'b'), ['a', 'c'])
  assert.deepEqual(flip('me', ['a', 'b', 'c'], 'd'), ['b', 'c', 'd'])
})
test('标题按周、月、年来写，没过完的写明到哪天', () => {
  assert.deepEqual(heading(month, '2026-12-29'), {
    title: '十一月',
    small: '2026',
    which: '这个月的我',
  })
  assert.equal(heading(month, '2026-11-08').small, '2026 · 到 11 月 8 日')
  assert.equal(heading(period('2026-12-30', '周'), '2027-02-01').title, '12.28 – 1.3')
  assert.equal(heading(period('2026-05-05', '年'), '2027-02-01').title, '二〇二六')
})
