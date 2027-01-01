import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh, restore } from '../src/model.ts'
import { applyPayments } from '../src/payments.ts'

const tea = {
  id: 'pay-a',
  amount: 930,
  note: '晨光咖啡',
  source: '支付宝',
  category: '零食',
  date: '2026-12-31T23:59',
}
test('按消费时刻记账，跨年、重放、导出再导入都只记一次', () => {
  const before = fresh()
  const { book, added } = applyPayments(before, [tea, tea])
  assert.deepEqual(added, [{ ...tea, source: '自动·支付宝', kind: '支出' }])
  assert.deepEqual(book.entries, added)
  assert.deepEqual(before.entries, [])
  assert.equal(applyPayments(restore(JSON.stringify(book)), [tea]).added.length, 0)
})

test('尊重改名后的支出分类，同商户的更正会用于下次消费，不用收入分类', () => {
  const b = fresh()
  b.categories = ['饮品', '工资', '其他']
  b.presets = []
  b.kinds = { 饮品: '支出', 工资: '收入' }
  const { book } = applyPayments(b, [tea])
  assert.equal(book.entries[0].category, '其他')
  book.entries[0].category = '饮品'
  const { added } = applyPayments(book, [{ ...tea, id: 'pay-b', date: '2027-01-01T08:20' }])
  assert.equal(added[0].category, '饮品')
  assert.equal(applyPayments(b, [{ ...tea, category: '工资' }]).added[0].category, '其他')
  assert.throws(() => applyPayments(b, [{ ...tea, amount: -1 }]))
})

test('同一分钟手记过的同名同额消费只抵一笔，另一笔或别家的照记', () => {
  const b = fresh()
  b.entries = [{ ...tea, id: 'hand', source: '手记', kind: '支出' }]
  const { book, added } = applyPayments(b, [
    tea,
    { ...tea, id: 'pay-b' },
    { ...tea, id: 'pay-c', note: '车站便利店' },
  ])
  assert.equal(added.length, 2)
  assert.deepEqual(
    book.entries.map((e) => e.id),
    ['pay-c', 'pay-b', 'hand'],
  )
})

test('定期账单已记过的同名同额支出不重复，来源不影响其他消费', () => {
  const b = fresh()
  b.entries = [
    {
      ...tea,
      id: 'plan-1',
      source: '自动',
      kind: '支出',
      plan: 'p',
      due: '2026-12-31',
      date: '2026-12-31T09:00',
    },
  ]
  const { added } = applyPayments(b, [tea, { ...tea, id: 'pay-c', amount: 1000 }])
  assert.equal(added.length, 1)
  assert.equal(added[0].amount, 1000)
})
