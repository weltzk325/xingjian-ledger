export function cents(text: string) {
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(text.trim())
  if (!match) throw Error('请输入金额，最多九位整数和两位小数')
  const value = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  if (!value) throw Error('金额需大于零')
  return value
}

export type Kind = '支出' | '收入'
export interface Preset {
  id: string
  category: string
  note: string
  /** 0.4 起不再记录渠道。旧账单带有的值原样保留，不显示。 */
  channel?: string
  kind: Kind
  amount: number
}
export interface Entry extends Preset {
  date: string
  source: string
}
export interface Book {
  version: 1
  categories: string[]
  channels?: string[]
  /** 每月支出预算，单位分。缺省为未设置。 */
  budget?: number
  presets: Preset[]
  entries: Entry[]
}
export function fresh(): Book {
  return {
    version: 1,
    entries: [],
    categories: [
      '餐饮',
      '零食',
      '交通',
      '购物',
      '办公',
      '学习',
      '娱乐',
      '居家',
      '医疗',
      '旅行',
      '工资',
      '其他',
    ],
    presets: [
      ['早餐', '餐饮'],
      ['咖啡', '零食'],
      ['地铁', '交通'],
      ['午餐', '餐饮'],
    ].map(([note, category], i) => ({
      id: 'default' + i,
      category,
      note,
      kind: '支出',
      amount: 0,
    })),
  }
}
export function record(p: Preset, date: string): Entry {
  const { channel: _, ...rest } = p
  return { ...rest, id: crypto.randomUUID(), date, source: '手记' }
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
  if (
    typeof value !== 'string' ||
    value.startsWith('0000') ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)
  )
    return false
  const d = new Date(value + 'Z')
  return Number.isFinite(+d) && d.toISOString().slice(0, 16) === value
}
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
    (!Number.isSafeInteger(b.budget) || b.budget <= 0 || b.budget > 99999999999)
  )
    fail()
  const cats = new Set(b.categories)
  if (cats.size !== b.categories.length) fail()
  for (const rows of [b.presets, b.entries]) {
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
        r.amount > 99999999999 ||
        r.amount < 0
      )
        fail()
      ids.add(r.id)
      if (rows === b.entries) {
        const e = r as Entry
        if (!r.amount || !validDate(e.date) || !label(e.source)) fail()
      }
    }
  }
  return b
}
export function restore(raw: string): Book {
  return validate(JSON.parse(raw))
}
export function merge(local: Book, incoming: Book) {
  let conflicts = 0
  function union<T extends Preset>(a: T[], b: T[]) {
    const byId = new Map(a.map((e) => [e.id, e]))
    const result = [...a]
    for (const item of b) {
      const old = byId.get(item.id)
      if (!old) result.push({ ...item })
      else if (Object.keys(item).some((k) => old[k as keyof T] !== item[k as keyof T])) conflicts++
    }
    return result
  }
  const book = validate({
    ...local,
    ...(local.budget || incoming.budget ? { budget: local.budget ?? incoming.budget } : {}),
    categories: Array.from(new Set([...local.categories, ...incoming.categories])),
    entries: union(local.entries, incoming.entries),
    presets: union(local.presets, incoming.presets),
  })
  return { book, conflicts }
}
export function budgetState(budget: number | undefined, expense: number) {
  if (!budget) return
  const left = budget - expense
  return {
    left,
    ratio: Math.min(1, expense / budget),
    level: left < 0 ? 'over' : expense >= budget * 0.8 ? 'near' : 'ok',
  }
}
