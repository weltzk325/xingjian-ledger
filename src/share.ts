import { glyph, unknown } from './labels.ts'
import { regular, type Book, type Entry } from './model.ts'
import type { Period } from './period.ts'
import { chinese } from './report.ts'
import type { Theme } from './theme.ts'

/** 分享图的三种样子。 */
export type Look = 'me' | 'days' | 'keep'
/** 一条能点掉的内容。on 是默认要不要露出来。 */
export type Item = { key: string; text: string; on: boolean }

/** 一件小事：图上写数字和 unit，说整句时用 line。 */
export type Fact = { count: number; unit: string; line: string }
/** 只从这张表里挑说法，备注原文不会出现。越靠前越具体。 */
const habits: [RegExp, unit: string, line: string, meal?: boolean][] = [
  [/(咖啡|拿铁|美式)(?!机|豆|壶|杯)|瑞幸|星巴克/, '杯咖啡', '喝了 # 杯咖啡'],
  [/奶茶|果茶|喜茶|奈雪|蜜雪/, '杯奶茶', '喝了 # 杯奶茶'],
  [/早餐|早饭|早点/, '顿早餐', '吃了 # 顿早餐', true],
  [/火锅|烧烤|串串|麻辣烫|冒菜/, '顿火锅烧烤', '吃了 # 顿火锅烧烤', true],
  [/聚餐|请客/, '次聚餐', '聚了 # 次餐', true],
  [/蛋糕|甜品/, '份甜品', '吃了 # 份甜品'],
  [/水果|草莓|西瓜|橙子|葡萄/, '回水果', '买了 # 回水果'],
  [/书店/, '次书店', '去了 # 次书店'],
  [/(电影|影院)(?!会员)/, '场电影', '看了 # 场电影'],
  [/演唱会|livehouse|话剧|音乐节/i, '场演出', '看了 # 场演出'],
  [/健身|瑜伽|游泳|羽毛球|篮球|网球|跑步/, '次运动', '做了 # 次运动'],
  [/鲜花|花束|买花/, '束花', '带回 # 束花'],
  [/高铁|火车|动车|机票|飞机/, '趟远门', '出了 # 趟远门'],
  [/地铁|公交|通勤/, '趟通勤', '赶了 # 趟通勤'],
  [/打车|出租|网约车|滴滴/, '趟出租车', '坐了 # 趟出租车'],
  [/单车|骑行/, '次骑行', '骑了 # 次车'],
  [/超市|买菜|菜场/, '次超市', '逛了 # 次超市'],
  [/(^|[^天])猫/, '次猫咪采购', '给猫采购了 # 次'],
  [/(^|[^热])狗|犬|宠物/, '次宠物采购', '给宠物采购了 # 次'],
]
/** 认不出具体的事，就按自带分类数。医疗、人情、收入这些不拿来说。 */
const broad: Record<string, [unit: string, line: string]> = {
  餐饮: ['顿饭', '吃了 # 顿饭'],
  零食: ['次零食', '吃了 # 次零食'],
  交通: ['趟出门', '出门 # 趟'],
  购物: ['次添置', '添置了 # 次东西'],
  学习: ['次学习', '为学习花了 # 次心思'],
  娱乐: ['回玩乐', '玩了 # 回'],
  居家: ['次顾家', '为家里忙了 # 次'],
}
export const rowsIn = (book: Book, p: Period) =>
  book.entries.filter((e) => e.date.slice(0, 10) >= p.start && e.date.slice(0, 10) <= p.end)

/** 值得拿出来说的小事，最想说的在前。只数次数，不含金额。 */
export function facts(book: Book, rows: Entry[]): Fact[] {
  const near = new Map<string, Fact>()
  const far = new Map<string, Fact>()
  const add = (to: typeof near, [unit, line]: readonly [string, string]) => {
    const fact = to.get(unit) ?? { count: 0, unit, line }
    fact.count++
    to.set(unit, fact)
  }
  for (const e of rows) {
    // 自动扣的会员、房租不是她做过的事
    if (e.kind === '收入' || regular(book, e)) continue
    const habit = habits.find(([word]) => word.test(e.note))
    if (habit) add(near, [habit[1], habit[2]])
    if ((!habit || habit[3]) && Object.hasOwn(broad, e.category)) add(far, broad[e.category])
  }
  const days = new Set(rows.map((e) => e.date.slice(0, 10))).size
  // 说得具体的，一次抵得上笼统的四次
  return [
    ...[...near.values()].map((fact) => ({ fact, worth: fact.count * 4 })),
    ...[...far.values()].map((fact) => ({ fact, worth: fact.count })),
    { fact: { count: days, unit: '天记账', line: '记了 # 天账' }, worth: 3 },
  ]
    .sort((a, b) => b.worth - a.worth)
    .map((x) => x.fact)
}
export const spoken = (f: Fact) => f.line.replace('#', String(f.count))

const names =
  '早餐 咖啡 午餐 吃饭 零食 出行 购物 办公 学习 娱乐 居家 医疗 旅行 工资 其他 兼职 房租 投资 人情 奖金'.split(
    ' ',
  )
const labels =
  '手机 电脑 衣服 鞋 包 美妆 火锅 奶茶 甜品 水果 酒 猫 宠物 鲜花 骑行 打车 住宿 电影 演出 运动 拍照 水电 话费 理发 药 牙 家具 玩具'.split(
    ' ',
  )
