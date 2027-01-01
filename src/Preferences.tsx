import { useState, useEffect } from 'preact/hooks'
import {
  Bell,
  ReceiptText,
  CalendarPlus,
  Compass,
  ChevronRight,
  CalendarDays,
  Pencil,
  Plus,
  Tags,
  SlidersHorizontal,
  Target,
} from 'lucide-preact'
import { now } from './storage'
import { cents, validate, type Book } from './model'
import { revise, type Scope } from './options'
import { calendarFile, defaultReminder, due, nextAt, type Reminder } from './reminders'
import { native } from './native'
import { save as download } from './files'
import { Modal, Badge, money } from './ui'
import type { Commit } from './Editor'
import { Backup } from './Backup'
import { RestorePoints } from './Restore'
import { Guide } from './Guide'
import { PaymentSettings, paymentLabel, usePaymentStatus } from './PaymentSettings'
import { Plead } from './Companion'

const key = 'yl-reminder'
function readReminder() {
  try {
    const r = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (r && typeof r.enabled === 'boolean' && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time))
      return r as Reminder
  } catch {}
  return defaultReminder
}
export function useReminder(demo: boolean, blocked: boolean) {
  const [r, update] = useState(() => (demo ? defaultReminder : readReminder()))
  const [show, open] = useState(false)
  function save(next: Reminder) {
    if (!demo)
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        alert('写入失败，请检查本地存储权限')
        return false
      }
    update(next)
    open(false)
    return true
  }
  useEffect(() => {
    if (demo) return
    function sync(e: StorageEvent) {
      if (e.key === key) {
        update(readReminder())
        open(false)
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [demo])
  // 安卓应用关闭后，由系统按同一份设置发通知
  useEffect(() => {
    if (!demo) native?.remind(r.enabled ? nextAt(r, new Date(), now()) : 0, r.time)
  }, [r, demo])
  useEffect(() => {
    if (!r.enabled || blocked || show) return
    let id = 0
    function check() {
      clearTimeout(id)
      if (document.visibilityState !== 'visible') return
      if (due(r, now())) {
        open(true)
        return
      }
      const wait = nextAt(r, new Date(), now()) - Date.now()
      id = window.setTimeout(check, Math.max(100, Math.min(3600000, wait + 50)))
    }
    check()
    document.addEventListener('visibilitychange', check)
    window.addEventListener('pageshow', check)
    return () => {
      clearTimeout(id)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('pageshow', check)
    }
  }, [r, blocked, show])
  function dismiss(later = false) {
    save({ ...r, done: now().slice(0, 10), later: later ? now(new Date(Date.now() + 600000)) : '' })
  }
  return { r, save, show, dismiss }
}

function Schedule({
  initial,
  tellReport,
  setTellReport,
  save,
  close,
}: {
  initial: Reminder
  tellReport: boolean
  setTellReport: (on: boolean) => void
  save: (next: Reminder) => void
  close: () => void
}) {
  const [enabled, enable] = useState(initial.enabled)
  const [time, change] = useState(initial.time)
  const [preview, test] = useState(false)
  function exportEvent() {
    void download(calendarFile(time, now()), '星笺记账提醒.ics', 'text/calendar;charset=utf-8')
  }
  if (preview)
    return (
      <Modal title="提醒预览" close={() => test(false)}>
        <p>今天还有需要记下的收支吗？</p>
        <button class="primary" onClick={() => test(false)}>
          返回设置
        </button>
      </Modal>
    )
  return (
    <Modal title="记账提醒" close={close}>
      <label class="toggle">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => enable(e.currentTarget.checked)}
        />
        开启每日提醒
      </label>
      <label class="time">
        提醒时间
        <input
          aria-label="提醒时间"
          type="time"
          value={time}
          onInput={(e) => change(e.currentTarget.value)}
        />
      </label>
      <p>
        {native
          ? '到点会收到系统通知，不用一直开着应用。系统为了省电，可能晚十分钟左右，手机长时间不动时会更晚。'
          : '按本机时间在页面内弹窗。若错过，当天再次打开时补提醒。关闭网页后没有后台推送。'}
      </p>
      <label class="toggle">
        <input
          type="checkbox"
          checked={tellReport}
          onChange={(e) => setTellReport(e.currentTarget.checked)}
        />
        月初告诉我上个月的星图画好了
      </label>
      <div class="actions">
        <button class="soft" onClick={() => test(true)}>
          预览弹窗
        </button>
        <button
          disabled={!time}
          class="primary"
          onClick={() => {
            if (enabled) native?.askNotify()
            save({ time, enabled, done: '', later: '' })
          }}
        >
          保存提醒
        </button>
      </div>
      {!native && (
        <div class="calendar-export">
          <button class="text" disabled={!time} onClick={exportEvent}>
            <CalendarPlus size={18} />
            下载每日提醒日历文件
          </button>
          <p>
            导入系统日历后可由日历独立提醒。更改时间或关闭提醒时，请一并修改或删除已导入的日历事件。
          </p>
        </div>
      )}
    </Modal>
  )
}
function Manage({ book, commit, close }: { book: Book; commit: Commit; close: () => void }) {
  const [old, select] = useState<string>()
  const [name, change] = useState('')
  const [scope, aim] = useState<Scope>('支出')
  const [deleting, remove] = useState(false)
  const [move, target] = useState('')
  const [error, warn] = useState('')
  const values = book.categories
  const scopeOf = (c: string): Scope =>
    book.kinds && Object.hasOwn(book.kinds, c) ? book.kinds[c] : '通用'
  const count = book.entries.filter((e) => e.category === old).length
  const used = book.presets.filter((e) => e.category === old).length
  function edit(value?: string) {
    select(value)
    change(value ?? '')
    aim(value ? scopeOf(value) : '支出')
    remove(false)
    target('')
    warn('')
  }
  function save() {
    try {
      if (!deleting && !name.trim()) throw Error('请输入名称')
      const next = revise(book, old ?? '', deleting ? '' : name, move, scope)
      void commit(
        next,
        deleting ? '分类已删除' : '分类已保存',
        undefined,
        deleting ? '删除分类前' : undefined,
      )
    } catch (e) {
      warn((e as Error).message)
    }
  }
  if (old !== undefined)
    return (
      <Modal title={(deleting ? '删除' : old ? '编辑' : '添加') + '分类'} close={() => edit()}>
        {deleting && <Plead />}
        {deleting ? (
          <p>
            确认删除「{old}」？{count + used > 0 && '请先指定转移目标。'}
          </p>
        ) : (
          <input
            data-focus
            aria-label={'分类名称'}
            placeholder={'分类名称'}
            maxLength={32}
            value={name}
            onInput={(e) => change(e.currentTarget.value)}
          />
        )}
        {!deleting && (
          <div class="segment" role="group" aria-label="用于">
            {(['支出', '收入', '通用'] as const).map((s) => (
              <button aria-pressed={scope === s} onClick={() => aim(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        {old && (
          <p>
            关联 {count} 笔账单、{used} 个快捷键。
            {deleting ? '原账单和金额都会保留。' : '改名会同步更新所有关联记录。'}
          </p>
        )}
        {deleting && count + used > 0 && (
          <label>
            转移至
            <select value={move} onChange={(e) => target(e.currentTarget.value)}>
              <option value="">选择分类</option>
              {values
                .filter((v) => v !== old)
                .map((v) => (
                  <option>{v}</option>
                ))}
            </select>
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <div class="actions">
          {old && !deleting && values.length > 1 && (
            <button
              class="danger"
              onClick={() => {
                remove(true)
                warn('')
              }}
            >
              删除分类
            </button>
          )}
          <button
            class={deleting ? 'danger' : 'primary'}
            disabled={deleting && count + used > 0 && !move}
            onClick={save}
          >
            {deleting ? '确认删除' : old ? '保存修改' : '确认添加'}
          </button>
        </div>
      </Modal>
    )
  return (
    <Modal title={'分类管理'} close={close}>
      <button class="text" onClick={() => edit('')}>
        <Plus size={17} />
        添加分类
      </button>
      {(['支出', '收入', '通用'] as const).map((s) => {
        const group = values.filter((v) => scopeOf(v) === s)
        return (
          !!group.length && (
            <div class="option-list" key={s}>
              <h3>{s === '通用' ? '收支通用' : s}</h3>
              {group.map((v) => (
                <button aria-label={'编辑' + v} onClick={() => edit(v)}>
                  <Badge item={{ category: v, note: '' }} />
                  <span>{v}</span>
                  <small>编辑</small>
                  <Pencil size={16} />
                </button>
              ))}
            </div>
          )
        )
      })}
    </Modal>
  )
}
function Budget({ book, commit, close }: { book: Book; commit: Commit; close: () => void }) {
  const [amount, edit] = useState(book.budget ? (book.budget / 100).toFixed(2) : '')
  const [error, warn] = useState('')
  function save(clear = false) {
    try {
      const { budget: _, ...rest } = book
      void commit(
        validate(clear ? rest : { ...rest, budget: cents(amount) }),
        clear ? '已取消预算' : '预算已保存',
      )
    } catch (e) {
      warn((e as Error).message)
    }
  }
  return (
    <Modal title="每月预算" close={close}>
      <p>只统计支出，每月使用同一额度。首页会显示本月还能花多少，用到八成时提醒。</p>
      <label class="cash">
        ¥
        <input
          data-focus
          aria-label="预算金额（元）"
          inputMode="decimal"
          placeholder="例如 3000"
          value={amount}
          onInput={(e) => edit(e.currentTarget.value)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <div class="actions">
        {!!book.budget && (
          <button class="danger" onClick={() => save(true)}>
            取消预算
          </button>
        )}
        <button class="primary" onClick={() => save()}>
          保存预算
        </button>
      </div>
    </Modal>
  )
}
type Props = Parameters<typeof Backup>[0] & {
  reminder: Reminder
  saveReminder: (r: Reminder) => void
  shortcuts: () => void
  /** 去日历页的定期账单。 */
  bills: () => void
  hide: boolean
  /** 还没看过功能指南。 */
  fresh: boolean
  learned: () => void
  tour: () => void
  tellReport: boolean
  setTellReport: (on: boolean) => void
}
export function Preferences(props: Props) {
  const payments = !props.demo && native?.paymentStatus ? native : undefined
  const status = usePaymentStatus(payments)
  const [part, open] = useState<
    'payments' | 'category' | 'reminder' | 'budget' | 'points' | 'guide'
  >()
  if (part === 'payments' && payments && status)
    return <PaymentSettings bridge={payments} status={status} close={() => open(undefined)} />
  if (part === 'reminder')
    return (
      <Schedule
        tellReport={props.tellReport}
        setTellReport={props.setTellReport}
        initial={props.reminder}
        save={props.saveReminder}
        close={() => open(undefined)}
      />
    )
  if (part === 'guide')
    return <Guide payments={!!payments} close={() => open(undefined)} tour={props.tour} />
  if (part === 'budget')
    return <Budget book={props.book} commit={props.commit} close={() => open(undefined)} />
  if (part === 'points')
    return (
      <RestorePoints
        current={props.book.entries.length}
        close={() => open(undefined)}
        restore={(book, point) =>
          props.commit(book, '已恢复到 ' + point.time.replace('T', ' '), undefined, '恢复前')
        }
      />
    )
  if (part) return <Manage book={props.book} commit={props.commit} close={() => open(undefined)} />
  return (
    <Backup {...props} points={() => open('points')}>
      <div class="option-list">
        <button
          onClick={() => {
            props.learned()
            open('guide')
          }}
        >
          <Compass />
          <span>功能指南</span>
          <small>{props.fresh ? '有新功能' : '每项怎么用'}</small>
          <ChevronRight />
        </button>
        {status && (
          <button onClick={() => open('payments')}>
            <ReceiptText />
            <span>消费自动记账</span>
            <small>{paymentLabel(status)}</small>
            <ChevronRight />
          </button>
        )}
        <button onClick={() => open('reminder')}>
          <Bell />
          <span>记账提醒</span>
          <small>{props.reminder.enabled ? '每天 ' + props.reminder.time : '未开启'}</small>
          <ChevronRight />
        </button>
        <button onClick={() => open('budget')}>
          <Target />
          <span>每月预算</span>
          <small>
            {!props.book.budget ? '未设置' : props.hide ? '••••' : '¥' + money(props.book.budget)}
          </small>
          <ChevronRight />
        </button>
        <button onClick={props.bills}>
          <CalendarDays />
          <span>定期账单</span>
          <small>
            {props.book.plans?.length ? props.book.plans.length + ' 份' : '房租、话费、会员'}
          </small>
          <ChevronRight />
        </button>
        <button onClick={() => open('category')}>
          <Tags />
          <span>分类管理</span>
          <small>支出、收入与改名</small>
          <ChevronRight />
        </button>
        <button onClick={props.shortcuts}>
          <SlidersHorizontal />
          快捷键管理<small>金额与备注</small>
          <ChevronRight />
        </button>
      </div>
      <h3>备份与导出</h3>
    </Backup>
  )
}
