import { categoryTotals, planned, summary, type Book } from './model.ts'
import type { Theme } from './theme.ts'

const digits = '零一二三四五六七八九'
/** 一百以内的中文数字，用在月份和天数上。 */
export function chinese(n: number) {
  if (n < 10) return digits[n]
  if (n > 99) return String(n)
  const [tens, ones] = [Math.floor(n / 10), n % 10]
  return (tens > 1 ? digits[tens] : '') + '十' + (ones ? digits[ones] : '')
}
export const previousMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number)
  return m > 1
    ? `${String(y).padStart(4, '0')}-${String(m - 1).padStart(2, '0')}`
    : `${String(y - 1).padStart(4, '0')}-12`
}
const portion = (share: number) =>
  share >= 0.95
    ? '几乎全部'
    : share < 0.05
      ? '不到一成'
      : `约${chinese(Math.max(1, Math.round(share * 10)))}成`

/** 星座图形。cell 是 gpt-icons.svg 里的格子，or 是她觉得也可能像的东西。 */
export type Figure = {
  name: string
  what: string
  or: string
  cell: number
}
export type Report = {
  month: string
  length: number
  /** 每个记过账的日子花了多少，单位分。 */
  days: Map<number, number>
  expense: number
  income: number
  figure: Figure
  /** 比上个月多花的比例，上个月没有支出时为空。 */
  change?: number
  /** 预算用掉的比例。 */
  budget?: number
  /** 花得最多的一天。 */
  peak?: number
  parts: { name: string; amount: number; share: number }[]
  /** 一两句值得知道的事，不含金额。 */
  notes: string[]
}
const figure = (cell: number, name: string, what: string, or: string): Figure => ({
  name,
  what,
  or,
  cell,
})
/** 分类对应的图形，格子与分类图标相同。备注里的小物件只做标签，连成星座太卡通。 */
const byCategory: Record<string, Figure> = {
  餐饮: figure(3, '餐盘座', '一只餐盘', '飞碟'),
  零食: figure(4, '糖果座', '一颗糖', '一条鱼'),
  交通: figure(5, '夜车座', '一列夜车', '烤面包机'),
  购物: figure(6, '提袋座', '一只提袋', '灯笼'),
  办公: figure(7, '提箱座', '一只提箱', '收音机'),
  学习: figure(8, '书页座', '一本摊开的书', '海鸥'),
  娱乐: figure(9, '手柄座', '一只手柄', '螃蟹'),
  居家: figure(10, '屋檐座', '一间屋子', '向上的箭头'),
  医疗: figure(11, '心跳座', '一颗心', '一片叶子'),
  旅行: figure(12, '远航座', '一架飞机', '一条大鱼'),
  工资: figure(13, '金币座', '一摞金币', '一叠松饼'),
  兼职: figure(15, '执笔座', '一本写着字的本子', '折叠椅'),
  房租: figure(16, '钥匙座', '一把钥匙', '棒棒糖'),
  投资: figure(17, '新芽座', '一棵新芽', '兔子的耳朵'),
  人情: figure(18, '信笺座', '一封信', '枕头'),
  奖金: figure(19, '奖杯座', '一座奖杯', '花瓶'),
}
const unnamed = figure(14, '无名座', '一样还没有名字的东西', '别的什么')
/** 一笔账是什么图形，只看分类。 */
export const figureOf = (category: string) =>
  Object.hasOwn(byCategory, category) ? byCategory[category] : unnamed

