import type { RefObject } from 'preact'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Check, ChevronLeft, ChevronRight, Plus, RotateCcw } from 'lucide-preact'
import type { Book, Entry, Plan } from './model'
import { almanac, cycleText, monthly, nameOf, type Bill } from './plans'
import { Badge, money } from './ui'
import { Chibi, type Handle, type Perch } from './Chibi'
import { chibis } from './chibis'
import { Field, refract, type Cloth } from './field'
import { Nebula, type Sky } from './Nebula'
import { Peel } from './peel'
import { PlanReminder } from './Plans'
import { Ball, Dial, Toys, type Toy } from './Props'
import { animate, calm, Flick, Spring } from './spring'
import type { Theme } from './theme'
import { Yarn } from './yarn'

const index = (day: string) => +day.slice(0, 4) * 12 + +day.slice(5, 7) - 1
const monthOf = (n: number) =>
  String(Math.floor(n / 12)).padStart(4, '0') + '-' + String((n % 12) + 1).padStart(2, '0')
const weekday = (day: string) => '周' + '日一二三四五六'[new Date(day + 'T00:00Z').getUTCDay()]
/** 格子区的高度固定，五周六周都一样，换月时下面不跳。 */
const tall = 290
/** 镜片里最外圈日期的中心离镜心多远，占格子区宽度。 */
const reach = 0.468
/** 第 n 格在哪，用格子区的百分比表示。GPT 的日历是一面圆镜，格子顺着镜片弯过去。 */
function spot(n: number, rows: number, round: boolean) {
  const [col, row] = [n % 7, Math.floor(n / 7)]
  if (!round) return { x: ((col + 0.5) / 7) * 100, y: ((row + 0.5) / rows) * 100, u: 0, v: 0 }
  const u = ((col + 0.5) / 7) * 2 - 1
  const v = -0.8 + ((row + 0.5) / rows) * 1.74
  const at = refract(u, v)
  return { x: 50 + at.x * reach * 100, y: 50 + at.y * reach * 100, u, v }
}
const states = { paid: '已付', late: '过期没付', wait: '待付', skip: '本次跳过' }

/** 金额滚过去，不是一下子变。 */
function Rolling({ value }: { value: number }) {
  const [shown, show] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    if (calm() || from.current === value) {
      from.current = value
      show(value)
      return
    }
    const s = new Spring(0, 90, 17)
    s.to = 1
    const start = from.current
    from.current = value
    return animate((dt) => {
      const moving = s.step(dt)
      show(moving ? Math.max(0, Math.round(start + (value - start) * Math.min(1, s.x))) : value)
      return moving
    })
  }, [value])
  return <>{money(shown)}</>
}

/** 当月的账单连成星座：总是接上离得最近的那颗，线短，也不会交叉。两头都付了，这一段就亮。 */
function Constellation({
  bills,
  lead,
  rows,
  round,
}: {
  bills: Bill[]
  lead: number
  rows: number
  round: boolean
}) {
  const [w, h] = round ? [316, 316] : [354, tall]
  const spots = [...new Set(bills.map((b) => b.due))].map((due) => {
    const at = spot(lead + +due.slice(8) - 1, rows, round)
    return {
      due,
      x: (at.x / 100) * w,
      y: (at.y / 100) * h + 7,
      lit: bills.every((b) => b.due !== due || b.state === 'paid'),
    }
  })
  type Spot = (typeof spots)[number]
  const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y)
  const links: [Spot, Spot][] = []
  const joined = spots.slice(0, 1)
  const rest = spots.slice(1)
  while (rest.length) {
    let best: [Spot, Spot] = [joined[0], rest[0]]
    for (const a of joined) for (const b of rest) if (far(a, b) < far(...best)) best = [a, b]
    links.push(best)
    joined.push(best[1])
    rest.splice(rest.indexOf(best[1]), 1)
  }
  return (
    <svg class="links" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      {links.map(([a, b]) => {
        // 两头让开图标；从上面接下来的，还要让开日期数字
        const [top, foot] = a.y <= b.y ? [a, b] : [b, a]
        const length = far(a, b)
        const [ux, uy] = [(foot.x - top.x) / length, (foot.y - top.y) / length]
        const from = round ? 11 : 18
        const to = Math.min(length - from - 2, from + 14 * uy)
        return (
          <line
            key={[a.due, b.due].sort().join()}
            class={a.lit && b.lit ? 'lit' : ''}
            x1={top.x + ux * from}
            y1={top.y + uy * from}
            x2={foot.x - ux * to}
            y2={foot.y - uy * to}
          />
        )
      })}
    </svg>
  )
}

