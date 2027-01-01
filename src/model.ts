export const maxCents = 99_999_999_999

export function cents(text: string) {
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(text.trim())
  if (!match) throw Error('请输入金额，最多九位整数和两位小数')
  const value = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  if (!value) throw Error('金额需大于零')
  return value
}

export type Kind = '支出' | '收入'
export interface Item {
  id: string
  category: string
  note: string
  /** 0.4 起不再记录渠道。旧账单带有的值原样保留，不显示。 */
  channel?: string
  kind: Kind
  amount: number
}
export interface Preset extends Item {
  /** 0.7 用它表示每月几号到期，现在打开时会改成定期账单，见 plans.ts 的 adopt。 */
  day?: number
  /** 同上，选择跳过的月份，形如 2026-12。 */
  skip?: string
}
export interface Entry extends Item {
  date: string
  source: string
  /** 人情往来的对象与场合。 */
  person?: string
  occasion?: string
  /** 由哪个定期账单记入，以及是哪一期（到期日，形如 2026-12-05）。 */
  plan?: string
  due?: string
}
export type Cycle = '日' | '周' | '月' | '年'
/** 定期账单：每 every 个 cycle 一次，从 start 算起。amount 为 0 表示每次金额不同。 */
export interface Plan extends Item {
  cycle: Cycle
  every: number
  start: string
  end?: string
  /** 选择跳过的那几期，存到期日。 */
  skips?: string[]
  /** 从这天起，到期自动记入。每记一次就往后挪，撤销或删掉的不会再自动冒出来。 */
  auto?: string
}
export interface Book {
  version: 1
  categories: string[]
  /** 分类用于支出还是收入，未列出的收支通用。0.6 及更早的账本没有这一项，由 upgrade 补上。 */
  kinds?: Record<string, Kind>
  channels?: string[]
  /** 每月支出预算，单位分。缺省为未设置。 */
  budget?: number
  /** 定期账单。0.7 及更早的账本没有这一项。 */
  plans?: Plan[]
  presets: Preset[]
  entries: Entry[]
}
const defaults: [string, Kind?][] = [
  ['餐饮', '支出'],
  ['零食', '支出'],
  ['交通', '支出'],
  ['购物', '支出'],
  ['办公', '支出'],
  ['学习', '支出'],
  ['娱乐', '支出'],
  ['居家', '支出'],
  ['房租', '支出'],
  ['医疗', '支出'],
  ['旅行', '支出'],
  ['工资', '收入'],
  ['奖金', '收入'],
  ['兼职', '收入'],
  ['投资'],
  ['人情'],
  ['其他'],
]
const shortcuts = (
  [
    ['早餐', '餐饮'],
    ['咖啡', '零食'],
    ['地铁', '交通'],
    ['午餐', '餐饮'],
    ['房租', '房租'],
    ['投资', '投资'],
    ['人情', '人情'],
  ] as const
).map(([note, category], i): Preset => ({
  id: 'default' + i,
  category,
  note,
  kind: '支出',
  amount: 0,
}))
export function fresh(): Book {
  return {
    version: 1,
    entries: [],
    categories: defaults.map(([name]) => name),
    kinds: Object.fromEntries(defaults.filter((d): d is [string, Kind] => !!d[1])),
    presets: shortcuts.map((p) => ({ ...p })),
  }
}
/** 旧账本没有写明分类用于哪边：自带分类按名称，自建分类按以往记录，两边都记过或没用过的算通用。 */
function infer(b: Book) {
  const used = new Map<string, Kind | undefined>()
  for (const e of [...b.presets, ...b.entries])
    used.set(
      e.category,
      !used.has(e.category) || used.get(e.category) === e.kind ? e.kind : undefined,
    )
  const known = new Map(defaults.map(([name, kind]) => [name, kind]))
  return Object.fromEntries(
    b.categories
      .map((c) => [c, known.has(c) ? known.get(c) : used.get(c)])
      .filter((pair): pair is [string, Kind] => !!pair[1]),
  )
}
/** 打开 0.6 及更早的账本时执行一次：补上分类归属，加入后来新增的分类和快捷键。 */
export function upgrade(b: Book): Book {
  if (b.kinds) return b
  const added = ['房租', '奖金', '兼职', '投资', '人情'].filter((c) => !b.categories.includes(c))
  const at = b.categories.includes('其他') ? b.categories.indexOf('其他') : b.categories.length
  const book = {
    ...b,
    categories: [...b.categories.slice(0, at), ...added, ...b.categories.slice(at)],
  }
  return {
    ...book,
    kinds: infer(book),
    presets: [
      ...b.presets,
      ...shortcuts
        .slice(4)
        .filter((s) => !b.presets.some((p) => p.id === s.id || (p.note || p.category) === s.note))
        .map((p) => ({ ...p })),
    ],
  }
}
export function suits(kinds: Book['kinds'], category: string, kind: Kind) {
  return !kinds || !Object.hasOwn(kinds, category) || kinds[category] === kind
}
/** 编辑旧账时，即使原分类已改为另一种收支，也要保留这个选项。 */
export function categoryOptions(
  categories: string[],
  kinds: Book['kinds'],
  kind: Kind,
  current?: string,
) {
  return categories.filter((c) => c === current || suits(kinds, c, kind))
}
export function firstOf(
  categories: string[],
  kinds: Book['kinds'],
  kind: Kind,
  fallback = categories[0],
) {
  return categories.find((c) => suits(kinds, c, kind)) ?? fallback
}
export function record(p: Item & Partial<Entry & Preset>, date: string): Entry {
  const { channel: _, day: _day, skip: _skip, ...rest } = p
  return { ...rest, id: crypto.randomUUID(), date, source: '手记' }
}
/** 是不是定期要付的那种账：从日历上记的，或者和某个定期账单同类同名。 */
export function regular(book: Pick<Book, 'plans' | 'presets'>, e: Entry) {
  const same = (p: Item) => p.category === e.category && p.note === e.note
  return !!e.plan || !!book.plans?.some(same) || book.presets.some((p) => p.day && same(p))
}
/** 月报选星座和立绘判断意外支出时，房租即使没设定期也算计划内。 */
export const planned = (book: Pick<Book, 'plans' | 'presets'>, entry: Entry) =>
  entry.category === '房租' || regular(book, entry)