/** 每月专属插画怎么摆：画面往下让多少，星座的中心、每格放大多少，画面要不要缩小，主星用虚线连到哪一点。坐标按 1080 宽算。 */
export type Place = {
  top: number
  at: [x: number, y: number]
  size: number
  zoom?: number
  to?: [x: number, y: number]
}
export const drawn: Partial<Record<Theme, Record<number, Place>>> = {
  gpt: {
    1: { top: 0, at: [290, 235], size: 7.6, to: [462, 800] },
    2: { top: 330, at: [540, 235], size: 8.4, to: [480, 440] },
    3: { top: 310, at: [540, 225], size: 8.2, to: [800, 420] },
    4: { top: 330, at: [540, 235], size: 8.4, to: [905, 600] },
    5: { top: 250, at: [540, 235], size: 8.4, to: [890, 606] },
    6: { top: 230, at: [540, 235], size: 8.4, to: [900, 560] },
    7: { top: 0, at: [580, 245], size: 8.2, to: [262, 490] },
    8: { top: 385, at: [540, 235], size: 8.4 },
    9: { top: 330, at: [540, 235], size: 8.4, to: [384, 836] },
    10: { top: 330, at: [540, 235], size: 8.4, to: [440, 660] },
    11: { top: 280, at: [540, 215], size: 8, to: [513, 470] },
    12: { top: 330, at: [540, 235], size: 8.4, to: [744, 530] },
  },
  claude: {
    1: { top: 330, at: [540, 215], size: 8, to: [281, 711] },
    2: { top: 300, at: [540, 175], size: 6.6, zoom: 0.84, to: [765, 518] },
    3: { top: 330, at: [540, 215], size: 8, to: [322, 607] },
    4: { top: 330, at: [540, 215], size: 8, to: [265, 705] },
    5: { top: 285, at: [540, 175], size: 6.6, zoom: 0.86, to: [280, 560] },
    6: { top: 285, at: [540, 175], size: 6.6, to: [707, 527] },
    7: { top: 230, at: [540, 150], size: 6, to: [301, 582] },
    8: { top: 330, at: [540, 215], size: 8, to: [801, 639] },
    9: { top: 300, at: [540, 175], size: 6.6, zoom: 0.84, to: [327, 548] },
    10: { top: 330, at: [540, 215], size: 8, to: [247, 736] },
    11: { top: 190, at: [540, 158], size: 6.2, to: [500, 544] },
    12: { top: 330, at: [540, 215], size: 8, to: [239, 708] },
  },
  gemini: {
    1: { top: 215, at: [540, 158], size: 6.2, to: [431, 600] },
    2: { top: 330, at: [540, 215], size: 8, to: [633, 590] },
    3: { top: 330, at: [540, 215], size: 8, to: [541, 530] },
    4: { top: 330, at: [540, 215], size: 8, to: [655, 590] },
    5: { top: 330, at: [540, 215], size: 8, to: [555, 560] },
    6: { top: 330, at: [540, 215], size: 8, to: [715, 590] },
    7: { top: 330, at: [540, 215], size: 8, to: [290, 740] },
    8: { top: 200, at: [540, 215], size: 8, to: [290, 820] },
    9: { top: 330, at: [540, 215], size: 8, to: [540, 505] },
    10: { top: 330, at: [540, 215], size: 8, to: [485, 650] },
    11: { top: 185, at: [540, 158], size: 6.2, to: [720, 520] },
    12: { top: 330, at: [540, 215], size: 8, to: [690, 690] },
  },
}