export function Calendar({
  book,
  today,
  hide,
  theme,
  live,
  edit,
  pay,
  skip,
  plan,
  day = today,
}: {
  book: Book
  today: string
  hide: boolean
  theme: Theme
  /** 显示插画与互动。 */
  live: boolean
  edit: (e: Entry) => void
  pay: (b: Bill) => void
  skip: (b: Bill, back: boolean) => void
  /** 新增或修改定期账单，空着编号就是新增。 */
  plan: (draft: Partial<Plan>) => void
  /** 打开时停在哪天。 */
  day?: string
}) {
  const [at, turnTo] = useState(() => index(day))
  const month = monthOf(at)
  const [chosen, choose] = useState<string | undefined>(day)
  const [telling, tell] = useState(false)
  const page = useMemo(() => almanac(book, month, today), [book, month, today])
  const plans = useMemo(
    () => (book.plans ?? []).filter((p) => !p.end || p.end >= today),
    [book, today],
  )
  const picked = page.days.find((d) => d.key === chosen)
  /** 纸掀到一半时，底下那页是哪个月。平时和正在看的是同一页。 */
  const [beneath, reveal] = useState<number | undefined>(undefined)
  const sheet = useMemo(
    () => (beneath === undefined ? page : almanac(book, monthOf(beneath), today)),
    [page, beneath],
  )
  const rows = Math.ceil((sheet.lead + sheet.days.length) / 7)
  const most = Math.max(1, ...sheet.days.map((d) => d.spent))
  const value = (n: number) => (hide ? '••••' : money(n))
  const round = theme === 'gpt'
  const threads = theme === 'gemini'

  const box = useRef<HTMLDivElement>(null)
  const pane = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const halo = useRef<HTMLElement>(null)
  const field = useRef<Cloth | undefined>(undefined)
  const floor = useRef<HTMLDivElement>(null)
  const desk = useRef<HTMLDivElement>(null)
  const peel = useRef<Peel | undefined>(undefined)
  const rolling = useRef<(() => void) | undefined>(undefined)
  const toy = useRef<Toy>(null)
  /** 正拨着毛线球。 */
  const nudging = useRef(false)
  const her = useRef<Handle>(null)
  const sky: RefObject<Sky> = useRef({ pos: at, blur: 0, x: 0, y: 0, on: 0 })
  const aim = useRef<number | undefined>(undefined)
  const entering = useRef<number>(0)

  useLayoutEffect(() => {
    const f = threads
      ? new Yarn(grid.current!, halo.current!)
      : new Field(grid.current!, halo.current!, 13, round ? reach : 0)
    field.current = f
    f.measure()
    f.enter(1, 'pop')
    const watch = new ResizeObserver(() => {
      f.measure()
      const n = page.days.findIndex((d) => d.key === chosen)
      f.focus(n < 0 ? undefined : n)
    })
    watch.observe(grid.current!)
    return () => {
      watch.disconnect()
      f.dispose()
    }
  }, [theme])
  useLayoutEffect(() => {
    const f = field.current!
    f.measure()
    if (entering.current)
      f.enter(entering.current, { gpt: 'slide', claude: 'pop', gemini: 'drop' }[theme] as 'slide')
    entering.current = 0
  }, [sheet.days[0].key])
  useLayoutEffect(() => {
    const n = sheet.days.findIndex((d) => d.key === chosen)
    field.current!.focus(n < 0 ? undefined : n)
  }, [chosen, sheet])

  /* —— 换月 —— */
  /** 转到第几个月，带小数。镜筒、星云都跟着它走。 */
  const wheel = useRef(new Spring(at, 95, 14))
  const ring = useRef<HTMLDivElement>(null)
  /** 眼下是哪个月。一帧里可能连着换几次，不能等重绘。 */
  const now = useRef(at)
  const limit = (n: number) => Math.max(12, Math.min(9998 * 12, Math.round(n)))
  /** 离正对着的月份越远越虚，停下来重新对上焦。 */
  function show() {
    const { x, v } = wheel.current
    const off = Math.min(1, Math.abs(x - now.current) * 2)
    const amount = calm() ? 0 : Math.min(1, off * 0.9 + Math.min(0.4, Math.abs(v) * 0.04))
    sky.current!.pos = x
    if (threads) {
      // 十二月再往后，球从右头滚回左头
      const m = ((x % 12) + 12) % 12
      const at = (m <= 11 ? m : 11 * (12 - m)) / 11
      floor.current!.style.setProperty('--at', at.toFixed(4))
      floor.current!.style.setProperty('--roll', (at * 1500).toFixed(1) + 'deg')
    }
    if (!round) return
    sky.current!.blur = amount > 0.03 ? amount : 0
    ring.current!.style.transform = `rotate(${(-(x % 12) * 30).toFixed(2)}deg)`
    grid.current!.style.filter = amount > 0.03 ? `blur(${(amount * 4.5).toFixed(2)}px)` : ''
  }
  useLayoutEffect(show, [theme])
  /** 滚到要去的那个月。passing 时一路经过的月份都露一面。 */
  function roll(passing = false) {
    rolling.current?.()
    const w = wheel.current
    const arrive = () => {
      w.set(w.to)
      if (w.x !== now.current) go(w.x)
      show()
    }
    if (calm()) return arrive()
    rolling.current = animate((dt) => {
      const moving = w.step(dt)
      if (!moving) arrive()
      else {
        const n = limit(w.x)
        if (passing && n !== now.current) go(n)
        show()
      }
      return moving
    })
  }
  useEffect(() => () => rolling.current?.(), [])
  function go(next: number) {
    const side = next > now.current ? 1 : -1
    now.current = next
    entering.current = theme === 'claude' ? 0 : side
    turnTo(next)
    reveal(undefined)
    // 撕的那一下，底下的便签跟着抖，螃蟹脚下一空
    if (theme === 'claude') {
      field.current!.ripple(side > 0 ? 6 : 0, 1.3)
      her.current?.startle()
    }
    choose(next === index(today) ? today : undefined)
    her.current?.push(-side * 60)
    navigator.vibrate?.(8)
  }
  function pick(n: number) {
    const next = limit(n)
    if (next === now.current) return
    if (theme === 'claude' && !calm()) lift(next > now.current ? 1 : -1).finish(true, () => {})
    go(next)
    const w = wheel.current
    // 隔得远时走近的那一边，不绕好几圈
    w.x = next - ((((next - w.x) % 12) + 18) % 12) + 6
    w.to = next
    roll()
  }
  /** 手指拨着镜筒外的刻度环。 */
  function spin(by: number) {
    rolling.current?.()
    const w = wheel.current
    w.set(w.x + by)
    const n = limit(w.x)
    if (n !== now.current) go(n)
    show()
    if (round) {
      // 环往反方向转，沿口上走过的像素
      const along = (-by * Math.PI * pane.current!.offsetWidth) / 12
      her.current?.ride(along, along * 60)
    }
  }
  /** 松手后顺着惯性再滑几格，咔哒停住。 */
  function coast(speed: number) {
    const w = wheel.current
    w.to = limit(w.x + Math.max(-5, Math.min(5, speed * 0.16)))
    w.v = Math.max(-14, Math.min(14, speed))
    roll(true)
  }
  /** Claude：把眼前这页抄一份盖在上面，从下角掀起来，底下换成要去的那个月。 */
  function lift(side: number) {
    const copy = pane.current!.cloneNode(true) as HTMLElement
    for (const el of copy.querySelectorAll('.tape, .corner, .desk')) el.remove()
    copy.classList.add('leaf')
    copy.style.transform = ''
    return new Peel(desk.current!, copy, side)
  }

  /* —— 手指：点一下选中，横着划换月，按住再移动是一天天看 —— */
  /** 视口里的一点落在第几天。 */
  function under(x: number, y: number) {
    const r = grid.current!.getBoundingClientRect()
    if (x < r.left || x >= r.right || y < r.top || y >= r.bottom) return
    const [px, py] = [((x - r.left) / r.width) * 100, ((y - r.top) / r.height) * 100]
    if (round) {
      // 格子是弯的，找最近的一格
      let [best, near] = [undefined as number | undefined, 9.5]
      page.days.forEach((_, i) => {
        const at = spot(page.lead + i, rows, true)
        const far = Math.hypot(at.x - px, at.y - py)
        if (far < near) [best, near] = [i, far]
      })
      return best
    }
    const day = Math.floor((py / 100) * rows) * 7 + Math.floor((px / 100) * 7) - page.lead
    return page.days[day] ? day : undefined
  }
  type Touch = { x: number; y: number; id: number; mode: '' | 'swipe' | 'lens'; wait: number }
  const touch = useRef<Touch | undefined>(undefined)
  const flick = useRef(new Flick())
  const latest = useRef({ page, at, chosen })
  latest.current = { page, at, chosen }
  function select(n: number, power = 1) {
    const day = page.days[n]
    if (!day) return
    choose(day.key)
    field.current!.ripple(n, power)
  }
  function down(e: PointerEvent) {
    if (e.button) return
    const n = under(e.clientX, e.clientY)
    if (n !== undefined) field.current!.press(n)
    flick.current = new Flick()
    flick.current.add(e)
    Object.assign(sky.current!, { x: e.clientX, y: e.clientY, on: 1 })
    her.current?.gaze(e.clientX, e.clientY)
    const t: Touch = { x: e.clientX, y: e.clientY, id: e.pointerId, mode: '', wait: 0 }
    t.wait = window.setTimeout(() => {
      if (touch.current !== t || t.mode) return
      t.mode = 'lens'
      grid.current!.setPointerCapture(t.id)
      navigator.vibrate?.(8)
      see(t.x, t.y)
    }, 190)
    touch.current = t
  }
  function see(x: number, y: number) {
    const r = grid.current!.getBoundingClientRect()
    field.current!.look(x - r.left, y - r.top)
    const n = under(x, y)
    const day = n === undefined ? undefined : latest.current.page.days[n]
    if (day && day.key !== latest.current.chosen) {
      choose(day.key)
      navigator.vibrate?.(4)
    }
  }
  function move(e: PointerEvent) {
    const t = touch.current
    if (!t || e.pointerId !== t.id) return
    flick.current.add(e)
    Object.assign(sky.current!, { x: e.clientX, y: e.clientY })
    her.current?.gaze(e.clientX, e.clientY)
    const by = e.clientX - t.x
    if (!t.mode && Math.abs(by) > 9 && Math.abs(by) > Math.abs(e.clientY - t.y)) {
      t.mode = 'swipe'
      clearTimeout(t.wait)
      rolling.current?.()
      grid.current!.setPointerCapture(t.id)
      if (theme === 'claude' && !calm()) {
        field.current!.release()
        peel.current = lift(-Math.sign(by))
        reveal(limit(now.current - Math.sign(by)))
      }
    }
    if (t.mode === 'lens') see(e.clientX, e.clientY)
    if (t.mode === 'swipe') {
      const r = grid.current!.getBoundingClientRect()
      if (theme === 'claude') peel.current?.drag(by, e.clientY - t.y)
      else field.current!.pull(t.x - r.left, by)
      wheel.current.set(now.current - (by / r.width) * 0.62)
      show()
    }
  }
  function up(e: PointerEvent) {
    const t = touch.current
    if (!t || e.pointerId !== t.id) return
    clearTimeout(t.wait)
    touch.current = undefined
    sky.current!.on = 0
    her.current?.gaze()
    field.current!.release()
    const by = e.clientX - t.x
    if (t.mode === 'swipe') {
      const v = flick.current.speed(e.timeStamp).x
      const far = e.type === 'pointerup' && (Math.abs(by) > 86 || Math.abs(v) > 460) && v * by >= 0
      const page = peel.current
      peel.current = undefined
      if (page) {
        if (far) go(limit(now.current - Math.sign(by)))
        page.finish(far, () => far || reveal(undefined))
      } else if (far) pick(now.current - Math.sign(by))
      if (!far || page) {
        wheel.current.to = now.current
        roll()
      }
    } else if (t.mode === 'lens') {
      const n = under(e.clientX, e.clientY)
      if (n !== undefined) field.current!.ripple(n, 0.8)
    } else if (e.type === 'pointercancel') {
      const n = under(t.x, t.y)
      if (n !== undefined) field.current!.ripple(n, 0.2)
    }
  }
  /* —— 小兽 —— */
  function hover(x: number, y: number, on: boolean): Perch | undefined {
    const n = under(x, y)
    if (on) {
      const r = grid.current!.getBoundingClientRect()
      if (n === undefined) field.current!.release()
      else field.current!.look(x - r.left, y - r.top)
    } else field.current!.release()
    aim.current = n
    Object.assign(sky.current!, { x, y, on: on ? 1 : 0 })
    if (n === undefined) return
    if (threads) return perch(page.lead + n)
    const cell = grid.current!.querySelectorAll('.cell')[n].getBoundingClientRect()
    const out = box.current!.getBoundingClientRect()
    const at = { x: cell.left + cell.width / 2 - out.left, y: cell.top - out.top + 6 }
    return { at: () => at }
  }
  /** 毛线上的第 n 格，猫站上去线会沉一点。 */
  function perch(n: number): Perch {
    const [row, col] = [Math.floor(n / 7), n % 7]
    const yarn = () => field.current as Yarn
    return {
      at() {
        const p = yarn().spot(row, col)
        const [a, b] = [pane.current!, grid.current!]
        return { x: a.offsetLeft + b.offsetLeft + p.x, y: a.offsetTop + b.offsetTop + p.y + 1 }
      },
      land: (speed) => yarn().weigh(row, col, 1, Math.min(420, 90 + speed * 0.34)),
      leave: () => yarn().weigh(row, col, 0, -120),
    }
  }
  /** 毛线球顶上。拨着球走的时候她踩在上面。 */
  const ride: Perch = {
    at() {
      const ball = floor.current!.querySelector('.ball')!.getBoundingClientRect()
      const out = box.current!.getBoundingClientRect()
      return { x: ball.left + ball.width / 2 - out.left, y: ball.top - out.top + 2 }
    },
    land: () => {},
    busy: () => nudging.current,
  }
  /** 小兽撞上框：整扇窗往那边让一下再弹回来。 */
  function bump(x: number, y: number, power: number) {
    const el = pane.current!
    if (calm()) return
    const [dx, dy] = [
      x - el.offsetLeft - el.offsetWidth / 2,
      y - el.offsetTop - el.offsetHeight / 2,
    ]
    const far = Math.hypot(dx, dy) || 1
    const at = (k: number) =>
      `${((dx / far) * k * power).toFixed(1)}px ${((dy / far) * k * power).toFixed(1)}px`
    el.animate(
      [
        { translate: '0px 0px' },
        { translate: at(7), offset: 0.16 },
        { translate: at(-4), offset: 0.42 },
        { translate: at(1.5), offset: 0.7 },
        { translate: '0px 0px' },
      ],
      { duration: 420, easing: 'ease-out' },
    )
    const days = field.current!
    days.ripple(Math.max(0, Math.min(sheet.days.length - 1, 15 + Math.round(dx / 50))), power * 0.7)
    navigator.vibrate?.(14)
  }
  /** 格子区在外层里的位置。 */
  const corner = () => [
    pane.current!.offsetLeft + grid.current!.offsetLeft,
    pane.current!.offsetTop + grid.current!.offsetTop,
  ]
  /** 猫往下掉时踩到哪根毛线。 */
  function bounce(x: number, from: number, to: number, speed: number) {
    const [left, top] = corner()
    const yarn = field.current as Yarn
    const col = Math.max(0, Math.min(6, Math.floor(((x - left) / grid.current!.clientWidth) * 7)))
    for (let row = 0; row < rows; row++) {
      const y = yarn.spot(row, col).y + top
      if (from < y && to >= y) {
        yarn.weigh(row, col, 0, Math.min(520, speed * 0.42))
        return speed < 1500
      }
    }
    return false
  }
  /** 日历里离这一点最近的线。在日历上面时为空。 */
  function near(at: { x: number; y: number }) {
    const [left, top] = corner()
    const { clientWidth: w, clientHeight: h } = grid.current!
    if (at.y < top - 8) return
    if (threads) {
      const row = Math.max(0, Math.min(rows - 1, Math.round(((at.y - top - 19) / h) * rows)))
      const col = Math.max(0, Math.min(6, Math.floor(((at.x - left) / w) * 7)))
      return perch(row * 7 + col)
    }
    // 站在离它最近的那天头上
    let best = { x: 0, y: 0 }
    let far = Infinity
    for (let n = 0; n < rows * 7; n++) {
      const s = spot(n, rows, round)
      const p = { x: left + (s.x / 100) * w, y: top + (s.y / 100) * h - (round ? 14 : 20) }
      const d = Math.hypot(p.x - at.x, p.y - at.y)
      if (d < far) [best, far] = [p, d]
    }
    return { at: () => best, land: () => {}, leave: () => {} }
  }
  /** 从窗沿跳下来，在线上随便走几步。 */
  function route() {
    let n = 3 + Math.floor(Math.random() * 4)
    const stops = [perch(n)]
    for (let left = 1 + Math.floor(Math.random() * 3); left > 0; left--) {
      const col = Math.max(0, Math.min(6, (n % 7) + (Math.random() < 0.5 ? -1 : 1)))
      const row = Math.min(rows - 1, Math.floor(n / 7) + Math.round(Math.random()))
      n = row * 7 + col
      stops.push(perch(n))
    }
    return stops
  }
  /** 她落在某天，砸出一圈波，先把事说清。 */
  function drop() {
    const day = aim.current === undefined ? undefined : page.days[aim.current]
    if (!day) return ''
    select(aim.current!, 1.7)
    const say = chibis[theme]
    const open = day.bills.filter((b) => b.state === 'wait' || b.state === 'late')
    const line =
      open.length > 1
        ? say.bills
        : open.length
          ? say.bill
          : day.bills.some((b) => b.state === 'paid')
            ? say.paid
            : day.spent && !hide
              ? say.spent
              : say.none
    const bill = open[0] ?? day.bills.find((b) => b.state === 'paid')
    const sum = open.length ? (bill?.plan.amount ?? 0) : day.spent
    return line
      .replace('{d}', String(+day.key.slice(8)))
      .replace('{n}', String(open.length))
      .replace('{name}', bill ? nameOf(bill.plan) : '')
      .replace(' {amount}', hide || !sum ? '' : ' ' + money(sum).replace('.00', ''))
  }
  // 付清一笔：她蹦起来，那一格荡开一圈
  const was = useRef<{ month: string; paid: Set<string>; ready?: boolean }>({
    month,
    paid: new Set(),
  })
  useEffect(() => {
    const paid = new Set(page.bills.filter((b) => b.state === 'paid').map((b) => b.plan.id + b.due))
    const old = was.current
    was.current = { month, paid, ready: true }
    if (!old.ready || old.month !== month) return
    const fresh = page.bills.find(
      (b) => paid.has(b.plan.id + b.due) && !old.paid.has(b.plan.id + b.due),
    )
    if (!fresh) return
    her.current?.cheer()
    field.current!.ripple(+fresh.due.slice(8) - 1, 1.5)
  }, [page])

  function card(b: Bill, i: number) {
    const name = nameOf(b.plan)
    const open = b.state === 'wait' || b.state === 'late'
    return (
      <div class={'due ' + b.state} key={b.plan.id + b.due} style={{ '--i': i }}>
        <Badge item={b.plan} />
        <div>
          <strong>{name}</strong>
          <small>
            {picked ? cycleText(b.plan) : `${+b.due.slice(8)} 日 ${weekday(b.due)}`} ·{' '}
            {states[b.state]}
          </small>
        </div>
        <b class={b.plan.kind === '收入' ? 'positive' : ''}>
          {b.plan.amount || b.entry ? value(b.entry?.amount ?? b.plan.amount) : '待填'}
        </b>
        {open && (
          <>
            <button class="text" aria-label={'跳过' + name} onClick={() => skip(b, false)}>
              跳过
            </button>
            <button class="soft" aria-label={'记入' + name} onClick={() => pay(b)}>
              记入
            </button>
          </>
        )}
        {b.state === 'paid' && <Check class="done" size={19} />}
        {b.state === 'skip' && (
          <button class="text" aria-label={'恢复' + name} onClick={() => skip(b, true)}>
            恢复
          </button>
        )}
      </div>
    )
  }
  const fixed = monthly(plans, '支出')
  const due = picked ? picked.bills : page.bills
  return (
    <div class="almanac" ref={box}>
      <div class="crown">
        <h2>
          {+month.slice(5)} 月
          {month.slice(0, 4) !== today.slice(0, 4) && <small>{month.slice(0, 4)}</small>}
          <button class="icon" aria-label="上个月" onClick={() => pick(now.current - 1)}>
            <ChevronLeft />
          </button>
          <button class="icon" aria-label="下个月" onClick={() => pick(now.current + 1)}>
            <ChevronRight />
          </button>
          <button
            class="icon"
            aria-label="新增定期账单"
            title="新增定期账单"
            onClick={() => plan({ start: chosen ?? today })}
          >
            <Plus />
          </button>
          {at !== index(today) && (
            <button class="text" onClick={() => pick(index(today))}>
              <RotateCcw size={13} />
              本月
            </button>
          )}
        </h2>
        <p>
          {page.open ? (
            page.left ? (
              <>
                <b>¥ {hide ? '••••' : <Rolling value={page.left} />}</b>
                <small>{page.open} 笔没付</small>
              </>
            ) : (
              `${page.open} 笔没付，金额待填`
            )
          ) : page.bills.length ? (
            '都付清了'
          ) : (
            <button class="text" onClick={() => plan({ start: chosen ?? today })}>
              <Plus size={15} />
              记下房租、话费、会员
            </button>
          )}
        </p>
      </div>
      <div class={'pane' + (round ? ' scope' : '')} ref={pane}>
        {round && (
          <Dial ring={ring} turn={spin} letGo={coast} jump={(n) => pick(now.current + n)} />
        )}
        {live && round && <Nebula sky={sky} />}
        {live && theme === 'gemini' && (
          <>
            <i class="ear left" />
            <i class="ear right" />
          </>
        )}
        {theme === 'claude' && (
          <>
            <div class="desk" ref={desk} aria-hidden="true" />
            <i class="tape left" />
            <i class="tape right" />
            <i class="corner" onClick={() => pick(now.current + 1)} />
          </>
        )}
        <div class="weekdays" aria-hidden="true">
          {[...'一二三四五六日'].map((d, i) => {
            const at = refract(((i + 0.5) / 7) * 2 - 1, -0.955)
            return (
              <span
                key={d}
                style={
                  round
                    ? { left: 50 + at.x * reach * 100 + '%', top: 50 + at.y * reach * 100 + '%' }
                    : {}
                }
              >
                {d}
              </span>
            )
          })}
        </div>
        <div
          class="days"
          ref={grid}
          style={
            round
              ? {}
              : { height: (threads ? 316 : tall) + 'px', gridTemplateRows: `repeat(${rows}, 1fr)` }
          }
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          {threads && (
            <svg class="yarn" aria-hidden="true">
              {Array.from({ length: rows }, (_, i) => (
                <g key={i}>
                  <path />
                  <path />
                  <path />
                </g>
              ))}
            </svg>
          )}
          {round && (
            <Constellation bills={sheet.bills} lead={sheet.lead} rows={rows} round={round} />
          )}
          <i class="halo" ref={halo} />
          {sheet.days.map((d, i) => {
            const [bill] = d.bills
            const at = spot(sheet.lead + i, rows, round)
            const size = d.spent ? 7 + 11 * Math.sqrt(d.spent / most) : 0
            const state = d.bills.some((b) => b.state === 'late')
              ? 'late'
              : d.bills.some((b) => b.state === 'wait')
                ? 'wait'
                : (bill?.state ?? '')
            return (
              <button
                key={i}
                data-day={d.key}
                class={[
                  'cell',
                  d.key === today && 'today',
                  d.key > today && !bill && 'ahead',
                  bill && 'has ' + state,
                ]
                  .filter(Boolean)
                  .join(' ')}
                data-u={at.u}
                data-v={at.v}
                style={
                  round
                    ? { left: at.x + '%', top: at.y + '%' }
                    : { gridColumnStart: i ? undefined : sheet.lead + 1 }
                }
                aria-pressed={d.key === chosen}
                aria-label={[
                  `${+d.key.slice(5, 7)} 月 ${i + 1} 日`,
                  d.key === today && '今天',
                  d.spent && !hide && '支出 ' + money(d.spent),
                  ...d.bills.map((b) => nameOf(b.plan) + states[b.state]),
                ]
                  .filter(Boolean)
                  .join('，')}
                onClick={() => {
                  select(i)
                  if (threads && bill) her.current?.visit([perch(sheet.lead + i)], 620)
                }}
              >
                <span class="body">
                  <span>{i + 1}</span>
                  {theme === 'claude' &&
                    bill &&
                    !hide &&
                    !!(bill.entry?.amount ?? bill.plan.amount) && (
                      <small aria-hidden="true">
                        {Math.round((bill.entry?.amount ?? bill.plan.amount) / 100)}
                      </small>
                    )}
                  {bill ? (
                    <i
                      class={'mark hue' + (bill.plan.id.charCodeAt(bill.plan.id.length - 1) % 4)}
                      style={{ '--tilt': ((i * 37) % 9) - 4 + 'deg' }}
                    >
                      <Badge item={bill.plan} />
                      {d.bills.length > 1 && <em>{d.bills.length}</em>}
                    </i>
                  ) : (
                    <i
                      class={d.spent ? 'star' : d.income ? 'star in' : 'dot'}
                      style={d.spent ? { width: size + 'px', height: size + 'px' } : undefined}
                    />
                  )}
                </span>
              </button>
            )
          })}
        </div>
        {threads && (
          <Ball
            floor={floor}
            turn={spin}
            letGo={coast}
            jump={(n) => pick(now.current - (((now.current % 12) + 12) % 12) + n)}
            hold={(on) => {
              nudging.current = on
              if (on) her.current?.visit([ride], 500)
            }}
          />
        )}
      </div>
      {live && (
        <Toys key={theme} theme={theme} toy={toy} lure={(x, y) => her.current?.lure(x, y)} />
      )}
      {live && (
        <Chibi
          theme={theme}
          layer={box}
          handle={her}
          ledge={round ? 0 : threads ? 84 : 66}
          route={threads ? route : undefined}
          toy={() => (toy.current ? { at: toy.current.at(), hit: toy.current.hit } : undefined)}
          seat={(shift) => {
            const { offsetLeft: left, offsetTop: top, offsetWidth: w } = pane.current!
            if (!round) return { x: left + w * 0.8 + shift, y: top + 1 }
            // 圆镜上沿是弧的，站在右上三十度，挪动也沿着弧走
            const turn = Math.PI / 6 + shift / (w / 2)
            return {
              x: left + (w / 2) * (1 + Math.sin(turn)),
              y: top + (w / 2) * (1 - Math.cos(turn)),
            }
          }}
          frame={() => {
            const { offsetLeft: left, offsetTop: top, offsetWidth, offsetHeight } = pane.current!
            return {
              left,
              top,
              right: left + offsetWidth,
              bottom: top + offsetHeight,
              // 圆镜里面撞的是刻度环的内沿
              round: round ? 0.854 : 0,
            }
          }}
          bump={bump}
          bounce={threads ? bounce : undefined}
          near={near}
          hover={hover}
          drop={drop}
        />
      )}
      <section class="agenda" key={chosen ?? month}>
        <div class="heading">
          <h3>
            {picked
              ? `${+picked.key.slice(8)} 日 ${weekday(picked.key)}${picked.key === today ? ' · 今天' : ''}`
              : '这个月要付的'}
          </h3>
          {picked && !hide && (
            <small>
              {!!picked.income && '收 ' + money(picked.income) + '　'}
              {!!picked.spent && '支 ' + money(picked.spent)}
            </small>
          )}
        </div>
        {due.map(card)}
        {picked?.entries
          .filter((e) => !picked.bills.some((b) => b.entry === e))
          .map((e, i) => (
            <button
              class="row"
              key={e.id}
              onClick={() => edit(e)}
              style={{ '--i': i + due.length }}
            >
              <Badge item={e} />
              <div>
                <strong>{e.note || e.category}</strong>
                <small>{e.date.slice(11)}</small>
              </div>
              <b class={e.kind === '收入' ? 'positive' : ''}>
                {hide ? '••••' : (e.kind === '支出' ? '−' : '+') + money(e.amount)}
              </b>
            </button>
          ))}
        {picked && !picked.bills.length && !picked.entries.length && (
          <p class="quiet">{picked.key > today ? '还没到，也没有要付的。' : '这天没有记账。'}</p>
        )}
        {picked && (
          <button class="text more" onClick={() => plan({ start: picked.key })}>
            <Plus size={15} />
            {+picked.key.slice(8)} 号有要定期付的
          </button>
        )}
      </section>
      <section class="standing">
        <div class="heading">
          <h3>定期账单</h3>
          <button class="text" onClick={() => plan({ start: chosen ?? today })}>
            <Plus size={15} />
            新增
          </button>
        </div>
        {plans.map((p) => (
          <button class="due" key={p.id} onClick={() => plan(p)}>
            <Badge item={p} />
            <div>
              <strong>{nameOf(p)}</strong>
              <small>
                {cycleText(p)}
                {p.auto && ' · 自动记入'}
              </small>
            </div>
            <b class={p.kind === '收入' ? 'positive' : ''}>
              {p.amount ? value(p.amount) : '每次填'}
            </b>
            <ChevronRight size={16} />
          </button>
        ))}
        {plans.length ? (
          <div class="heading">
            <small>
              {!hide && !!fixed && `每月约 ${money(fixed)}，一年约 ${money(fixed * 12)}`}
            </small>
            <button class="text" onClick={() => tell(true)}>
              到期提醒
              <ChevronRight size={15} />
            </button>
          </div>
        ) : (
          <p class="quiet">房租、话费、会员，记在这里，到日子会在日历上亮起来。</p>
        )}
      </section>
      {telling && <PlanReminder plans={plans} close={() => tell(false)} />}
    </div>
  )
}
