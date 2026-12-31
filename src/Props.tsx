import type { RefObject } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { animate, calm, Flick, onscreen, Spring } from './spring'
import type { Theme } from './theme'
import { finger, holdable, hook, Wand } from './wand'

/**
 * 望远镜的刻度环：套在镜片外面，一圈刻着十二个月。拨着它转就换月，甩一下会顺着惯性滑几格；
 * 点哪个月就转到哪个月。
 */
export function Dial({
  ring,
  turn,
  letGo,
  jump,
}: {
  ring: RefObject<HTMLDivElement | null>
  /** 转了几个月，带小数。 */
  turn: (by: number) => void
  /** 松手时每秒转几个月。 */
  letGo: (speed: number) => void
  jump: (by: number) => void
}) {
  type Grip = { id: number; angle: number; moved: number; seen: [t: number, by: number][] }
  const grip = useRef<Grip | undefined>(undefined)
  /** 从正上方起，顺时针为正。 */
  function angle(e: PointerEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    return Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY)
  }
  function down(e: PointerEvent) {
    if (e.button || grip.current) return
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    grip.current = { id: e.pointerId, angle: angle(e), moved: 0, seen: [] }
  }
  function move(e: PointerEvent) {
    const g = grip.current
    if (g?.id !== e.pointerId) return
    const to = angle(e)
    let by = to - g.angle
    // 跨过正下方时不要倒转一整圈
    if (by > Math.PI) by -= Math.PI * 2
    if (by < -Math.PI) by += Math.PI * 2
    g.angle = to
    g.moved += Math.abs(by)
    const months = -by / (Math.PI / 6)
    g.seen.push([e.timeStamp, months])
    if (g.moved > 0.03) turn(months)
  }
  function up(e: PointerEvent) {
    const g = grip.current
    if (g?.id !== e.pointerId) return
    grip.current = undefined
    if (g.moved <= 0.03) {
      if (e.type === 'pointerup') jump(Math.round(g.angle / (Math.PI / 6)))
      return
    }
    const recent = g.seen.filter(([t]) => e.timeStamp - t < 90)
    const span = recent.length > 1 ? e.timeStamp - recent[0][0] : 0
    letGo(span ? recent.reduce((n, [, by]) => n + by, 0) / (Math.max(16, span) / 1000) : 0)
  }
  return (
    <div
      class="bezel"
      aria-hidden="true"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <div class="dial" ref={ring}>
        <svg viewBox="-185 -185 370 370">
          {Array.from({ length: 60 }, (_, i) => (
            <line
              key={i}
              y1={-160.5}
              y2={i % 5 ? -163.5 : -167}
              transform={`rotate(${i * 6 + 15})`}
            />
          ))}
          {Array.from({ length: 12 }, (_, i) => (
            <text key={i} y={-167.5} transform={`rotate(${i * 30})`}>
              {i + 1}月
            </text>
          ))}
        </svg>
      </div>
      <i class="pointer" />
    </div>
  )
}

/**
 * Gemini 的毛线球，搁在窗子底边上，滚到哪就是几月。拨着它走就换月，点数字直接滚过去。
 * 位置由日历每帧写进 --at（0 到 1）和 --roll。
 */
