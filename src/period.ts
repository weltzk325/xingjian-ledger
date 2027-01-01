import type { Entry, Kind } from './model'
export type Unit = '周' | '月' | '年'
const iso = (d: Date) => d.toISOString().slice(0, 10)
export function shift(anchor: string, unit: Unit, delta: number) {
  const day = new Date(anchor + 'T00:00:00Z')
  if (unit === '周') day.setUTCDate(day.getUTCDate() + 7 * delta)
  if (unit === '月') day.setUTCMonth(day.getUTCMonth() + delta, 1)
  if (unit === '年') day.setUTCFullYear(day.getUTCFullYear() + delta, 0, 1)
  return day.getUTCFullYear() < 1 || day.getUTCFullYear() > 9999 ? anchor : iso(day)
}
export function period(anchor: string, unit: Unit) {
  const date = new Date(anchor + 'T00:00:00Z')
  if (unit === '周') date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7))
  if (unit === '月') date.setUTCDate(1)
  if (unit === '年') date.setUTCMonth(0, 1)
  const start = iso(date)
  const prefix = start.slice(0, 7)
  const keys: string[] = []
  if (unit === '年') {
    for (let m = 1; m <= 12; m++) keys.push(start.slice(0, 5) + String(m).padStart(2, '0'))
  } else {
    do {
      keys.push(iso(date))
      date.setUTCDate(date.getUTCDate() + 1)
    } while (unit === '周' ? keys.length < 7 : iso(date).startsWith(prefix))
  }
  const end = unit === '年' ? start.slice(0, 4) + '-12-31' : keys[keys.length - 1]
  const caption =
    unit === '周'
      ? start.replaceAll('-', '.') +
        ' – ' +
        end.slice(start.slice(0, 4) === end.slice(0, 4) ? 5 : 0).replaceAll('-', '.')
      : start.slice(0, 4) + '年' + (unit === '月' ? Number(start.slice(5, 7)) + '月' : '')
  return { start, end, keys, caption, unit }
}
export type Period = ReturnType<typeof period>
export const rowsIn = (entries: Entry[], p: Period) =>
  entries.filter((e) => e.date.slice(0, 10) >= p.start && e.date.slice(0, 10) <= p.end)

export function trend(entries: Entry[], p: Period, kind: Kind) {
  const totals = new Map<string, number>()
  for (const row of entries)
    if (row.kind === kind) {
      const k = row.date.slice(0, p.unit === '年' ? 7 : 10)
      totals.set(k, (totals.get(k) ?? 0) + row.amount)
    }
  return p.keys.map((key, i) => ({
    key,
    amount: totals.get(key) ?? 0,
    label:
      p.unit === '周'
        ? '周' + '一二三四五六日'[i]
        : String(i + 1) + (p.unit === '年' ? '月' : '日'),
  }))
}
