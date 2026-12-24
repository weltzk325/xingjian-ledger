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
