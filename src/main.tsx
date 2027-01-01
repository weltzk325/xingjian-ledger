import { render } from 'preact'
import { Editor, type Commit } from './Editor'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import {
  Palette,
  ChevronDown,
  Eye,
  EyeOff,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Feather,
  PawPrint,
  Sparkle,
  BookOpen,
  Settings,
  ChartColumn,
  CalendarDays,
  Smartphone,
  ArrowUpRight,
} from 'lucide-preact'
import {
  budgetState,
  firstOf,
  record,
  summary,
  type Book,
  type Plan,
  type Preset,
  type Entry,
} from './model'
import { usePayments } from './usePayments'
import { listPoints, loadBook, readRaw, saveBook, now, type Snapshot } from './storage'
import { Modal, money, Badge } from './ui'
import { themes, readLook, paint, type Look, type Theme } from './theme'
import { example } from './demo'
import { Journal } from './Journal'
import { Statistics, Plot, Details } from './Stats'
import { Preferences, useReminder } from './Preferences'
import { Rescue } from './Restore'
import { Tour } from './Guide'
import { Scene, sendStar, Speech, Stage, useCompanion } from './Companion'
import { casts, dry, judge, spoken } from './mood'
import { MonthReport, Notice, Picture, Shelf } from './Report'
import { Share } from './Share'
import { chinese, previousMonth, streaks, unlockDays } from './report'
import { useUpdate } from './update'
import { trackKeyboard } from './keyboard'
import { connectNative, native } from './native'
import { Preview } from './Preview'
import { period, trend, type Period } from './period'
import { Calendar } from './Calendar'
import { arrive, leave, stamps } from './turn'
import { useNarrow } from './Keypad'
import { autopay, itemOf, nameOf, upcoming, type Bill } from './plans'
import { PlanEditor } from './Plans'

