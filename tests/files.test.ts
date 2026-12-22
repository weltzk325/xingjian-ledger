import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh, record } from '../src/model.ts'
import { csv } from '../src/files.ts'
test('导出分析列和精确分值，转义逗号、双引号和表格公式', () => {
  const b = fresh()
  b.entries.push(record({ ...b.presets[0], note: '=1+1,"abc"', amount: 108 }, '2026-01-01T09:00'))
  const out = csv(b)
  assert.ok(out.startsWith('\uFEFF日期,时间,收支,分类,金额(元),金额(分),备注,来源'))
  assert.ok(out.includes(`2026-01-01,09:00,支出,餐饮,1.08,108,"'=1+1,""abc""",手记`))
})
