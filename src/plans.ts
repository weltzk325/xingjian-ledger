import { record, type Book, type Entry, type Kind, type Plan } from './model.ts'

const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
const iso = (d: Date) => d.toISOString().slice(0, 10)
const serial = (day: string) => Date.parse(day + 'T00:00Z') / 86400000

/** from 到 to（含两端）之间的每一个到期日。31 号遇到小月算月底。 */
export function occurrences(p: Plan, from: string, to: string) {
  const list: string[] = []
  const add = (day: string) => {
    if (day >= from && day >= p.start && day <= to && (!p.end || day <= p.end)) list.push(day)
  }
  if (p.cycle === '日' || p.cycle === '周') {
    const step = p.every * (p.cycle === '周' ? 7 : 1)
    const start = serial(p.start)
    const skip = Math.max(0, Math.ceil((serial(from) - start) / step))
    for (let n = start + skip * step; n <= serial(to); n += step) add(iso(new Date(n * 86400000)))
    return list
  }
  const [year, month, day] = p.start.split('-').map(Number)
  const step = p.every * (p.cycle === '年' ? 12 : 1)
  const first = year * 12 + month - 1
  const wanted = +from.slice(0, 4) * 12 + +from.slice(5, 7) - 1
  const last = +to.slice(0, 4) * 12 + +to.slice(5, 7) - 1
  const skip = Math.max(0, Math.ceil((wanted - first) / step))
  for (let n = first + skip * step; n <= last; n += step) {
    const [y, m] = [Math.floor(n / 12), n % 12]
    add(iso(new Date(Date.UTC(y, m, Math.min(day, daysIn(y, m))))))
  }
  return list
}

/** paid 已记入，late 过期未付，wait 待付，skip 本次跳过。 */
export type State = 'paid' | 'late' | 'wait' | 'skip'
export interface Bill {
  plan: Plan
  due: string
  state: State
  /** 已记入的那笔账单。 */
  entry?: Entry
}
export const nameOf = (p: Pick<Plan, 'note' | 'category'>) => p.note || p.category

/**
 * 0.7 把「每月几号」挂在快捷键上，打开时改成定期账单，快捷键本身留着。
 * 从当月算起，不翻旧账。编号沿用快捷键的，反复导入同一份旧备份也不会变成两份。
 */
