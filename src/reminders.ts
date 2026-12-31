import type { Plan } from './model.ts'

export type Reminder = { enabled: boolean; time: string; done: string; later: string }
export const defaultReminder: Reminder = { enabled: false, time: '21:00', done: '', later: '' }
export function due(r: Reminder, local: string) {
  if (!r.enabled) return false
  if (r.later) return local >= r.later
  return local.slice(0, 10) !== r.done && local.slice(11) >= r.time
}
/** 下一次提醒的时刻。 */
export function nextAt(r: Reminder, from: Date, local: string) {
  if (r.later) return +new Date(r.later)
  const target = new Date(local.slice(0, 11) + r.time)
  if (+target <= +from || r.done === local.slice(0, 10)) target.setDate(target.getDate() + 1)
  return +target
}
/**
 * 定期账单做成系统日历能认的文件，由手机自己的日历提醒，关掉应用也有效。
 * ahead 是提前几天，早上九点响。只写名称，不写金额。
 */
export function billsFile(plans: Plan[], ahead: number) {
  const plain = (s: string) => s.replace(/([\\,;])/g, '\\$1').replace(/\s+/g, ' ')
  const flat = (day: string) => day.replaceAll('-', '')
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  const events = plans.flatMap((p) => {
    const day = +p.start.slice(8)
    // 29 到 31 号遇到小月算月底，和应用里一致
    const tail = Array.from({ length: day - 27 }, (_, i) => 28 + i)
    const late = tail.length > 1 ? `;BYMONTHDAY=${tail};BYSETPOS=-1` : ''
    const rule = {
      日: 'DAILY',
      周: 'WEEKLY',
      月: 'MONTHLY' + late,
      年: 'YEARLY' + (p.start.endsWith('02-29') ? ';BYMONTH=2;BYMONTHDAY=-1' : ''),
    }[p.cycle].split(';')
    const name = plain(p.note || p.category)
    return [
      'BEGIN:VEVENT',
      'UID:' + p.id + '@xingjian.local',
      'DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + flat(p.start),
      [
        'RRULE:FREQ=' + rule[0],
        'INTERVAL=' + p.every,
        ...rule.slice(1),
        ...(p.end ? ['UNTIL=' + flat(p.end)] : []),
      ].join(';'),
      'SUMMARY:' + (p.kind === '收入' ? '收' : '付') + name,
      'BEGIN:VALARM',
      'TRIGGER:' + (ahead ? `-PT${ahead * 24 - 9}H` : 'PT9H'),
      'ACTION:DISPLAY',
      'DESCRIPTION:' + name + (ahead ? `，${ahead} 天后到期` : '，今天到期'),
      'END:VALARM',
      'END:VEVENT',
    ]
  })
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Xingjian//Ledger//ZH',
    ...events,
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
export function calendarFile(time: string, local: string) {
  const start = local.slice(0, 10).replaceAll('-', '') + 'T' + time.replace(':', '') + '00'
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Xingjian//Ledger//ZH',
    'BEGIN:VEVENT',
    'UID:' + crypto.randomUUID() + '@xingjian.local',
    'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
    'DTSTART:' + start,
    'RRULE:FREQ=DAILY',
    'DURATION:PT5M',
    'SUMMARY:记账时间',
    'BEGIN:VALARM',
    'TRIGGER:PT0S',
    'ACTION:DISPLAY',
    'DESCRIPTION:记下今天的收支',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
