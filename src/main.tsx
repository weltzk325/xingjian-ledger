import { render } from 'preact'
import { Editor, type Commit } from './Editor'
import { useState, useRef, useMemo, useEffect, useLayoutEffect } from 'preact/hooks'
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
} from 'lucide-preact'
import { budgetState, record, summary, type Preset, type Entry } from './model'
import { listPoints, loadBook, readRaw, saveBook, now, type Snapshot } from './storage'
import { Modal, money, Badge } from './ui'
import { themes, readLook, paint, type Look, type Theme } from './theme'
import { example } from './demo'
import { Journal } from './Journal'
import { Statistics, Plot, Details } from './Stats'
import { Preferences, useReminder } from './Preferences'
import { Rescue } from './Restore'
import { useUpdate } from './update'
import { trackKeyboard } from './keyboard'
import { connectNative, native } from './native'
import { Preview } from './Preview'
import { period, trend } from './period'
import { Smartphone, ArrowUpRight } from 'lucide-preact'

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
const pens = { gpt: Sparkle, claude: Feather, gemini: PawPrint }
function App({ initial }: { initial: Snapshot }) {
  const [state, set] = useState(initial)
  const [preset, select] = useState<Preset | Entry>()
  const [shortcut, manage] = useState(false)
  const busy = useRef(false)
  const [toast, tell] = useState<{ message: string; undo?: Snapshot }>()
  const timer = useRef<number>(0)
  function notify(message: string, undo?: Snapshot) {
    clearTimeout(timer.current)
    tell({ message, undo })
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
      manage(false)
      settings(false)
      if (date && !analysis) window.scrollTo(0, 0)
      notify(message, message === '已撤销' ? undefined : state)
    } catch (e) {
      alert('未保存。' + (e as Error).message)
    } finally {
      busy.current = false
    }
  }
  const blank: Preset = {
    id: '',
    amount: 0,
    category: state.book.categories[0],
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
    else select({ ...p, id: '' })
  }
  const [look, choose] = useState(() => readLook(preference))
  const { theme } = look
  useLayoutEffect(() => paint(theme), [theme])
  function dress(next: Partial<Look>) {
    const value = { ...look, ...next }
    choose(value)
    preference('yl-theme', value.theme)
    preference('yl-art', value.art ? 'on' : 'off')
  }
  const update = useUpdate()
  const [picking, pick] = useState(false)
  const [data, settings] = useState(false)
  const [analysis, stats] = useState(false)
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
  const reminder = useReminder(
    demo,
    !!(preset || shortcut || data || detail || picking || calendar !== undefined),
  )
  function toggle() {
    if (!demo) preference('yl-hide', hide ? '0' : '1')
    mask(!hide)
  }
  function page(toStats: boolean) {
    stats(toStats)
    window.scrollTo(0, 0)
  }
  // 安卓返回键在统计页回到账单页
  useEffect(() => {
    if (!analysis) return
    const back = (e: Event) => {
      e.preventDefault()
      page(false)
    }
    window.addEventListener('xj-back', back)
    return () => window.removeEventListener('xj-back', back)
  }, [analysis])
  const Pen = pens[theme]
  const add = (
    <button class="primary new" onClick={() => select(blank)}>
      <Pen size={18} />
      记一笔
    </button>
  )
  const history = month !== now().slice(0, 7)
  const budget = history ? undefined : budgetState(state.book.budget, total.expense)
  const points = trend(rows, period(month + '-01', '月'), '支出')
  const inPreview = window.self !== window.top
  return (
    <div class={'root' + (look.art ? '' : ' plain')} data-theme={theme}>
      <div class="world" aria-hidden="true" data-page={analysis ? 'stats' : 'home'}>
        <i class="home" />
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
            <button aria-current={!analysis ? 'page' : undefined} onClick={() => page(false)}>
              <BookOpen />
              账单
            </button>
            {add}
            <button aria-current={analysis ? 'page' : undefined} onClick={() => page(true)}>
              <ChartColumn />
              统计
            </button>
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
            <button class="settings" aria-label="数据与设置" onClick={() => settings(true)}>
              <Settings />
              设置
            </button>
            {add}
          </div>
        </div>
      </header>
      <main class="wrap">
        {update && (
          <button class="soft update" onClick={update}>
            新版本已就绪，点此更新
          </button>
        )}
        {analysis ? (
          <Statistics
            key={today}
            entries={state.book.entries}
            month={month}
            hide={hide}
            toggle={toggle}
            edit={select}
          />
        ) : (
          <>
            <section class="hero" aria-label="月度收支">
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
                    {history ? '当月' : '本月'}支出{hide ? <EyeOff size={16} /> : <Eye size={16} />}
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
                  <button class="text" onClick={() => page(true)}>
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
                        entries: rows.filter((e) => e.date.startsWith(pt.key) && e.kind === '支出'),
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
              <p>填写金额后，查看本月时轻点即可记入今天。留空则每次输入金额。</p>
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
        {toast && (
          <div class="toast" role="status">
            {toast.message}
            {toast.undo && (
              <button onClick={() => void commit(toast.undo!.book, '已撤销')}>撤销</button>
            )}
          </div>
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
            <label class="toggle">
              <input
                type="checkbox"
                checked={look.art}
                onChange={(e) => dress({ art: e.currentTarget.checked })}
              />
              显示插画
            </label>
          </Modal>
        )}
        {data && (
          <Preferences
            reminder={reminder.r}
            hide={hide}
            shortcuts={() => {
              settings(false)
              manage(true)
            }}
            saveReminder={(r) => {
              if (reminder.save(r)) {
                settings(false)
                notify(r.enabled ? '提醒已保存' : '提醒已关闭')
              }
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