export function Ball({
  floor,
  turn,
  letGo,
  jump,
  hold,
}: {
  floor: RefObject<HTMLDivElement | null>
  turn: (by: number) => void
  letGo: (speed: number) => void
  /** 点了第几个月，从 0 数。 */
  jump: (month: number) => void
  hold: (on: boolean) => void
}) {
  const grip = useRef<{ id: number; x: number; from: number; moved: boolean } | undefined>(
    undefined,
  )
  const flick = useRef(new Flick())
  const step = () => floor.current!.querySelector('.track')!.clientWidth / 11
  function down(e: PointerEvent) {
    if (e.button || grip.current) return
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    grip.current = { id: e.pointerId, x: e.clientX, from: e.clientX, moved: false }
    flick.current = new Flick()
    flick.current.add(e)
  }
  function move(e: PointerEvent) {
    const g = grip.current
    if (g?.id !== e.pointerId) return
    flick.current.add(e)
    if (!g.moved && Math.abs(e.clientX - g.from) < 5) return
    if (!g.moved) hold(true)
    g.moved = true
    turn((e.clientX - g.x) / step())
    g.x = e.clientX
  }
  function up(e: PointerEvent) {
    const g = grip.current
    if (g?.id !== e.pointerId) return
    grip.current = undefined
    if (g.moved) {
      hold(false)
      letGo(flick.current.speed(e.timeStamp).x / step())
    } else if (e.type === 'pointerup') {
      const r = floor.current!.querySelector('.track')!.getBoundingClientRect()
      jump(Math.max(0, Math.min(11, Math.round((e.clientX - r.left) / step()))))
    }
  }
  return (
    <div
      class="floor"
      ref={floor}
      aria-hidden="true"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <div class="track">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} style={{ left: (i / 11) * 100 + '%' }}>
            {i + 1}
          </span>
        ))}
        <i class="strand" />
        <i class="ball" />
      </div>
    </div>
  )
}

interface Point {
  x: number
  y: number
}
/**
 * 逗她们的玩意儿，浮在头顶上。Gemini 是一金一紫互相绕着转的两颗星，拖走一颗，另一颗会被带过去；
 * Claude 是一支红铅笔，拖着会在纸上画出一道线；GPT 是一颗彗星，后面拖着星尘。
 * 手指拿的是逗猫棒和铅笔的尾巴；彗星没有柄，就在指尖前面。
 */
