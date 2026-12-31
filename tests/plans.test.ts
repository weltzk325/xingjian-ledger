import test from 'node:test'
import assert from 'node:assert/strict'
import { billsFile } from '../src/reminders.ts'
import { fresh, merge, record, restore, validate, type Plan } from '../src/model.ts'
import {
  adopt,
  autopay,
  itemOf,
  nameOf,
  upcoming,
  almanac,
  cycleText,
  monthly,
  occurrences,
} from '../src/plans.ts'

const plan = (over: Partial<Plan> = {}): Plan => ({
  id: 'p',
  category: '居家',
  note: '宽带',
  kind: '支出',
  amount: 9900,
  cycle: '月',
  every: 1,
  start: '2026-01-31',
  ...over,
})
const book = (...plans: Plan[]) => ({ ...fresh(), plans })

test('每月 31 号遇到小月算月底，闰年二月到 29 号', () => {
  assert.deepEqual(occurrences(plan(), '2026-01-01', '2026-04-30'), [
    '2026-01-31',
    '2026-02-28',
    '2026-03-31',
    '2026-04-30',
  ])
  assert.deepEqual(occurrences(plan(), '2028-02-01', '2028-02-29'), ['2028-02-29'])
})
test('隔几周、隔几天、隔几月、每年都从开始日算起，不早于开始日，不晚于结束日', () => {
  const two = plan({ cycle: '周', every: 2, start: '2026-12-03' })
  assert.deepEqual(occurrences(two, '2026-12-01', '2027-01-31'), [
    '2026-12-03',
    '2026-12-17',
    '2026-12-31',
    '2027-01-14',
    '2027-01-28',
  ])
  assert.deepEqual(
    occurrences(plan({ cycle: '日', every: 10, start: '2026-12-25' }), '2026-12-01', '2027-01-10'),
    ['2026-12-25', '2027-01-04'],
  )
  const quarter = plan({ every: 3, start: '2026-11-15', end: '2027-03-01' })
  assert.deepEqual(occurrences(quarter, '2026-01-01', '2027-12-31'), ['2026-11-15', '2027-02-15'])
  assert.deepEqual(
    occurrences(plan({ cycle: '年', start: '2024-02-29' }), '2025-01-01', '2028-12-31'),
    ['2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29'],
  )
})
test('付过、过期、待付、跳过各归各，合计只算没付的支出', () => {
  const b = book(
    plan({ id: 'a', note: '宽带', start: '2026-01-05' }),
    plan({ id: 'b', note: '健身', start: '2026-01-10' }),
    plan({ id: 'c', note: '房租', start: '2026-01-20', amount: 230000 }),
    plan({ id: 'd', note: '水费', start: '2026-01-25', amount: 0 }),
    plan({ id: 'e', note: '视频', start: '2026-01-12', skips: ['2026-12-12'] }),
    plan({ id: 'f', note: '月薪', category: '工资', kind: '收入', start: '2026-01-28' }),
  )
  b.entries = [
    record(
      { ...plan({ note: '宽带' }), plan: 'a', due: '2026-12-05' } as never,
      '2026-12-06T09:00',
    ),
  ]
  const page = almanac(b, '2026-12', '2026-12-15')
  assert.deepEqual(
    page.bills.map((x) => x.plan.id + ' ' + x.state),
    ['a paid', 'b late', 'e skip', 'c wait', 'd wait', 'f wait'],
  )
  assert.equal(page.left, 9900 + 230000)
  assert.equal(page.open, 3)
  assert.equal(page.blank, 1)
  assert.equal(page.lead, 1)
  assert.equal(page.days[5].spent, 9900)
})
test('手工记的同名账单也算付过，每周的不靠名字猜；提前到上个月付的按期号认', () => {
  const b = book(
    plan({ id: 'a', note: '宽带', start: '2026-01-05' }),
    plan({ id: 'w', note: '鲜花', cycle: '周', start: '2026-12-06' }),
    plan({ id: 'n', note: '房租', start: '2026-01-02' }),
  )
  b.entries = [
    record(
      { id: '', category: '居家', kind: '支出', note: '宽带 12 月', amount: 1 },
      '2026-12-09T09:00',
    ),
    record({ id: '', category: '居家', kind: '支出', note: '鲜花', amount: 1 }, '2026-12-06T09:00'),
    record(
      {
        id: '',
        category: '居家',
        kind: '支出',
        note: '房租',
        amount: 1,
        plan: 'n',
        due: '2026-12-02',
      },
      '2026-11-30T09:00',
    ),
  ]
  const { bills } = almanac(b, '2026-12', '2026-12-08')
  const state = (id: string) => bills.filter((x) => x.plan.id === id).map((x) => x.state)
  assert.deepEqual(state('a'), ['paid'])
  assert.deepEqual(state('n'), ['paid'])
  assert.deepEqual(state('w'), ['late', 'wait', 'wait', 'wait'])
})
test('旧快捷键的每月几号改成定期账单：31 号不会变成 28 号，跳过的保留，再转一次不变', () => {
  const b = fresh()
  b.presets = [
    { id: 'x', category: '房租', note: '房租', kind: '支出', amount: 1, day: 31, skip: '2026-11' },
    { id: 'y', category: '居家', note: '水费', kind: '支出', amount: 0, day: 5 },
    { id: 'z', category: '餐饮', note: '午餐', kind: '支出', amount: 0 },
  ]
  const now = adopt(b, '2026-11-15')
  validate(now)
  assert.deepEqual(
    now.plans!.map((p) => [p.id, p.start, p.skips]),
    [
      ['x', '2026-10-31', ['2026-10-31', '2026-11-30']],
      ['y', '2026-11-05', undefined],
    ],
  )
  assert.ok(now.presets.length === 3 && now.presets.every((p) => !('day' in p) && !('skip' in p)))
  assert.equal(almanac(now, '2026-12', '2026-11-15').bills.at(-1)!.due, '2026-12-31')
  assert.equal(adopt(now, '2026-11-20'), now)
  // 同一份旧备份再导入，不会变成两份
  assert.equal(adopt({ ...now, presets: b.presets }, '2026-11-20').plans!.length, 2)
})
test('首页提醒：半个月内过期的和三天内到期的，跨月也算，付过的不算', () => {
  const b = book(
    plan({ id: 'a', note: '房租', start: '2026-01-31' }),
    plan({ id: 'b', note: '会员', start: '2026-02-03' }),
    plan({ id: 'c', note: '水费', start: '2026-02-10' }),
  )
  const names = (day: string) => upcoming(b, day).map((x) => `${nameOf(x.plan)} ${x.due.slice(5)}`)
  assert.deepEqual(names('2026-01-31'), ['房租 01-31', '会员 02-03'])
  assert.deepEqual(names('2026-02-05'), ['房租 01-31', '会员 02-03'])
  b.entries = [record({ ...itemOf(b.plans![0]), plan: 'a', due: '2026-01-31' }, '2026-02-01T09:00')]
  assert.deepEqual(names('2026-02-05'), ['会员 02-03'])
  assert.deepEqual(upcoming(fresh(), '2026-02-05'), [])
})
test('自动记入：只记开启之后到期的，撤销或删掉都不会再冒出来', () => {
  const b = book(
    plan({ id: 'a', note: '会员', start: '2026-01-05', amount: 2500, auto: '2026-02-01' }),
    plan({
      id: 'b',
      note: '鲜花',
      start: '2026-02-02',
      cycle: '周',
      amount: 3990,
      auto: '2026-02-01',
    }),
    plan({ id: 'c', note: '水费', start: '2026-02-01', amount: 0, auto: '2026-02-01' }),
    plan({ id: 'd', note: '房租', start: '2026-02-01', amount: 100 }),
  )
  const made = autopay(b, '2026-02-09', '2026-02-09T07:30')!
  validate(made.book)
  assert.deepEqual(
    made.book.entries.map((e) => [e.note, e.date, e.source]),
    [
      ['鲜花', '2026-02-09T07:30', '自动'],
      ['会员', '2026-02-05T09:00', '自动'],
      ['鲜花', '2026-02-02T09:00', '自动'],
    ],
  )
  // 同一天再打开、撤销以后、删掉一笔以后，都不重记
  assert.equal(autopay(made.book, '2026-02-09', '2026-02-09T20:00'), undefined)
  assert.equal(made.undo.entries.length, 0)
  assert.equal(autopay(made.undo, '2026-02-10', '2026-02-10T08:00'), undefined)
  assert.equal(autopay({ ...made.book, entries: [] }, '2026-02-10', '2026-02-10T08:00'), undefined)
  // 下一期照常
  assert.equal(autopay(made.book, '2026-02-16', '2026-02-16T08:00')!.bills.length, 1)
  assert.throws(() => validate(book(plan({ auto: '2月' as never }))))
})
test('系统日历文件：月底、间隔和结束日期都对，不带金额', () => {
  const text = billsFile(
    [
      plan({ id: 'a', note: '房租, 押金', start: '2026-01-31', amount: 230000 }),
      plan({
        id: 'b',
        note: '猫粮',
        cycle: '周',
        every: 2,
        start: '2026-01-05',
        end: '2026-06-30',
      }),
      plan({ id: 'c', note: '', category: '工资', kind: '收入', start: '2026-01-10' }),
    ],
    3,
  )
  const lines = text.split('\r\n')
  assert.deepEqual(
    lines.filter((l) => /^(RRULE|SUMMARY|DTSTART|UID)/.test(l)),
    [
      'UID:a@xingjian.local',
      'DTSTART;VALUE=DATE:20260131',
      'RRULE:FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=28,29,30,31;BYSETPOS=-1',
      'SUMMARY:付房租\\, 押金',
      'UID:b@xingjian.local',
      'DTSTART;VALUE=DATE:20260105',
      'RRULE:FREQ=WEEKLY;INTERVAL=2;UNTIL=20260630',
      'SUMMARY:付猫粮',
      'UID:c@xingjian.local',
      'DTSTART;VALUE=DATE:20260110',
      'RRULE:FREQ=MONTHLY;INTERVAL=1',
      'SUMMARY:收工资',
    ],
  )
  assert.equal(lines.filter((l) => l === 'TRIGGER:-PT63H').length, 3)
  assert.ok(!text.includes('2300'))
})
test('折算与说法', () => {
  const plans = [plan({ amount: 1200 }), plan({ cycle: '年', amount: 12000 })]
  assert.equal(monthly(plans, '支出'), 2200)
  assert.equal(cycleText(plan({ start: '2026-12-05' })), '每月 5 日')
  assert.equal(cycleText(plan({ cycle: '周', start: '2026-12-06' })), '每周日')
  assert.equal(cycleText(plan({ cycle: '周', every: 2, start: '2026-12-07' })), '每 2 周 · 周一')
  assert.equal(cycleText(plan({ cycle: '年', start: '2026-12-05' })), '每年 12 月 5 日')
})
test('定期账单随备份往返，坏数据被拒，合并时同一份不算冲突', () => {
  const b = book(plan({ skips: ['2026-02-28'] }))
  const copy = restore(JSON.stringify(b))
  assert.deepEqual(copy.plans, b.plans)
  assert.equal(merge(b, copy).conflicts, 0)
  assert.equal(merge(fresh(), copy).book.plans?.length, 1)
  for (const bad of [
    { cycle: '时' },
    { every: 0 },
    { start: '2026-02-30' },
    { end: 'x' },
    { skips: ['?'] },
    { category: '没有这个' },
  ])
    assert.throws(() => validate(book(plan(bad as never))))
  assert.doesNotThrow(() => validate(fresh()))
})