export function categoryTotals(entries: Entry[], kind: Kind) {
  const totals = new Map<string, number>()
  for (const e of entries)
    if (e.kind === kind) totals.set(e.category, (totals.get(e.category) ?? 0) + e.amount)
  return totals
}

export function summary(rows: Entry[], month = '') {
  let income = 0,
    expense = 0
  for (const r of rows)
    if (r.date.startsWith(month)) {
      if (r.kind === '收入') income += r.amount
      else expense += r.amount
    }
  return { income, expense, balance: income - expense }
}
export function validDate(value: string) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) return false
  // 每次保存都要把整本账查一遍，几万笔都去造 Date 太慢，直接算
  const [year, month, day] = [+value.slice(0, 4), +value.slice(5, 7), +value.slice(8, 10)]
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]
  return year > 0 && day > 0 && day <= days && +value.slice(11, 13) < 24 && +value.slice(14) < 60
}
const validDay = (value: unknown): value is string =>
  typeof value === 'string' && validDate(value + 'T00:00')
export function validate(b: Book) {
  const fail = () => {
    throw Error('账本结构、金额或日期无效，请检查文件')
  }
  const label = (v: unknown, max = 32) => typeof v === 'string' && !!v.trim() && v.length <= max
  if (
    !b ||
    b.version !== 1 ||
    !Array.isArray(b.categories) ||
    !Array.isArray(b.entries) ||
    !Array.isArray(b.presets) ||
    !b.categories.length ||
    !b.categories.every((c) => label(c)) ||
    b.entries.length > 90000
  )
    fail()
  if (
    b.channels !== undefined &&
    (!Array.isArray(b.channels) ||
      !b.channels.length ||
      !b.channels.every((c) => label(c)) ||
      new Set(b.channels).size !== b.channels.length)
  )
    fail()
  if (
    b.budget !== undefined &&
    (!Number.isSafeInteger(b.budget) || b.budget <= 0 || b.budget > maxCents)
  )
    fail()
  const cats = new Set(b.categories)
  if (cats.size !== b.categories.length) fail()
  if (
    b.kinds !== undefined &&
    (!b.kinds ||
      typeof b.kinds !== 'object' ||
      Array.isArray(b.kinds) ||
      !Object.values(b.kinds).every((k) => k === '支出' || k === '收入'))
  )
    fail()
  if (b.plans !== undefined && !Array.isArray(b.plans)) fail()
  for (const rows of [b.presets, b.entries, b.plans ?? []]) {
    const ids = new Set()
    for (const r of rows) {
      if (
        !r ||
        !label(r.id, 300) ||
        ids.has(r.id) ||
        !cats.has(r.category) ||
        !['收入', '支出'].includes(r.kind) ||
        (r.channel !== undefined && !label(r.channel)) ||
        typeof r.note !== 'string' ||
        r.note.length > 200 ||
        !Number.isSafeInteger(r.amount) ||
        r.amount > maxCents ||
        r.amount < 0
      )
        fail()
      ids.add(r.id)
      if (rows === b.entries) {
        const e = r as Entry
        if (!r.amount || !validDate(e.date) || !label(e.source)) fail()
        for (const extra of [e.person, e.occasion]) if (extra !== undefined && !label(extra)) fail()
        if (e.plan !== undefined && !label(e.plan, 300)) fail()
        if (e.due !== undefined && !validDay(e.due)) fail()
      } else if (rows === b.plans) {
        const { cycle, every, start, end, skips, auto } = r as Plan
        if (!['日', '周', '月', '年'].includes(cycle)) fail()
        if (!Number.isInteger(every) || every < 1 || every > 366) fail()
        if (!validDay(start) || (end !== undefined && !validDay(end))) fail()
        if (skips !== undefined && !(Array.isArray(skips) && skips.every(validDay))) fail()
        if (auto !== undefined && !validDay(auto)) fail()
      } else {
        const { day, skip } = r as Preset
        if (day !== undefined && !(Number.isInteger(day) && day >= 1 && day <= 31)) fail()
        if (skip !== undefined && !(typeof skip === 'string' && /^\d{4}-\d\d$/.test(skip))) fail()
      }
    }
  }
  return b
}
export function restore(raw: string): Book {
  return validate(JSON.parse(raw))
}
const differ = (a: unknown, b: unknown) => a !== b && JSON.stringify(a) !== JSON.stringify(b)
export function merge(local: Book, incoming: Book) {
  let conflicts = 0
  function union<T extends Item>(a: T[], b: T[]) {
    const byId = new Map(a.map((e) => [e.id, e]))
    const result = [...a]
    for (const item of b) {
      const old = byId.get(item.id)
      if (!old) result.push({ ...item })
      else if (Object.keys(item).some((k) => differ(old[k as keyof T], item[k as keyof T])))
        conflicts++
    }
    return result
  }
  const book = validate({
    ...local,
    ...(local.budget || incoming.budget ? { budget: local.budget ?? incoming.budget } : {}),
    categories: Array.from(new Set([...local.categories, ...incoming.categories])),
    ...(local.kinds && {
      kinds: {
        ...Object.fromEntries(
          Object.entries(incoming.kinds ?? infer(incoming)).filter(
            ([c]) => !local.categories.includes(c),
          ),
        ),
        ...local.kinds,
      },
    }),
    entries: union(local.entries, incoming.entries),
    presets: union(local.presets, incoming.presets),
    ...((local.plans || incoming.plans) && {
      plans: union(local.plans ?? [], incoming.plans ?? []),
    }),
  })
  return { book, conflicts }
}
export function budgetState(budget: number | undefined, expense: number) {
  if (!budget) return
  const left = budget - expense
  return {
    left,
    ratio: Math.min(1, expense / budget),
    level: (left < 0 ? 'over' : expense >= budget * 0.8 ? 'near' : 'ok') as 'over' | 'near' | 'ok',
  }
}
