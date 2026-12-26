import type { Entry } from './model'

/** 名称像人情往来的分类，选中时录入表单展开对象与场合。改名成随礼、礼金等仍然有效。 */
export const isGift = (category: string) => /人情|随礼|礼金|份子/.test(category)
export const occasions = ['婚礼', '满月', '生日', '过年', '乔迁', '升学', '探病', '白事']

export type Person = {
  name: string
  given: number
  received: number
  net: number
  entries: Entry[]
}
/** 按对象汇总全部往来，净额 = 收礼 − 随礼，差得最多的排在前面。没写对象的归在一起，名称为空。 */
export function people(entries: Entry[]): Person[] {
  const map = new Map<string, Person>()
  for (const e of entries) {
    if (!e.person && !isGift(e.category)) continue
    const name = e.person ?? ''
    let p = map.get(name)
    if (!p) map.set(name, (p = { name, given: 0, received: 0, net: 0, entries: [] }))
    if (e.kind === '收入') p.received += e.amount
    else p.given += e.amount
    p.net = p.received - p.given
    p.entries.push(e)
  }
  return [...map.values()].sort(
    (a, b) =>
      Number(!a.name) - Number(!b.name) ||
      Math.abs(b.net) - Math.abs(a.net) ||
      a.name.localeCompare(b.name),
  )
}
/** 以前写过的对象，最近的在前。 */
export function recentPeople(entries: Entry[]) {
  const rows = entries.filter((e) => e.person).sort((a, b) => b.date.localeCompare(a.date))
  return [...new Set(rows.map((e) => e.person!))].slice(0, 30)
}
