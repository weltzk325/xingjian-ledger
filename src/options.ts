import { validate, type Book, type Item, type Kind } from './model'
/** 分类用在哪边。 */
export type Scope = Kind | '通用'
/** 改名、删除分类，old 为空时新增，raw 为空时删除并转移到 moveTo。scope 缺省时归属不变。 */
export function revise(b: Book, old: string, raw: string, moveTo?: string, scope?: Scope) {
  const name = raw.trim()
  const list = b.categories
  if (old && !list.includes(old)) throw Error('找不到该项')
  if (name !== old && list.includes(name)) throw Error('此名称已存在')
  if (!name && (!old || list.length <= 1)) throw Error('请至少保留一项')
  const target = name || moveTo
  const next = old ? list.map((x) => (x === old ? name : x)).filter(Boolean) : [...list, name]
  function remap<T extends Item>(row: T) {
    if (row.category !== old) return row
    if (!target || !next.includes(target)) throw Error('请为已有账单和快捷键选择转移目标')
    return { ...row, category: target }
  }
  const kinds = Object.entries(b.kinds ?? {})
    .map(([c, k]): [string, Scope] => [c === old ? name : c, k])
    .filter(([c]) => c && !(scope && c === name))
  if (scope && name) kinds.push([name, scope])
  return validate({
    ...b,
    ...((b.kinds || scope) && {
      kinds: Object.fromEntries(kinds.filter((k): k is [string, Kind] => k[1] !== '通用')),
    }),
    categories: next,
    entries: b.entries.map(remap),
    presets: b.presets.map(remap),
    ...(b.plans && { plans: b.plans.map(remap) }),
  })
}