import './style.css'
const demo = new URLSearchParams(location.search).get('demo') === '1'
function preference(key: string, value?: string) {
  try {
    if (value) localStorage.setItem(key, value)
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
type Place = 'home' | 'calendar' | 'stats'
const pens = { gpt: Sparkle, claude: Feather, gemini: PawPrint }
function App({ initial }: { initial: Snapshot }) {
  const [state, set] = useState(initial)
  const [preset, select] = useState<Preset | Entry>()
  const [shortcut, manage] = useState(false)
  /** 正在新增或修改的定期账单。 */
  const [plan, draft] = useState<Partial<Plan>>()
  const busy = useRef(false)
  const [toast, tell] = useState<{
    message: string
    undo?: Snapshot
    entry?: Entry
    /** 非说清楚不可，她先别插话。 */
    plain?: boolean
  }>()
  const timer = useRef<number>(0)
  function notify(message: string, undo?: Snapshot, entry?: Entry, plain = false) {
    clearTimeout(timer.current)
    tell({ message, undo, entry, plain })
    timer.current = window.setTimeout(() => tell(undefined), 6500)
  }
  const commit: Commit = async (book, message, date, guard) => {
    if (busy.current) return
    busy.current = true
    try {
      set(demo ? { ...state, book } : await saveBook(book, state.revision, guard))
      if (!demo) void navigator.storage?.persist?.().catch(() => {})
      if (date) change(date.slice(0, 7))
      select(undefined)
      draft(undefined)
      manage(false)
      settings(false)
      if (date && at === 'home') window.scrollTo(0, 0)
      respond(book, message)
      notify(
        message,
        message === '已撤销' ? undefined : state,
        // 刚记下的那笔可以直接点「修改」
        message.startsWith('已记一笔') ? book.entries[0] : undefined,
      )
    } catch (e) {
      alert('未保存。' + (e as Error).message)
    } finally {
      busy.current = false
    }
  }
  /** 立绘对刚才的改动作出反应。 */
  function respond(book: Book, message: string) {
    const old = state.book
    const [entry] = book.entries
    if (message === '已撤销') her.react('undo')
    else if (book.entries.length === old.entries.length + 1 && entry !== old.entries[0]) {
      const at = entry.date.slice(0, 7)
      const level = (b: Book) =>
        at === now().slice(0, 7)
          ? budgetState(b.budget, summary(b.entries, at).expense)?.level
          : undefined
      if (stage && at === 'home') sendStar()
      const used = summary(book.entries, at).expense
      const limit = book.budget ?? 0
      her.react(
        hide ? 'unseen' : judge(entry, old, { was: level(old), now: level(book) }),
        {
          name: (entry.person || entry.note || entry.category).slice(0, 6),
          amount: spoken(entry.amount),
          percent: String(Math.floor((used / (limit || 1)) * 100)),
          over: spoken(used - limit),
        },
        6500,
      )
    } else if (book.entries.length === old.entries.length - 1) her.react('gone')
  }
  const blank: Preset = {
    id: '',
    amount: 0,
    category: firstOf(state.book.categories, state.book.kinds, '支出'),
    note: '',
    kind: '支出',
  }
  function quick(p: Preset) {
    const date = now()
    if (p.amount && date.startsWith(month))
      void commit(
        { ...state.book, entries: [record(p, date), ...state.book.entries] },
        '已记一笔' + p.kind,
        date,
      )
    // 备注和分类同名时不必预填
    else select({ ...p, id: '', note: p.note === p.category ? '' : p.note })
  }
  const [look, choose] = useState(() => readLook(preference))
  const { theme } = look
  useLayoutEffect(() => paint(theme), [theme])
  function dress(next: Partial<Look>) {
    const value = { ...look, ...next }
    choose(value)
    preference('yl-theme', value.theme)
    preference('yl-art', value.art ? 'on' : 'off')
    preference('yl-talk', value.talk ? 'on' : 'off')
  }
  const update = useUpdate()
  // 空账本第一次打开时走一遍引导。已经在用的账本不打断，只在设置上点一个星标
  const [learned, learn] = useState(() => demo || preference('yl-guide') === '1')
  const [touring, guide] = useState(
    () => !learned && !initial.revision && !initial.book.entries.length,
  )
  function finishGuide() {
    guide(false)
    learn(true)
    if (!demo) preference('yl-guide', '1')
  }
  const [picking, pick] = useState(false)
  const [data, settings] = useState(false)
  const [at, go] = useState<Place>('home')
  const [hide, mask] = useState(() => !demo && preference('yl-hide') === '1')
  const [month, change] = useState(now().slice(0, 7))
  const [today, turn] = useState(now().slice(0, 10))
  // 应用留在后台跨天、跨月时，回到前台或到零点自动翻到新的一天
  useEffect(() => {
    let id = 0
    const check = () => {
      const day = now().slice(0, 10)
      if (day !== today) {
        change((m) => (m === today.slice(0, 7) ? day.slice(0, 7) : m))
        turn(day)
        return
      }
      clearTimeout(id)
      id = window.setTimeout(check, new Date().setHours(24, 0, 1, 0) - Date.now())
    }
    check()
    document.addEventListener('visibilitychange', check)
    window.addEventListener('pageshow', check)
    return () => {
      clearTimeout(id)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('pageshow', check)
    }
  }, [today])
  const [calendar, showCal] = useState<number>()
  const rows = useMemo(
    () =>
      state.book.entries
        .filter((r) => r.date.startsWith(month))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [state.book, month],
  )
  const total = summary(rows)
  const value = (n: number) => (hide ? '••••' : money(n))
  function step(delta: number) {
    const date = new Date(month + '-01T12:00')
    date.setMonth(date.getMonth() + delta)
    const next = now(date)
    if (next.length === 16 && next.slice(0, 4) !== '0000') change(next.slice(0, 7))
  }
  const [detail, drill] = useState<{ name: string; entries: Entry[] }>()
  // 只记在本机的几件小事：上次打开的日子、哪个月的星报看过了、解锁提示看过没有
  const [told, note] = useState(() => ({
    report: demo ? null : preference('yl-report'),
    unlock: demo ? null : preference('yl-unlock'),
    notify: preference('yl-report-notify') !== 'off',
  }))
  function remember(key: 'report' | 'unlock', value: string) {
    note((t) => ({ ...t, [key]: value }))
    if (!demo) preference('yl-' + key, value)
  }
  const [reading, read] = useState<string>()
  const [framed, frame] = useState<Period>()
  const [viewing, view] = useState(false)
  const streak = useMemo(
    () =>
      streaks(
        state.book.entries.map((e) => e.date),
        today,
      ),
    [state.book, today],
  )
  const reminder = useReminder(
    demo,
    !!(
      touring ||
      reading ||
      viewing ||
      preset ||
      shortcut ||
      data ||
      detail ||
      picking ||
      calendar !== undefined
    ),
  )
  function toggle() {
    if (!demo) preference('yl-hide', hide ? '0' : '1')
    mask(!hide)
    her.react(hide ? 'show' : 'hide')
  }
  const main = useRef<HTMLElement>(null)
  /** 刚往哪边翻了一页，1 是往右边的格子去。 */
  const turned = useRef(0)
  /** 去日历时停在哪天。 */
  const [day, land] = useState<string>()
  function page(to: Place, on?: string) {
    land(on)
    const order: Place[] = ['home', 'calendar', 'stats']
    if (to !== at) {
      turned.current = order.indexOf(to) > order.indexOf(at) ? 1 : -1
      leave(main.current!, turned.current)
    }
    go(to)
    window.scrollTo(0, 0)
  }
  useLayoutEffect(() => {
    if (turned.current) arrive(main.current!, turned.current)
    turned.current = 0
  }, [at])
  // 安卓返回键在别的页回到账单页
  useEffect(() => {
    if (at === 'home') return
    const back = (e: Event) => {
      e.preventDefault()
      page('home')
    }
    window.addEventListener('xj-back', back)
    return () => window.removeEventListener('xj-back', back)
  }, [at])
  const Pen = pens[theme]
  const add = (
    <button class="primary new" onClick={() => select(blank)}>
      <Pen size={18} />
      记一笔
    </button>
  )
  const narrow = useNarrow()
  const tab = (to: Place, name: string, Icon: typeof BookOpen) => (
    <button aria-current={at === to ? 'page' : undefined} onClick={() => page(to)}>
      <Icon />
      {name}
    </button>
  )
  // 手机上在底栏最右，电脑上在右上角
  const setup = (
    <button
      class={learned ? 'settings' : 'settings fresh'}
      aria-label="数据与设置"
      onClick={() => settings(true)}
    >
      <Settings />
      设置
    </button>
  )
  /** 记入一期定期账单。金额每次不同的先打开录入页。 */
  function pay({ plan, due }: Bill) {
    const item = itemOf(plan)
    const link = { plan: plan.id, due }
    if (!plan.amount) select({ ...item, id: '', ...link } as Preset)
    else
      void commit(
        { ...state.book, entries: [record({ ...item, ...link }, now()), ...state.book.entries] },
        '已记一笔' + plan.kind,
        now(),
      )
  }
  function skipBill({ plan, due }: Bill, back: boolean) {
    const plans = state.book.plans!.map((p) =>
      p.id !== plan.id
        ? p
        : {
            ...p,
            skips: back ? p.skips!.filter((d) => d !== due) : [...(p.skips ?? []), due],
          },
    )
    void commit({ ...state.book, plans }, `${nameOf(plan)}${back ? '已恢复' : '这次跳过了'}`)
  }
  // 开了自动记入的，到期就补上，并说一声。有弹窗开着时先不动，等关了再记
  const open = !!(preset || plan || shortcut || data || picking || touring)
  useEffect(() => {
    if (open || busy.current) return
    const made = autopay(state.book, today, now())
    if (!made) return
    busy.current = true
    const { length } = made.bills
    void (
      demo ? Promise.resolve({ ...state, book: made.book }) : saveBook(made.book, state.revision)
    )
      .then((saved) => {
        set(saved)
        const [b] = made.bills
        const what = length > 1 ? `${length} 笔定期账单` : nameOf(b.plan)
        notify(`自动记入了${what}`, { ...saved, book: made.undo }, undefined, true)
      })
      .catch(() => {})
      .finally(() => (busy.current = false))
  }, [state, today, open])
  usePayments(
    demo ? undefined : native,
    state,
    busy,
    !!(open || detail || reading || viewing || framed || calendar !== undefined || toast?.undo),
    (saved, added) => {
      set(saved)
      notify(
        '自动记入 ' + added.length + ' 笔',
        state,
        added.length === 1 ? added[0] : undefined,
        true,
      )
    },
    () => notify('消费未同步，请检查存储后重开', undefined, undefined, true),
  )
  const history = month !== now().slice(0, 7)
  const budget = history ? undefined : budgetState(state.book.budget, total.expense)
  const near = useMemo(() => upcoming(state.book, today), [state.book, today])
  const bills = history ? [] : near
  // 立绘互动只在有表情图的主题里出现
  const stage = look.art && look.talk && casts[theme] ? theme : undefined
  useEffect(() => (stage ? stamps(stage) : undefined), [stage])
  const her = useCompanion(stage, {
    hide,
    hour: +now().slice(11, 13),
    dry: dry(+today.slice(5, 7)),
  })
  useEffect(() => {
    if (demo) return
    const seen = preference('yl-seen')
    preference('yl-seen', today)
    const gone = seen ? Math.round((Date.parse(today) - Date.parse(seen)) / 86400000) : 0
    if (gone > 2 && !hide && +now().slice(11, 13) > 4) her.react('away', { days: chinese(gone) })
  }, [today])
  /** 有记录的月份，新的在前。 */
  const months = useMemo(() => {
    const seen = new Set<string>()
    for (const e of state.book.entries) seen.add(e.date.slice(0, 7))
    return [...seen].filter((m) => m <= today.slice(0, 7)).sort((a, b) => (a < b ? 1 : -1))
  }, [state.book.entries, today])
  // 上个月的星图还没看过，就在首页提一句，不带任何数字，看过或点掉为止
  const lastMonth = previousMonth(today.slice(0, 7))
  const reportReady =
    !history && told.notify && told.report !== lastMonth && months.includes(lastMonth)
  function openReport(m: string) {
    if (m === lastMonth) remember('report', m)
    read(m)
  }
  const reward = (themes[theme] as { unlock?: string }).unlock
  const unlocked = told.unlock === 'seen' || streak.best >= unlockDays
  const gift = !!reward && look.art && !demo && unlocked && told.unlock !== 'seen'
  function fix() {
    const { entry } = toast!
    her.hush()
    tell(undefined)
    select(entry)
  }
  const speaking = !toast?.plain && !!stage && at === 'home' && !!her.line
  // 她说完，撤销也随对话框一起收起
  useEffect(
    () => (speaking ? () => tell((t) => (t?.plain ? t : undefined)) : undefined),
    [speaking],
  )
  function openPicture() {
    remember('unlock', 'seen')
    pick(false)
    view(true)
  }
  // 剩下的预算平摊到本月余下的日子，算今天。金额隐藏时不说
  const lastDay = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate()
  const allowance =
    budget && !hide && budget.left > 0
      ? Math.floor(budget.left / (lastDay - +today.slice(8) + 1) / 100)
      : undefined
  const points = trend(rows, period(month + '-01', '月'), '支出')
  const inPreview = window.self !== window.top
  return (
    <Stage.Provider value={stage}>
      <div class={'root' + (look.art ? '' : ' plain')} data-theme={theme}>
        <div class="world" aria-hidden="true" data-page={at}>
          {stage ? (
            <Scene
              theme={stage}
              mood={her.mood}
              close={!!her.line}
              spent={budget?.ratio ?? 0}
              days={new Set(rows.map((r) => +r.date.slice(8, 10)))}
              today={history ? 0 : +today.slice(8)}
              last={lastDay}
            />
          ) : (
            <i class="home" />
          )}
          <i class="stats-view" />
          <b />
        </div>
        <header>
          <div class="wrap toolbar">
            <h1>
              <img src="./mark.webp" width="30" alt="" />
              星笺记账
            </h1>
            {demo && !inPreview && (
              <a class="demo" href="./">
                退出示例
              </a>
            )}
            <nav>
              {tab('home', '账单', BookOpen)}
              {tab('calendar', '日历', CalendarDays)}
              {add}
              {tab('stats', '统计', ChartColumn)}
              {narrow && setup}
            </nav>
            <div class="right">
              {!inPreview && !native && (
                <a class="preview-link" href="./?preview=1" target="_blank" rel="noopener">
                  <Smartphone />
                  手机预览
                </a>
              )}
              <button
                class="theme-button"
                aria-label="切换主题"
                title="切换主题"
                onClick={() => pick(true)}
              >
                <Palette />
              </button>
              {!narrow && setup}
              {add}
            </div>
          </div>
        </header>
        <main class="wrap" ref={main}>
          {update && (
            <button class="soft update" onClick={update}>
              新版本已就绪，点此更新
            </button>
          )}
          {at === 'calendar' ? (
            <Calendar
              key={today}
              book={state.book}
              today={today}
              hide={hide}
              theme={theme}
              live={!!stage}
              edit={select}
              pay={pay}
              skip={skipBill}
              plan={draft}
              day={day}
            />
          ) : at === 'stats' ? (
            <Statistics
              key={today}
              entries={state.book.entries}
              month={month}
              hide={hide}
              toggle={toggle}
              edit={select}
              report={openReport}
              share={frame}
              shelf={<Shelf months={months} theme={theme} art={look.art} open={openReport} />}
            />
          ) : (
            <>
              <section class="hero" aria-label="月度收支">
                {stage && (
                  <button
                    class="touch"
                    aria-label="和她打个招呼"
                    onClick={() => her.poke(allowance)}
                  />
                )}
                <div class="summary">
                  <div class="month">
                    <button onClick={() => showCal(+month.slice(0, 4))}>
                      {month.slice(0, 4)} 年 {+month.slice(5)} 月<ChevronDown size={15} />
                    </button>
                    <button aria-label="上个月" onClick={() => step(-1)}>
                      <ChevronLeft />
                    </button>
                    <button aria-label="下个月" onClick={() => step(1)}>
                      <ChevronRight />
                    </button>
                    {history && (
                      <button class="reset" onClick={() => change(now().slice(0, 7))}>
                        本月
                      </button>
                    )}
                  </div>
                  <div class="kpi">
                    <button
                      class="expense"
                      aria-label={hide ? '显示金额' : '隐藏金额'}
                      onClick={toggle}
                    >
                      {history ? '当月' : '本月'}支出
                      {hide ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                    <div class={'amount' + (value(total.expense).length > 9 ? ' long' : '')}>
                      <span>¥</span>
                      {value(total.expense)}
                    </div>
                  </div>
                  {budget && (
                    <button
                      class={'budget ' + budget.level}
                      aria-label="每月预算"
                      onClick={() => settings(true)}
                    >
                      <span>
                        {budget.left < 0 ? '超出预算' : '预算还剩'}{' '}
                        {hide ? '••••' : '¥ ' + money(Math.abs(budget.left))}
                      </span>
                      {!hide && (
                        <i>
                          <em style={{ width: budget.ratio * 100 + '%' }} />
                        </i>
                      )}
                    </button>
                  )}
                  <div class="figures">
                    <div>
                      <small>收入</small>
                      <b>¥ {value(total.income)}</b>
                    </div>
                    <div>
                      <small>结余</small>
                      <b>¥ {value(total.balance)}</b>
                    </div>
                  </div>
                </div>
              </section>
              <div class="grid">
                <section class="quick">
                  <div class="heading">
                    <h2>快捷记账</h2>
                    <button class="text" onClick={() => manage(true)}>
                      管理
                      <ChevronRight size={15} />
                    </button>
                  </div>
                  <div class="presets">
                    {state.book.presets.map((p) => (
                      <button key={p.id} aria-label={p.note || p.category} onClick={() => quick(p)}>
                        <Badge item={p} />
                        <span>{p.note || p.category}</span>
                        {!!p.amount && <small>{hide ? '••••' : '¥' + money(p.amount)}</small>}
                      </button>
                    ))}
                    {!state.book.presets.length && (
                      <button onClick={() => manage(true)}>
                        <Plus />
                        添加
                      </button>
                    )}
                  </div>
                  {bills.slice(0, 1).map((b) => {
                    const name = nameOf(b.plan)
                    const left = Math.round((Date.parse(b.due) - Date.parse(today)) / 86400000)
                    return (
                      <div class="bill" key={b.plan.id}>
                        <Badge item={b.plan} />
                        <button
                          class="what"
                          aria-label={'在日历里看' + name}
                          onClick={() => page('calendar', b.due)}
                        >
                          <strong>{name}</strong>
                          <small class={left < 0 ? 'late' : ''}>
                            {left < 0
                              ? `过期 ${-left} 天`
                              : left
                                ? ['', '明天', '后天'][left] || `${left} 天后`
                                : '今天'}{' '}
                            · {b.plan.amount ? '¥ ' + value(b.plan.amount) : '金额待填'}
                            {bills.length > 1 && ` · 还有 ${bills.length - 1} 笔`}
                          </small>
                        </button>
                        <button
                          class="text"
                          aria-label={'跳过' + name}
                          onClick={() => skipBill(b, false)}
                        >
                          跳过
                        </button>
                        <button class="soft" aria-label={'记入' + name} onClick={() => pay(b)}>
                          记入
                        </button>
                      </div>
                    )
                  })}
                  {/* 到期账单之外最多再提一条：先是解锁，再是星图 */}
                  {gift ? (
                    <Notice
                      title={`连续 ${unlockDays} 天了，有张画给你`}
                      action="打开"
                      open={openPicture}
                      dismiss={() => remember('unlock', 'seen')}
                    />
                  ) : (
                    reportReady && (
                      <Notice
                        title={chinese(+lastMonth.slice(5)) + '月连成了一个星座'}
                        action="看看"
                        open={() => openReport(lastMonth)}
                        dismiss={() => remember('report', lastMonth)}
                      />
                    )
                  )}
                  {!rows.length && (
                    <p class="mini-tip">点选项目填金额，固定金额可在「管理」中设置。</p>
                  )}
                </section>
                <Journal
                  rows={rows}
                  hide={hide}
                  edit={select}
                  demo={demo}
                  theme={theme}
                  key={month + ':' + state.revision}
                />
                <section class="overview">
                  <div class="heading">
                    <h2>支出趋势</h2>
                    <button class="text" onClick={() => page('stats')}>
                      查看统计 <ArrowUpRight size={15} />
                    </button>
                  </div>
                  {total.expense ? (
                    <Plot
                      compact
                      points={points}
                      hide={hide}
                      kind="支出"
                      select={(pt) =>
                        drill({
                          name: pt.key + ' · 支出',
                          entries: rows.filter(
                            (e) => e.date.startsWith(pt.key) && e.kind === '支出',
                          ),
                        })
                      }
                    />
                  ) : (
                    <p>记录支出后，这里会显示每日趋势。</p>
                  )}
                </section>
              </div>
            </>
          )}
          {detail && (
            <Details detail={detail} close={() => drill(undefined)} edit={select} hide={hide} />
          )}
          {reminder.show && (
            <Modal title="记账时间到了" close={() => reminder.dismiss()}>
              <p>今天还有需要记下的收支吗？</p>
              <div class="actions">
                <button class="soft" onClick={() => reminder.dismiss(true)}>
                  10 分钟后
                </button>
                <button
                  class="primary"
                  onClick={() => {
                    reminder.dismiss()
                    select(blank)
                  }}
                >
                  现在记账
                </button>
              </div>
              <button class="text" onClick={() => reminder.dismiss()}>
                今天不再提醒
              </button>
            </Modal>
          )}
          {preset ? (
            <Editor
              book={state.book}
              draft={preset}
              shortcut={shortcut}
              close={() => select(undefined)}
              commit={commit}
            />
          ) : (
            shortcut && (
              <Modal title="管理快捷键" close={() => manage(false)}>
                <p>
                  填写金额后，查看本月时轻点即可记入今天，留空则每次输入。房租、话费这类到日子要付的，在日历里新增定期账单。
                </p>
                <div class="option-list">
                  {state.book.presets.map((p) => (
                    <button onClick={() => select(p)}>
                      <Badge item={p} />
                      <span>{p.note || p.category}</span>
                      <small>{p.amount ? '¥' + value(p.amount) : '自填金额'}</small>
                      <span class="edit-shortcut">编辑</span>
                      <ChevronRight size={16} />
                    </button>
                  ))}
                </div>
                <button class="primary" onClick={() => select(blank)}>
                  <Plus />
                  新建快捷键
                </button>
              </Modal>
            )
          )}
          {/* 首页上由她来说，保存提示和撤销并进对话框，不再弹两条 */}
          {speaking && (
            <Speech
              key={her.line}
              line={her.line!}
              long={her.long}
              hold={() => {
                her.hold()
                clearTimeout(timer.current)
              }}
              close={her.hush}
              edit={toast?.entry && fix}
              undo={toast?.undo && (() => void commit(toast.undo!.book, '已撤销'))}
            />
          )}
          {toast && !speaking && (
            <div class="toast" role="status">
              {toast.message}
              {toast.entry && <button onClick={fix}>修改</button>}
              {toast.undo && (
                <button onClick={() => void commit(toast.undo!.book, '已撤销')}>撤销</button>
              )}
            </div>
          )}
          {reading && (
            <MonthReport
              key={reading}
              book={state.book}
              month={reading}
              months={months}
              go={openReport}
              theme={theme}
              hide={hide}
              close={() => read(undefined)}
            />
          )}
          {framed && (
            <Share
              book={state.book}
              period={framed}
              theme={theme}
              today={today}
              close={() => frame(undefined)}
            />
          )}
          {viewing && <Picture theme={theme} close={() => view(false)} />}
          {touring && <Tour theme={theme} close={finishGuide} />}
          {plan && (
            <PlanEditor
              book={state.book}
              draft={plan}
              today={today}
              close={() => draft(undefined)}
              commit={commit}
            />
          )}
          {picking && (
            <Modal title="切换主题" close={() => pick(false)}>
              {(Object.keys(themes) as Theme[]).map((t) => (
                <button
                  key={t}
                  class="art"
                  data-theme={t}
                  aria-label={themes[t].name}
                  aria-pressed={theme === t}
                  onClick={() => dress({ theme: t })}
                >
                  <span>
                    <b aria-hidden="true" />
                    <small>{themes[t].note}</small>
                  </span>
                  {theme === t && <Check size={18} />}
                </button>
              ))}
              <div class="pair">
                <label class="toggle">
                  <input
                    type="checkbox"
                    checked={look.art}
                    onChange={(e) => dress({ art: e.currentTarget.checked })}
                  />
                  显示插画
                </label>
                {look.art && casts[theme] && (
                  <label class="toggle">
                    <input
                      type="checkbox"
                      checked={look.talk}
                      onChange={(e) => dress({ talk: e.currentTarget.checked })}
                    />
                    立绘互动
                  </label>
                )}
              </div>
              {reward && look.art && unlocked && (
                <button class="reward" onClick={openPicture}>
                  <img src={`./${theme}-unlock.webp`} alt="" />
                  <strong>连续 {unlockDays} 天的画</strong>
                  <ChevronRight size={18} />
                </button>
              )}
            </Modal>
          )}
          {data && (
            <Preferences
              reminder={reminder.r}
              hide={hide}
              bills={() => {
                settings(false)
                page('calendar')
                requestAnimationFrame(() =>
                  document.querySelector('.standing')?.scrollIntoView({ block: 'center' }),
                )
              }}
              shortcuts={() => {
                settings(false)
                manage(true)
              }}
              tellReport={told.notify}
              setTellReport={(on) => {
                note((t) => ({ ...t, notify: on }))
                preference('yl-report-notify', on ? 'on' : 'off')
              }}
              saveReminder={(r) => {
                if (reminder.save(r)) {
                  settings(false)
                  notify(r.enabled ? '提醒已保存' : '提醒已关闭')
                }
              }}
              fresh={!learned}
              learned={finishGuide}
              tour={() => {
                settings(false)
                page('home')
                guide(true)
              }}
              pristine={!demo && state.revision === 0}
              book={state.book}
              demo={demo}
              close={() => settings(false)}
              commit={commit}
            />
          )}
          {calendar !== undefined && (
            <Modal title="选择月份" close={() => showCal(undefined)}>
              <div class="heading">
                <button
                  class="icon"
                  aria-label="上一年"
                  disabled={calendar <= 1}
                  onClick={() => showCal(calendar - 1)}
                >
                  <ChevronLeft />
                </button>
                {calendar} 年
                <button
                  class="icon"
                  aria-label="下一年"
                  disabled={calendar >= 9999}
                  onClick={() => showCal(calendar + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
              <div class="months">
                {Array.from({ length: 12 }, (_, i) => {
                  const m = String(calendar).padStart(4, '0') + '-' + String(i + 1).padStart(2, '0')
                  return (
                    <button
                      aria-pressed={month === m}
                      onClick={() => {
                        change(m)
                        showCal(undefined)
                      }}
                    >
                      {i + 1}月
                    </button>
                  )
                })}
              </div>
              <button
                class="primary"
                onClick={() => {
                  change(now().slice(0, 7))
                  showCal(undefined)
                }}
              >
                回到本月
              </button>
            </Modal>
          )}
        </main>
      </div>
    </Stage.Provider>
  )
}
const root = document.getElementById('app')!
trackKeyboard()
connectNative()
if (new URLSearchParams(location.search).has('preview')) render(<Preview />, root)
else
  (demo ? Promise.resolve(example()) : loadBook())
    .then((initial) => render(<App initial={initial} />, root))
    .catch(async () => {
      try {
        const [points, raw] = await Promise.all([listPoints(), readRaw()])
        if (raw) {
          const { theme } = readLook(preference)
          paint(theme)
          render(
            <div class="root" data-theme={theme}>
              <Rescue points={points} revision={raw.revision ?? 0} />
            </div>,
            root,
          )
          return
        }
      } catch {}
      root.textContent = '无法打开本地账本，请检查浏览器存储设置，保留现有数据并重试。'
    })
