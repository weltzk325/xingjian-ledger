import { categoryOptions, validate, type Book, type Entry } from './model.ts'

export type Payment = Pick<Entry, 'id' | 'amount' | 'date' | 'note' | 'category' | 'source'>

/** 接收安卓已经记下的消费。跨年或补写时仍使用收到通知时的本地年月日。 */
export function applyPayments(book: Book, payments: Payment[]) {
  const ids = new Set(book.entries.map((e) => e.id))
  const matched = new Set<string>()
  const added: Entry[] = []
  const allowed = categoryOptions(book.categories, book.kinds, '支出')
  for (const { id, amount, date, note, category, source } of payments) {
    if (ids.has(id)) continue
    ids.add(id)
    // 只有手记时间相同或当天定期账单、商户和金额都吻合时才合并。
    const same =
      note &&
      book.entries.find(
        (e) =>
          !matched.has(e.id) &&
          e.kind === '支出' &&
          e.amount === amount &&
          e.note === note &&
          (e.plan ? e.due === date.slice(0, 10) : e.source === '手记' && e.date === date),
      )
    if (same) {
      matched.add(same.id)
      continue
    }
    const learned =
      note &&
      book.entries.find((e) => e.note === note && e.kind === '支出' && allowed.includes(e.category))
        ?.category
    const target =
      learned ||
      (allowed.includes(category) ? category : allowed.includes('其他') ? '其他' : allowed[0])
    if (!target) throw Error('请先设置支出分类')
    added.push({
      id,
      amount,
      date,
      note: note || source,
      category: target,
      source: '自动·' + source,
      kind: '支出',
    })
  }
  return { book: validate({ ...book, entries: [...added.reverse(), ...book.entries] }), added }
}
