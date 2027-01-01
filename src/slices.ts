import { categoryTotals, type Entry, type Kind } from './model.ts'

export const sharePercent = (amount: number, sum: number) => ((amount / sum) * 100).toFixed(1) + '%'

/** 分类的颜色按全部历史总额排定，切换月份不变色。八色之外用中性灰。 */
export function hues(entries: Entry[], kind: Kind) {
  const totals = categoryTotals(entries, kind)
  const order = [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  return new Map(order.map(([name], i) => [name, i < 8 ? `var(--c${i + 1})` : 'var(--c0)']))
}
export type Slice = { name: string; value: number; color: string; categories: string[] }
/** 圆环最多六块，更小的分类合并为一块。 */
export function slices(list: [string, number][], color: Map<string, string>): Slice[] {
  const cut = list.length > 6 ? 5 : list.length
  const result = list
    .slice(0, cut)
    .map(([name, value]) => ({ name, value, color: color.get(name)!, categories: [name] }))
  const rest = list.slice(cut)
  if (rest.length)
    result.push({
      name: `其余 ${rest.length} 类`,
      value: rest.reduce((s, r) => s + r[1], 0),
      color: 'var(--c0)',
      categories: rest.map((r) => r[0]),
    })
  return result
}
