import { test } from 'node:test'
import assert from 'node:assert/strict'
import { due, calendarFile } from '../src/reminders.ts'
test('提醒按本地时间，每天只弹一次，可以暂停十分钟并在重开时补弹', () => {
  const r = { enabled: true, time: '21:20', done: '', later: '' }
  assert.equal(due(r, '2026-12-20T21:19'), false)
  assert.equal(due(r, '2026-12-20T21:20'), true)
  assert.equal(due({ ...r, done: '2026-12-20' }, '2026-12-20T21:21'), false)
  assert.equal(due({ ...r, later: '2026-12-20T21:30' }, '2026-12-20T21:29'), false)
  assert.equal(due({ ...r, later: '2026-12-20T21:30' }, '2026-12-20T21:31'), true)
  assert.equal(due({ ...r, enabled: false }, '2026-12-20T22:00'), false)
  assert.match(
    calendarFile(r.time, '2026-12-20T17:20'),
    /DTSTART:20261220T212000\r\nRRULE:FREQ=DAILY/,
  )
})
