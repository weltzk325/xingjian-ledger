import test from 'node:test'
import assert from 'node:assert/strict'
import { period, shift, trend } from '../src/period.ts'
import { fresh, record } from '../src/model.ts'
test('按自然周跨年统计，闰月补零，年度只计当年并按月分桶', () => {
  const a = record({ ...fresh().presets[0], amount: 133 }, '2024-12-30T23:59')
  const b = record({ ...a, kind: '收入', amount: 400 }, '2025-01-05T00:00')
  const c = record(a, '2025-01-06T00:00')
  const w = period('2025-01-01', '周')
  assert.equal(w.start, '2024-12-30')
  assert.equal(w.end, '2025-01-05')
  assert.deepEqual(
    trend([a, b, c], w, '支出').map((p) => p.amount),
    [133, 0, 0, 0, 0, 0, 0],
  )
  assert.equal(trend([a, b, c], w, '收入')[6].amount, 400)
  assert.equal(shift('2025-01-31', '月', 1), '2025-02-01')
  assert.equal(period('2024-02-28', '月').keys.length, 29)
  assert.deepEqual(
    trend([a, b, c], period('2025-05-05', '年'), '支出').map((p) => p.amount),
    [133, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  )
})