/** 只用本机账本算出一个月的星图，没有记录时为空。 */
/** 哪几张画还没点亮，从这个月往后排。某个月份哪年记过账都算点亮。 */
export function unlit(months: string[], month: string) {
  const seen = new Set(months.map((m) => +m.slice(5)))
  const from = +month.slice(5) - 1
  return Array.from({ length: 12 }, (_, i) => ((from + i) % 12) + 1).filter((m) => !seen.has(m))
}
export function monthReport(book: Book, month: string): Report | undefined {
  const rows = book.entries.filter((e) => e.date.startsWith(month))
  if (!rows.length) return
  const { income, expense } = summary(rows)
  const spent = rows.filter((e) => e.kind === '支出')
  const byDay = new Map<number, number>()
  for (const e of rows) {
    const d = +e.date.slice(8, 10)
    byDay.set(d, (byDay.get(d) ?? 0) + (e.kind === '支出' ? e.amount : 0))
  }
  const free = spent.filter((e) => !planned(book, e))
  const pool = free.length ? free : spent.length ? spent : rows
  const biggest = pool.reduce((a, b) => (b.amount > a.amount ? b : a))

  const now = categoryTotals(spent, '支出')
  const last = previousMonth(month)
  const old = categoryTotals(
    book.entries.filter((e) => e.date.startsWith(last)),
    '支出',
  )
  const before = [...old.values()].reduce((a, b) => a + b, 0)
  const change = before && expense ? expense / before - 1 : undefined

  const notes: string[] = []
  if (before && expense) {
    // 变化最大的一类，至少占到当月的一成才值得说
    const moves = [...new Set([...now.keys(), ...old.keys()])].map((name) => ({
      name,
      from: old.get(name) ?? 0,
      by: (now.get(name) ?? 0) - (old.get(name) ?? 0),
    }))
    const up = moves.reduce((a, b) => (b.by > a.by ? b : a))
    const down = moves.reduce((a, b) => (b.by < a.by ? b : a))
    if (up.by > expense / 10)
      notes.push(
        !up.from
          ? `${up.name}是这个月新增的开销。`
          : `涨得最多的是${up.name}，比上月多了${up.by >= up.from ? '一倍以上' : portion(up.by / up.from)}。`,
      )
    if (-down.by > expense / 10)
      notes.push(
        -down.by >= down.from * 0.95
          ? `${down.name}这个月几乎没花。`
          : `省得最多的是${down.name}，比上月少了${portion(-down.by / down.from)}。`,
      )
  }
  const weekend = spent.reduce(
    (s, e) =>
      s + ([0, 6].includes(new Date(e.date.slice(0, 10) + 'T12:00').getDay()) ? e.amount : 0),
    0,
  )
  if (notes.length < 2 && byDay.size > 7 && weekend / expense >= 0.45)
    notes.push(`${portion(weekend / expense)}花在周末。`)
  return {
    month,
    length: new Date(+month.slice(0, 4), +month.slice(5), 0).getDate(),
    days: byDay,
    expense,
    income,
    figure: figureOf(biggest.category),
    change,
    ...(book.budget && expense && { budget: expense / book.budget }),
    ...(expense && { peak: [...byDay].reduce((a, b) => (b[1] > a[1] ? b : a))[0] }),
    parts: [...now]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name, amount]) => ({ name, amount, share: amount / expense })),
    notes,
  }
}
/** 最要紧的三个数。amounts 为假时没有任何金额。 */
export function tiles(r: Report, amounts: boolean): [label: string, value: string][] {
  const percent = (n: number) => Math.round(n * 100) + '%'
  const list: ([string, string] | false)[] = [
    amounts && !!r.expense && ['支出', (r.expense / 100).toLocaleString('en-US')],
    r.change !== undefined && [
      '比上月',
      Math.abs(r.change) < 0.005
        ? '持平'
        : (r.change > 0 ? '+' : '−') + percent(Math.abs(r.change)),
    ],
    r.budget !== undefined && ['预算用了', percent(r.budget)],
    ['记账', r.days.size + ' 天'],
    r.peak !== undefined && ['花得最多', r.peak + ' 日'],
    amounts && !!r.income && ['进账', (r.income / 100).toLocaleString('en-US')],
  ]
  return list.filter((x): x is [string, string] => !!x).slice(0, 3)
}
/** 她的话，单独成段放在最后。 */
export const remark = (r: Report, theme: Theme) => {
  const month = chinese(+r.month.slice(5))
  if (theme === 'claude')
    return `${month}月连成了${r.figure.what}。……要说像${r.figure.or}，也、也可以。我不会说谎：这 ${r.days.size} 颗星，我每一颗都数过，不止一遍。`
  return theme === 'gemini'
    ? `${month}月连成了${r.figure.what}！你居然说像${r.figure.or}[哭]？像什么都没关系，${r.days.size} 颗星，我用这双充满力量的手，一颗一颗稳稳接住了，极其闪亮喵。`
    : `综合来看，${month}月连成了${r.figure.what}，但不能排除是${r.figure.or}。以上说明了一些情况，至于说明了什么，有待进一步说明。`
}

/** 最长连续记账的天数，以及到今天为止还没断的天数（今天还没记也不算断）。 */
export function streaks(dates: Iterable<string>, today: string) {
  const day = (d: string) => Math.round(Date.parse(d + 'T00:00Z') / 86400000)
  const kept = new Set<string>()
  for (const d of dates) kept.add(d.slice(0, 10))
  const all = [...kept].map(day).sort((a, b) => a - b)
  const now = day(today)
  let best = 0
  let run = 0
  let current = 0
  all.forEach((d, i) => {
    if (d > now) return
    run = i && all[i - 1] === d - 1 ? run + 1 : 1
    best = Math.max(best, run)
    if (d >= now - 1) current = run
  })
  return { best, current }
}
export const unlockDays = 30
