import { useState } from 'preact/hooks'
import { CalendarPlus, Check, Trash2 } from 'lucide-preact'
import { calc } from './calc'
import { save as download } from './files'
import { suits, type Book, type Cycle, type Plan } from './model'
import type { Commit } from './Editor'
import { billsFile } from './reminders'
import { cycleText, nameOf, occurrences, shiftDay } from './plans'
import { now } from './storage'
import { Badge, Modal } from './ui'

const units: [Cycle, string, number][] = [
  ['月', '个月', 24],
  ['周', '周', 12],
  ['日', '天', 90],
  ['年', '年', 10],
]
/** 新建或修改一份定期账单。已经记下的账不会跟着变。 */
export function PlanEditor({
  book,
  draft,
  today,
  close,
  commit,
}: {
  book: Book
  /** 有编号的是修改，其余当作预填。 */
  draft: Partial<Plan>
  today: string
  close: () => void
  commit: Commit
}) {
  const old = book.plans?.find((p) => p.id === draft.id)
  const [item, set] = useState(() => {
    const kind = draft.kind ?? '支出'
    return {
      category:
        draft.category ??
        (['居家', '房租'].find((c) => book.categories.includes(c)) || book.categories[0]),
      note: '',
      cycle: '月' as Cycle,
      every: 1,
      start: today,
      ...draft,
      kind,
    }
  })
  const [amount, edit] = useState(draft.amount ? String(draft.amount / 100) : '')
  const [until, limit] = useState(!!draft.end)
  const [auto, record] = useState(!!draft.auto)
  const [removing, remove] = useState(false)
  const [error, report] = useState('')
  const change = (next: Partial<typeof item>) => set({ ...item, ...next })
  const [, unit, most] = units.find(([c]) => c === item.cycle)!
  const shown = book.categories.filter(
    (c) => c === item.category || suits(book.kinds, c, item.kind),
  )
  /** 照现在填的，今天起的下一次是哪天。 */
  const next = (() => {
    if (!/^\d{4}-\d\d-\d\d$/.test(item.start)) return
    const from = item.start > today ? item.start : today
    const [day] = occurrences({ ...item, end: undefined } as Plan, from, shiftDay(from, 366 * 10))
    return day
  })()
  function save() {
    try {
      const sum = amount.trim() ? calc(amount) : 0
      if (!item.note.trim() && !item.category) throw Error('请填写名称')
      if (!next) throw Error('请检查日期')
      if (until && (!item.end || item.end < item.start)) throw Error('结束日期要在开始日期之后')
      if (auto && !sum) throw Error('自动记入要先填好金额')
      const plan: Plan = {
        id: old?.id ?? crypto.randomUUID(),
        category: item.category,
        note: item.note.trim(),
        kind: item.kind,
        amount: sum,
        cycle: item.cycle,
        every: item.every,
        start: item.start,
        ...(until && { end: item.end }),
        ...(old?.skips && { skips: old.skips }),
        // 只管从今天起的，以前没付的留给用户自己点
        ...(auto && { auto: old?.auto ?? today }),
      }
      const plans = book.plans ?? []
      void commit(
        { ...book, plans: old ? plans.map((p) => (p === old ? plan : p)) : [...plans, plan] },
        old ? '定期账单已修改' : `${nameOf(plan)}，${cycleText(plan)}`,
      )
    } catch (e) {
      report((e as Error).message)
    }
  }
  if (removing && old)
    return (
      <Modal title="删除定期账单" close={() => remove(false)}>
        <div class="doomed">
          <Badge item={old} />
          <div>
            <strong>{nameOf(old)}</strong>
            <small>{cycleText(old)}</small>
          </div>
        </div>
        <p>以后不再出现。已经记下的账都留着。</p>
        <div class="actions">
          <button class="soft" onClick={() => remove(false)}>
            再想想
          </button>
          <button
            class="danger"
            onClick={() =>
              void commit({ ...book, plans: book.plans!.filter((p) => p !== old) }, '已删除')
            }
          >
            确认删除
          </button>
        </div>
      </Modal>
    )
  return (
    <Modal title={old ? '修改定期账单' : '新增定期账单'} close={close}>
      <form
        class="entry plan"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <div class="segment">
          {(['支出', '收入'] as const).map((kind) => (
            <button
              type="button"
              aria-pressed={item.kind === kind}
              onClick={() => {
                const fits = suits(book.kinds, item.category, kind)
                const category = fits
                  ? item.category
                  : (book.categories.find((c) => suits(book.kinds, c, kind)) ?? item.category)
                change({ kind, category })
              }}
            >
              {kind}
            </button>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
        <div class="pairs">
          <label>
            名称
            <input
              aria-label="名称"
              maxLength={200}
              placeholder={item.kind === '支出' ? '房租、话费、会员' : '工资、房租收入'}
              value={item.note}
              onInput={(e) => change({ note: e.currentTarget.value })}
            />
          </label>
          <label>
            金额
            <input
              aria-label="金额（元）"
              inputMode="decimal"
              autoComplete="off"
              placeholder="不固定就留空"
              value={amount}
              onInput={(e) => edit(e.currentTarget.value)}
            />
          </label>
        </div>
        <div class="categories">
          {shown.map((c) => (
            <button
              type="button"
              aria-pressed={c === item.category}
              onClick={() => change({ category: c })}
            >
              <Badge item={{ category: c, note: '' }} />
              <span>{c}</span>
            </button>
          ))}
        </div>
        <div class="segment" role="group" aria-label="多久一次">
          {units.map(([c]) => (
            <button
              type="button"
              aria-pressed={item.cycle === c}
              onClick={() => change({ cycle: c, every: 1 })}
            >
              每{c === '日' ? '天' : c}
            </button>
          ))}
        </div>
        <div class="pairs">
          <label>
            间隔
            <select
              aria-label="间隔"
              value={item.every}
              onChange={(e) => change({ every: +e.currentTarget.value })}
            >
              {Array.from({ length: Math.max(most, item.every) }, (_, i) => (
                <option value={i + 1}>
                  每 {i + 1} {unit}
                </option>
              ))}
            </select>
          </label>
          <label>
            从哪天开始
            <input
              aria-label="开始日期"
              type="date"
              required
              value={item.start}
              onInput={(e) => change({ start: e.currentTarget.value })}
            />
          </label>
        </div>
        <label class="toggle">
          <input
            type="checkbox"
            checked={until}
            onChange={(e) => {
              limit(e.currentTarget.checked)
              if (!item.end) change({ end: shiftDay(item.start || today, 365) })
            }}
          />
          到某天为止
          {until && (
            <input
              aria-label="结束日期"
              type="date"
              value={item.end}
              onInput={(e) => change({ end: e.currentTarget.value })}
            />
          )}
        </label>
        <label class="toggle">
          <input type="checkbox" checked={auto} onChange={(e) => record(e.currentTarget.checked)} />
          <span>
            到期自动记入
            <small>打开应用时补记，会告诉你，可以撤销</small>
          </span>
        </label>
        {next && (
          <p class="next">
            {cycleText(item as Plan)}，下一次 {+next.slice(5, 7)} 月 {+next.slice(8)} 日
          </p>
        )}
        <div class="actions">
          {old && (
            <button type="button" class="danger" onClick={() => remove(true)}>
              <Trash2 size={16} />
              删除
            </button>
          )}
          <button class="primary" type="submit">
            <Check size={19} />
            保存
          </button>
        </div>
      </form>
    </Modal>
  )
}

/** 把定期账单交给手机自己的日历去提醒。 */
export function PlanReminder({ plans, close }: { plans: Plan[]; close: () => void }) {
  const [ahead, choose] = useState(1)
  return (
    <Modal title="到期提醒" close={close}>
      <p>存成一个日历文件，用手机自带的日历打开，到期前早上九点提醒，不用开着应用。</p>
      <div class="segment" role="group" aria-label="提前几天">
        {[0, 1, 3].map((n) => (
          <button aria-pressed={ahead === n} onClick={() => choose(n)}>
            {n ? `提前 ${n} 天` : '当天'}
          </button>
        ))}
      </div>
      <div class="actions">
        <button
          class="primary"
          onClick={() =>
            void download(
              billsFile(
                plans.filter((p) => !p.end || p.end >= now().slice(0, 10)),
                ahead,
              ),
              '星笺定期账单.ics',
              'text/calendar;charset=utf-8',
            ).then(close)
          }
        >
          <CalendarPlus size={18} />
          存成日历文件
        </button>
      </div>
      <small class="private">里面只有名称和日期，没有金额。改了账单要重新存一次。</small>
    </Modal>
  )
}
