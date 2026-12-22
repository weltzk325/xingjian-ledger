import Papa from 'papaparse'
import { type Book } from './model.ts'

export function save(content: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
export function csv(book: Book) {
  return (
    '\uFEFF' +
    Papa.unparse(
      [
        ['日期', '时间', '收支', '分类', '金额(元)', '金额(分)', '备注', '来源', '记录ID'],
        ...book.entries.map((e) => [
          ...e.date.split('T'),
          e.kind,
          e.category,
          (e.amount / 100).toFixed(2),
          e.amount,
          e.note,
          e.source,
          e.id,
        ]),
      ],
      { escapeFormulae: /^[\s\u0000]*[=+@\-＝＋＠－\t\r]/ },
    )
  )
}
