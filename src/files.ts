import Papa from 'papaparse'
import { type Book } from './model.ts'
import { native, saveNative } from './native.ts'

/** 保存到文件。安卓上用户可以在系统界面取消，此时返回 false。 */
export async function save(content: string, name: string, type: string) {
  if (native) return saveNative(native, name, type.split(';')[0], content)
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
  return true
}
export function csv(book: Book) {
  return (
    '\uFEFF' +
    Papa.unparse(
      [
        [
          '日期',
          '时间',
          '收支',
          '分类',
          '金额(元)',
          '金额(分)',
          '备注',
          '来源',
          '记录ID',
          '对象',
          '场合',
        ],
        ...book.entries.map((e) => [
          ...e.date.split('T'),
          e.kind,
          e.category,
          (e.amount / 100).toFixed(2),
          e.amount,
          e.note,
          e.source,
          e.id,
          e.person ?? '',
          e.occasion ?? '',
        ]),
      ],
      { escapeFormulae: /^[\s\u0000]*[=+@\-＝＋＠－\t\r]/ },
    )
  )
}
