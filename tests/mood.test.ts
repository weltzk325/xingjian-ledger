import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { casts, dry, faces, fill, judge, resting, spoken } from '../src/mood.ts'
import { fresh, record, type Kind } from '../src/model.ts'
import type { Theme } from '../src/theme.ts'

const entry = (category: string, kind: Kind, amount: number, note = '', extra = {}) =>
  record({ id: '', category, kind, note, amount, ...extra }, '2026-05-01T12:00')

test('平时的神态：藏着金额就捂眼，凌晨打盹，五点后恢复', () => {
  assert.equal(resting({ hide: true, hour: 2 }), 'hide')
  assert.equal(resting({ hide: false, hour: 4 }), 'blink')
  assert.equal(resting({ hide: false, hour: 5 }), 'idle')
})
test('静电只在冬天，只电猫娘', () => {
  assert.deepEqual(Array.from({ length: 12 }, (_, i) => i + 1).filter(dry), [1, 2, 11, 12])
  assert.ok(casts.gemini!.zap && !casts.gpt!.zap)
})
test('记账反应：越线优先，大额按自己的习惯算，固定账单不算意外', () => {
  const b = { ...fresh(), entries: Array.from({ length: 40 }, () => entry('餐饮', '支出', 3000)) }
  const cue = (e: ReturnType<typeof entry>, level = {}) => judge(e, b, level)
  assert.equal(cue(entry('餐饮', '支出', 1200)), 'small')
  assert.equal(cue(entry('购物', '支出', 19900)), 'small', '不到 200 元不吃惊')
  assert.equal(cue(entry('购物', '支出', 60000)), 'big')
  assert.equal(cue(entry('房租', '支出', 300000)), 'small')
  assert.equal(cue(entry('购物', '支出', 60000), { was: 'ok', now: 'near' }), 'near')
  assert.equal(cue(entry('餐饮', '支出', 1000), { was: 'near', now: 'over' }), 'over')
  assert.equal(cue(entry('餐饮', '支出', 1000), { was: 'over', now: 'over' }), 'small')
  assert.equal(cue(entry('工资', '收入', 900000)), 'wage')
  assert.equal(cue(entry('人情', '收入', 80000, '', { person: '小林' })), 'gift')
  assert.equal(cue(entry('人情', '收入', 80000)), 'income', '没写是谁就不提人')
  assert.equal(cue(entry('其他', '收入', 80000)), 'income')
  assert.equal(cue(entry('人情', '支出', 10000, '', { person: '小林' })), 'spent')
  // 平时花得多的人，同样一笔不算大
  const rich = { ...b, entries: b.entries.map((e) => ({ ...e, amount: 40000 })) }
  assert.equal(judge(entry('购物', '支出', 60000), rich, {}), 'small')
  // 新账本没有参照，也不会一笔小钱就大惊小怪
  assert.equal(judge(entry('购物', '支出', 20000), fresh(), {}), 'small')
  const bill = { ...b, presets: [{ ...b.presets[0], category: '学习', note: '网课', day: 3 }] }
  assert.equal(judge(entry('学习', '支出', 90000, '网课'), bill, {}), 'small')
})
test('有互动的主题，图片齐全，台词填满后不超过两行，没有漏填的空', () => {
  const facts = {
    name: '一二三四五六',
    amount: spoken(12345678),
    percent: '100',
    over: spoken(1234567),
    hour: '4',
    today: '1234',
    days: '九十九',
  }
  assert.equal(facts.amount, '123,456.78')
  assert.equal(spoken(1200), '12')
  assert.equal(spoken(328670), '3,286.70')
  for (const [theme, cast] of Object.entries(casts)) {
    for (const m of faces(theme as Theme))
      assert.ok(existsSync(`public/${theme}-face-${m}.webp`), theme + m)
    assert.ok(existsSync(`public/${theme}-plead.webp`))
    // 删除之后说绝就停，没有下文
    assert.ok(cast.gone.lines.every((l) => l.includes('一点都没留')) && !cast.gone.long)
    for (const [cue, { lines, long = [] }] of Object.entries(cast)) {
      for (const line of [...lines, ...long]) {
        const said = fill(line, facts)
        assert.ok(!/[{}]|undefined/.test(said), said)
        // 不说损人的话
        assert.ok(!/没救|头疼|活该|闲钱|指责/.test(said), said)
      }
      // 默认只有一行，旁边还要放下「修改」和「撤销」，汉字算一格，数字算半格
      for (const line of lines) {
        const usual = fill(line, { ...facts, name: '早餐', amount: '28', over: '126' })
        const wide = [...usual].reduce((n, c) => n + (c < '\u0100' ? 0.55 : 1), 0)
        assert.ok(wide <= 15 || cue === 'plead', usual + wide)
      }
      for (const line of long) assert.ok(line.length > 24, line)
      if (lines.length > 1) assert.equal(long.length, lines.length, cue)
    }
  }
})