export function adopt(book: Book, today: string): Book {
  if (!book.presets.some((p) => p.day)) return book
  const old = new Set(book.plans?.map((p) => p.id))
  const month = +today.slice(0, 4) * 12 + +today.slice(5, 7) - 1
  const plans = book.presets.flatMap((p): Plan[] => {
    if (!p.day || old.has(p.id)) return []
    const { day, skip, ...item } = p
    // 31 号的账单不能从小月起算，不然以后都成了 28 号
    let first = month
    while (daysIn(Math.floor(first / 12), first % 12) < day) first--
    const start = `${Math.floor(first / 12)}-${String((first % 12) + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    const plan: Plan = { ...item, cycle: '月', every: 1, start }
    const from = today.slice(0, 8) + '01'
    const skips = occurrences(plan, start, today.slice(0, 8) + '31').filter(
      (d) => d < from || skip === d.slice(0, 7),
    )
    return [{ ...plan, ...(skips.length && { skips }) }]
  })
  return {
    ...book,
    plans: [...(book.plans ?? []), ...plans],
    presets: book.presets.map(({ day: _, skip: __, ...p }) => p),
  }
}

/** 往前往后数几天。 */
export const shiftDay = (day: string, by: number) =>
  iso(new Date(Date.parse(day + 'T00:00Z') + by * 86400000))
/** from 到 to 之间还没付、也没跳过的，先到期的在前。 */
function unpaid(book: Book, from: string, to: string, today: string) {
  const list: Bill[] = []
  if (!book.plans?.length) return list
  const last = +to.slice(0, 4) * 12 + +to.slice(5, 7) - 1
  for (let n = +from.slice(0, 4) * 12 + +from.slice(5, 7) - 1; n <= last; n++) {
    const month = `${String(Math.floor(n / 12)).padStart(4, '0')}-${String((n % 12) + 1).padStart(2, '0')}`
    for (const b of almanac(book, month, today).bills)
      if ((b.state === 'late' || b.state === 'wait') && b.due >= from && b.due <= to) list.push(b)
  }
  return list
}
/** 首页上提一句的：半个月内过期没付的，和三天内要付的。 */
export const upcoming = (book: Book, today: string) =>
  unpaid(book, shiftDay(today, -14), shiftDay(today, 3), today)

/**
 * 开了自动记入、到期还没记的，替用户记上。没有要记的就返回空。
 * undo 是撤销后的账本：账单去掉，但不会马上又自动记一遍。
 */
export function autopay(book: Book, today: string, time: string) {
  const on = (book.plans ?? []).filter((p) => p.auto && p.amount && p.auto <= today)
  if (!on.length) return
  const from = on.reduce((a, p) => (p.auto! < a ? p.auto! : a), today)
  const bills = unpaid({ ...book, plans: on }, from, today, today).filter(
    (b) => b.due >= b.plan.auto!,
  )
  if (!bills.length) return
  const done = new Set(bills.map((b) => b.plan.id))
  const plans = book.plans!.map((p) => (done.has(p.id) ? { ...p, auto: shiftDay(today, 1) } : p))
  const entries = bills
    .map((b) => ({
      ...record(
        { ...itemOf(b.plan), plan: b.plan.id, due: b.due },
        b.due === today ? time : b.due + 'T09:00',
      ),
      source: '自动',
    }))
    .reverse()
  return {
    book: { ...book, plans, entries: [...entries, ...book.entries] },
    undo: { ...book, plans },
    bills,
  }
}
/** 记账时用得上的那几项。 */
export const itemOf = ({ id, category, note, kind, amount }: Plan) => ({
  id,
  category,
  note,
  kind,
  amount,
})

export interface Day {
  key: string
  spent: number
  income: number
  bills: Bill[]
  entries: Entry[]
}
const marks = new WeakMap<Entry[], Map<string, Entry>>()
/** 哪一期由哪笔账付的。账本没变就不重算，翻月份时不用把几万笔再过一遍。 */
function markedIn(entries: Entry[]) {
  let found = marks.get(entries)
  if (!found) {
    found = new Map()
    for (const e of entries) if (e.plan && e.due) found.set(e.plan + '|' + e.due, e)
    marks.set(entries, found)
  }
  return found
}
/** 一个月的日历：每天花了多少、要付什么，以及还没付的合计。 */
export function almanac(book: Book, month: string, today: string) {
  const [y, m] = [+month.slice(0, 4), +month.slice(5)]
  const length = daysIn(y, m - 1)
  const days: Day[] = Array.from({ length }, (_, i) => ({
    key: `${month}-${String(i + 1).padStart(2, '0')}`,
    spent: 0,
    income: 0,
    bills: [],
    entries: [],
  }))
  const rows = book.entries.filter((e) => e.date.startsWith(month))
  for (const e of rows) {
    const day = days[+e.date.slice(8, 10) - 1]
    day.entries.push(e)
    if (e.kind === '支出') day.spent += e.amount
    else day.income += e.amount
  }
  // 提前或推迟到别的月才付的，也按期号认
  const marked = markedIn(book.entries)
  const bills: Bill[] = []
  for (const plan of book.plans ?? []) {
    const dates = occurrences(plan, days[0].key, days[length - 1].key)
    for (const due of dates) {
      // 每月只有一期的，手工记的同名账单也算付过
      const entry =
        marked.get(plan.id + '|' + due) ??
        (dates.length === 1
          ? rows.find(
              (e) =>
                !e.plan &&
                e.kind === plan.kind &&
                e.category === plan.category &&
                (e.note || e.category).includes(nameOf(plan)),
            )
          : undefined)
      const state = entry
        ? 'paid'
        : plan.skips?.includes(due)
          ? 'skip'
          : due < today
            ? 'late'
            : 'wait'
      const bill = { plan, due, state, ...(entry && { entry }) } as Bill
      bills.push(bill)
      days[+due.slice(8) - 1].bills.push(bill)
    }
  }
  for (const day of days) day.entries.sort((a, b) => b.date.localeCompare(a.date))
  bills.sort((a, b) => a.due.localeCompare(b.due))
  const open = bills.filter(
    (b) => b.plan.kind === '支出' && (b.state === 'wait' || b.state === 'late'),
  )
  return {
    month,
    /** 1 号前面空几格，周一起头。 */
    lead: (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7,
    days,
    bills,
    left: open.reduce((n, b) => n + b.plan.amount, 0),
    open: open.length,
    /** 金额待填、没算进合计的有几笔。 */
    blank: open.filter((b) => !b.plan.amount).length,
  }
}
export type Almanac = ReturnType<typeof almanac>

/** 折算到每个月的固定收支，用来看一年大约多少。 */
export function monthly(plans: Plan[], kind: Kind) {
  const per = { 日: 365.25 / 12, 周: 365.25 / 84, 月: 1, 年: 1 / 12 }
  return Math.round(
    plans
      .filter((p) => p.kind === kind)
      .reduce((n, p) => n + (p.amount * per[p.cycle]) / p.every, 0),
  )
}
export const cycleText = (p: Plan) => {
  const n = p.every > 1 ? `每 ${p.every} ` : '每'
  if (p.cycle === '日') return p.every > 1 ? `每 ${p.every} 天` : '每天'
  if (p.cycle === '周')
    return (
      (p.every > 1 ? n + '周 · 周' : '每周') +
      '日一二三四五六'[new Date(p.start + 'T00:00Z').getUTCDay()]
    )
  if (p.cycle === '月') return `${p.every > 1 ? n + '个月' : '每月'} ${+p.start.slice(8)} 日`
  return `${p.every > 1 ? n + '年' : '每年'} ${+p.start.slice(5, 7)} 月 ${+p.start.slice(8)} 日`
}