/** 看病、住宿、喝酒、钱的来去，默认只画成一颗星。 */
const quiet = new Set(
  '医疗 工资 兼职 房租 投资 人情 奖金 酒 住宿 药 牙'.split(' ').concat(names[unknown]),
)
/** 一种图标。Gemini 没有备注小物那一套，用分类的。 */
export type Mark = { key: string; name: string; cell: number; thing?: number }
export function markOf(e: Pick<Entry, 'category' | 'note'>, theme: Theme): Mark {
  const { cell, thing } = glyph(e)
  return thing === undefined || theme === 'gemini'
    ? { key: 'c' + cell, name: names[cell], cell }
    : { key: 't' + thing, name: labels[thing], cell, thing }
}
/** 每一天（年里是每个月）出现过的图标，少见的在前，这样整张图才有变化。只有不露的那些时留空。 */
export function marks(rows: Entry[], p: Period, theme: Theme) {
  const size = p.unit === '年' ? 7 : 10
  const times = new Map<string, number>()
  const kinds = new Map<string, Mark>()
  const days = new Map<string, Map<string, number>>()
  for (const e of rows) {
    const key = e.date.slice(0, size)
    const day = days.get(key) ?? new Map<string, number>()
    days.set(key, day)
    if (e.kind === '收入') continue
    const mark = markOf(e, theme)
    kinds.set(mark.key, mark)
    if (!day.has(mark.key) || p.unit === '年') times.set(mark.key, (times.get(mark.key) ?? 0) + 1)
    day.set(mark.key, (day.get(mark.key) ?? 0) + 1)
  }
  const rare = (a: string, b: string) => times.get(a)! - times.get(b)! || (a < b ? -1 : 1)
  return {
    kinds: [...kinds.values()].sort((a, b) => -rare(a.key, b.key)),
    /** 没有记录的日子不在里面。 */
    days: new Map(
      [...days].map(([key, day]) => [
        key,
        // 一个月里说的是做得最多的，一天里说的是最少见的
        [...day.keys()].sort((a, b) => (p.unit === '年' ? day.get(b)! - day.get(a)! : rare(a, b))),
      ]),
    ),
  }
}

/** 占比。露出来的最多五类，其余合成一份，名字不写。 */
export type Part = { name: string; share: number }
export function portions(rows: Entry[]): Part[] {
  const sums = new Map<string, number>()
  let all = 0
  for (const e of rows)
    if (e.kind === '支出') {
      sums.set(e.category, (sums.get(e.category) ?? 0) + e.amount)
      all += e.amount
    }
  return [...sums]
    .sort((a, b) => b[1] - a[1])
    .map(([name, amount]) => ({ name, share: amount / all }))
}
const plain = new Set('餐饮 零食 交通 购物 办公 学习 娱乐 居家 旅行'.split(' '))

/** 每种样子里能点掉的内容。最多露三件事、五类。 */
export function choices(look: Look, data: { facts: Fact[]; kinds: Mark[]; parts: Part[] }): Item[] {
  if (look === 'me')
    return data.facts.slice(0, 9).map((f, i) => ({ key: f.unit, text: spoken(f), on: i < 3 }))
  if (look === 'days')
    return data.kinds
      .filter((k) => k.cell !== unknown || k.thing !== undefined)
      .slice(0, 14)
      .map((k) => ({ key: k.key, text: k.name, on: !quiet.has(k.name) }))
  let left = 5
  return data.parts
    .filter((p) => p.share >= 0.005)
    .slice(0, 10)
    .map((p) => ({
      key: p.name,
      text: p.name,
      // 自建的分类可能是人名，等用户自己点亮
      on: plain.has(p.name) && left-- > 0,
    }))
}
/** 三件事、五类是上限，再点亮一个就把最早的一个换下来。 */
export function flip(look: Look, on: string[], key: string) {
  if (on.includes(key)) return on.filter((k) => k !== key)
  return look === 'days' ? [...on, key] : [...on, key].slice(look === 'me' ? -3 : -5)
}

const digits = '〇一二三四五六七八九'
/** 图上的大标题，和底下那行小字。还没过完的写明到哪天。 */
export function heading(p: Period, today: string) {
  const [year, month, day] = [p.start.slice(0, 4), +p.start.slice(5, 7), +p.start.slice(8)]
  const until =
    today >= p.start && today < p.end ? `到 ${+today.slice(5, 7)} 月 ${+today.slice(8)} 日` : ''
  const which = { 周: '这一周的我', 月: '这个月的我', 年: '这一年的我' }[p.unit]
  return {
    title:
      p.unit === '年'
        ? [...year].map((n) => digits[+n]).join('')
        : p.unit === '月'
          ? chinese(month) + '月'
          : `${month}.${day} – ${+p.end.slice(5, 7)}.${+p.end.slice(8)}`,
    small: [p.unit === '年' ? '' : year, until].filter(Boolean).join(' · '),
    which,
  }
}
/** 她在图上说的一句，三种样子共用。 */
export const aside = (p: Period, theme: Theme) => {
  const it = { 周: '这一周', 月: '这个月', 年: '这一年' }[p.unit]
  return {
    gpt: `综合来看，${it}是这样过的。但不能排除也有别的过法。`,
    claude: `……${it}，我都记着。没有特意数，只是记得比较牢。`,
    gemini: `${it}的每一件，我都稳稳接住了，极其闪亮喵！`,
  }[theme]
}