export interface Toy {
  /** 离手近的那颗现在在哪，视口坐标。 */
  at: () => { x: number; y: number }
  /** 被她拍了一下。 */
  hit: () => void
}
export function Toys({
  theme,
  toy,
  lure,
}: {
  theme: Theme
  toy: RefObject<Toy | null>
  /** 拖着它走到哪了，不给坐标就是松手了。 */
  lure: (x?: number, y?: number) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const line = useRef<SVGPolylineElement>(null)
  const live = useRef({ lure })
  live.current = { lure }
  useEffect(() => {
    const root = box.current!
    const stars = [...root.querySelectorAll('i')].map((el, i) => ({
      el: el as HTMLElement,
      i,
      x: new Spring(0, 130, 7),
      y: new Spring(0, 130, 7),
    }))
    type Star = (typeof stars)[number]
    const layer = root.offsetParent as HTMLElement
    const wand = holdable(theme) ? new Wand(layer, theme) : undefined
    let track: [t: number, x: number, y: number][] = []
    let held:
      { star: Star; id: number; touch: boolean; roof: number; hand: Point; at: Point } | undefined
    let clock = 0
    const still = calm()
    const view = onscreen(root)
    let wait = 0
    const stop = animate((step) => {
      wait += step
      if (!view.seen()) return 250
      const dt = Math.min(wait, 0.06)
      wait = 0
      clock += dt
      for (const s of stars) {
        const t = (still ? 0.6 : clock * (stars.length > 1 ? 1.15 : 0.7)) + s.i * Math.PI
        // 单个的不碰时由样式表让它飘，这里不用算
        const [hx, hy] = stars.length > 1 ? [Math.cos(t) * 19, Math.sin(t) * 8] : [0, 0]
        if (held?.star !== s) {
          // 伴星被拽着走，越远拽得越长
          s.x.to = hx + (held ? held.star.x.x * 0.42 : 0)
          s.y.to = hy + (held ? held.star.y.x * 0.42 : 0)
        }
        if (still) {
          s.x.set(s.x.to)
          s.y.set(s.y.to)
        } else {
          s.x.step(dt)
          s.y.step(dt)
        }
        // 绕到前面的大一点
        const size =
          held?.star === s
            ? stars.length > 1
              ? 1.5
              : 1.2
            : stars.length > 1
              ? 1 + 0.2 * Math.sin(t)
              : 1
        // 笔杆、彗尾跟着走的方向摆
        const turn = stars.length > 1 ? 0 : Math.max(-0.7, Math.min(0.7, s.x.v / 900))
        s.el.style.transform = `translate3d(${s.x.x.toFixed(1)}px,${s.y.x.toFixed(1)}px,0) rotate(${turn.toFixed(3)}rad) scale(${size.toFixed(3)})`
      }
      if (held?.touch) {
        const [x, y] = [root.offsetLeft, root.offsetTop]
        wand?.hold(held.hand, held.at, { x: x + held.star.x.x, y: y + held.star.y.x })
      }
      // 画过的线从头开始淡掉
      if (line.current) {
        if (held)
          track.push([clock, root.offsetLeft + held.star.x.x, root.offsetTop + held.star.y.x])
        if (track.length) {
          track = track.filter(([t]) => clock - t < (theme === 'claude' ? 2.6 : 1))
          line.current.setAttribute(
            'points',
            track.map(([, x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '),
          )
        }
      }
      if (track.length) return
      if (held || stars.some((s) => Math.abs(s.x.v) + Math.abs(s.y.v) > 60)) return
      // 两颗星要互相绕，每秒 30 帧；单个的停稳了就歇着，等人来碰
      if (stars.length > 1) return 30
      return stars.every((s) => s.x.still && s.y.still) ? 1000 : undefined
    })
    function down(e: PointerEvent) {
      const star = stars.find((s) => s.el === e.target)
      if (!star || held || e.button) return
      e.preventDefault()
      star.el.setPointerCapture(e.pointerId)
      const touch = finger(e)
      const roof = 62 - layer.getBoundingClientRect().top
      held = { star, id: e.pointerId, touch, roof, hand: { x: 0, y: 0 }, at: { x: 0, y: 0 } }
      star.el.classList.toggle('held', touch)
      star.x.k = star.y.k = 420
      star.x.c = star.y.c = 24
      follow(e)
      stop.wake()
    }
    /** 手在这里，东西该在哪。 */
    function follow(e: PointerEvent) {
      const r = layer.getBoundingClientRect()
      const hand = { x: e.clientX - r.left, y: e.clientY - r.top }
      const at = held!.touch ? hook(theme, hand, held!.roof) : hand
      Object.assign(held!, { hand, at })
      held!.star.x.to = at.x - root.offsetLeft
      held!.star.y.to = at.y - root.offsetTop
      return { x: at.x + r.left, y: at.y + r.top }
    }
    function move(e: PointerEvent) {
      if (held?.id !== e.pointerId) return
      const { x, y } = follow(e)
      live.current.lure(x, y)
    }
    function up(e: PointerEvent) {
      if (held?.id !== e.pointerId) return
      const { star } = held
      held = undefined
      wand?.drop()
      star.el.classList.remove('held')
      star.x.k = star.y.k = 130
      star.x.c = star.y.c = 7
      live.current.lure()
    }
    root.addEventListener('pointerdown', down)
    root.addEventListener('pointermove', move)
    root.addEventListener('pointerup', up)
    root.addEventListener('pointercancel', up)
    toy.current = {
      at() {
        const r = root.getBoundingClientRect()
        return { x: r.left + stars[0].x.x, y: r.top + stars[0].y.x }
      },
      hit() {
        stop.wake()
        for (const s of stars) {
          if (held?.star === s) {
            s.y.v += 520
            continue
          }
          s.x.v += (Math.random() < 0.5 ? -1 : 1) * (260 + 200 * Math.random())
          s.y.v -= 260 + 160 * Math.random()
        }
      },
    }
    return () => {
      stop()
      wand?.end()
      view.stop()
      toy.current = null
    }
  }, [])
  return (
    <>
      {theme !== 'gemini' && (
        <svg class="trail" aria-hidden="true">
          <polyline ref={line} />
        </svg>
      )}
      <div class="twins" ref={box} aria-hidden="true">
        <i />
        {theme === 'gemini' && <i />}
      </div>
    </>
  )
}
