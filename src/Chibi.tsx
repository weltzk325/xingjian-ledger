import type { RefObject } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { chibis, type Act } from './chibis'
import { cord, heights, holdBy, type Part } from './hold'
import { paint, spark, type Spark } from './pixel'
import { sprites, type Face } from './sprites'
import { animate, calm, Flick, onscreen, Spring } from './spring'
import type { Theme } from './theme'

export type Point = { x: number; y: number }
/** 能落脚的一处。位置每帧现算：线在晃，站在上面的也跟着晃。 */
export interface Perch {
  at: () => Point
  /** 踩上来，speed 是落地的速度。 */
  land?: (speed: number) => void
  leave?: () => void
  /** 还不肯走。 */
  busy?: () => boolean
}
export interface Handle {
  /** 从她现在的位置说一句。 */
  say: (line: string) => void
  /** 看向视口里的一点，不给就看回来。 */
  gaze: (x?: number, y?: number) => void
  /** 付清一笔，蹦起来。不给台词就从她的话里挑一句。 */
  cheer: (line?: string) => void
  /** 日历在换月，她被带得歪过去。 */
  push: (speed: number) => void
  /**
   * 拿东西逗她，视口坐标。动着就连着追，停住就压低身子扭两下再扑，够到了会抱住不放。
   * 不给坐标就是收起来了。
   */
  lure: (x?: number, y?: number) => void
  /** 脚下的环在转，转了多少像素、每秒多快。被带着走，太快就甩下去。 */
  ride: (by: number, speed: number) => void
  /** 脚下的纸被抽走，吓一跳。 */
  startle: () => void
  /** 依次跳到这几处，每处停一会儿，再回来。正忙着就不理。 */
  visit: (stops: Perch[], stay?: number) => void
}
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
const between = (a: number, b: number) => a + Math.random() * (b - a)
const sample = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]
/** 一格几个像素，以及它站着有多高。 */
const unit = 3
const tall = 22 * unit
const gravity = 3000

/**
 * 蹲在日历上沿的像素小兽。能拎起来晃，放到哪天就选中哪天；甩出去会翻跟头，再自己跳回来。
 * 灵动靠三件事：动之前先蓄力，动完了还要晃几下，没人理时自己找事做。
 * 物理是连续的，画的时候才落到整格上，所以边缘永远是方的，不会被拉糊。
 * 坐标以外层容器左上角为原点，每帧直接画，不经过组件重绘。
 */
export function Chibi({
  theme,
  layer,
  seat,
  ledge = 0,
  route,
  toy,
  frame,
  bump,
  bounce,
  near,
  hover,
  drop,
  handle,
}: {
  theme: Theme
  layer: RefObject<HTMLElement | null>
  /** 平时趴着的地方，沿口上的一点。shift 是沿着沿口挪开多少。 */
  seat: (shift: number) => Point
  /** 沿口上能往左走多远。 */
  ledge?: number
  /** 进日历里逛一圈的路线。 */
  route?: () => Perch[]
  /** 头顶上够得着的玩具，视口坐标。 */
  toy?: () => { at: Point; hit: () => void } | undefined
  /** 日历的框，外层坐标。round 是圆镜内圈占外圈的多少，方的为 0。 */
  frame: () => { left: number; right: number; top: number; bottom: number; round: number }
  /** 撞上了：框跟着震一下。 */
  bump: (x: number, y: number, power: number) => void
  /** 往下掉时穿过了什么会弹的东西，弹得起来就返回 true。 */
  bounce?: (x: number, from: number, to: number, speed: number) => boolean
  /** 日历里离这一点最近、能落脚的地方。不在日历里时为空。 */
  near?: (at: Point) => Perch | undefined
  /** 手指下是哪一天。返回那天能落脚的地方，不在格子上时为空。 */
  hover: (x: number, y: number, on: boolean) => Perch | undefined
  /** 放下了，返回她要说的话。 */
  drop: () => string
  handle: RefObject<Handle | null>
}) {
  const body = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const bubble = useRef<HTMLDivElement>(null)
  const [line, speak] = useState('')
  const live = useRef({ seat, ledge, route, toy, frame, bump, bounce, near, hover, drop })
  live.current = { seat, ledge, route, toy, frame, bump, bounce, near, hover, drop }
  const cast = chibis[theme]
  const sprite = sprites[theme]
  // 画布比它大一圈，留出拉长、晃动和冒星星的地方
  const room = { w: 150, h: 200, foot: 70 }
  useEffect(() => {
    const el = body.current!
    const box = layer.current!
    const still = calm()
    const g = canvas.current!.getContext('2d')!
    let face: Face = 'idle'
    let sparks: Spark[] = []

    const [k, c] = cast.spring
    const flat = new Spring(1, k, c)
    const lean = new Spring(0, k * 0.62, c * 0.72)
    const lookX = new Spring(0, 120, 15)
    const lookY = new Spring(0, 120, 15)
    let [earL, earR] = [0, 0]
    const sink = new Spring(0, 210, 17)
    const all = [flat, lean, lookX, lookY, sink]
    const me = { x: 0, y: 0, vx: 0, vy: 0, turn: 0, vt: 0, time: 0, bounces: 0 }
    let mode: 'perch' | 'held' | 'fall' | 'rest' | 'hop' | 'fly' = 'perch'
    let target: Point = { x: 0, y: 0 }
    /** 要落到哪、正站在哪。平时在沿口上，stand 为空。 */
    let goal: Perch | undefined
    let stand: Perch | undefined
    /** 离平时那个位置挪开了多少。 */
    let shift = 0
    /** 正应付着你：跳到一半、在日历里走着。自己找的事不算，随时能被叫走。 */
    let engaged = false
    /** 正在逗她的东西在哪，以及它上次挪动是什么时候。 */
    let prey: Point | undefined
    let moved = 0
    /** 抱住它了，从什么时候起。 */
    let hugged = 0
    let stalked = false
    /** 扑空了几次；没兴趣了，到什么时候为止。 */
    let missed = 0
    let bored = 0
    let flung = -9
    /** 刚开始逗的时候；还有到点该回窗沿的时候。 */
    let teased = 0
    let homing = 0
    let struck = -1
    /** 被拽得太远，持续了多久。 */
    let strain = 0
    /** 掉在日历框里面，还是外面。 */
    let inside = false
    /** 落地后不说话，马上接着追。 */
    let quick = false
    let won = false
    let pointer: Point = { x: 0, y: 0 }
    let grab: Point = { x: 0, y: 0 }
    let clock = 0
    let hush = 0
    let doneHop: (() => void) | undefined

    /* —— 小工具 —— */
    const waits = new Set<number>()
    /** 一串动作里的下一拍，被打断时一起作废。 */
    function later(ms: number, then: () => void) {
      const id = window.setTimeout(() => {
        waits.delete(id)
        then()
        stop.wake()
      }, ms)
      waits.add(id)
    }
    function settle() {
      engaged = false
      waits.forEach(clearTimeout)
      waits.clear()
      flat.to = 1
      lean.to = lookX.to = lookY.to = 0
      sink.to = 0
    }
    function wear(next: Face) {
      face = next
      stop.wake()
      el.dataset.pose = next
    }
    /** 冒几颗星星、爱心。 */
    function burst(kind: Spark['kind'], count = 1) {
      if (still) return
      for (let i = 0; i < count; i++)
        sparks.push({
          kind,
          x: me.x + between(-26, 26),
          y: me.y - tall * between(0.7, 1.05),
          vx: between(-34, 34),
          vy: between(-70, -40),
          life: between(0.8, 1.2),
        })
    }
    function say(text: string, ms = 2600) {
      speak(text)
      clearTimeout(hush)
      hush = window.setTimeout(() => speak(''), ms)
    }
    function twitch(times = 2) {
      const left = Math.random() < 0.5
      for (let i = 0; i < times; i++)
        later(i * 210, () => {
          if (left) earL = clock + 0.1
          else earR = clock + 0.1
        })
    }
    /** 两只一起举起来。 */
    function raise(seconds: number) {
      earL = earR = clock + seconds
    }
    function leave() {
      stand?.leave?.()
      stand = undefined
    }
    function home() {
      const p = live.current.seat(shift)
      Object.assign(me, { x: p.x, y: p.y, vx: 0, vy: 0, turn: 0, vt: 0 })
    }

    /* —— 跳与落 —— */
    /** 落地：先摊平，停一下，再弹回来。 */
    function land(speed: number) {
      const hit = clamp(speed / 1100, 0.25, 1)
      flat.v = -5 - 9 * hit
      flat.to = 1 - 0.2 * hit
      later(70 + 60 * hit, () => (flat.to = 1))
      me.vx = me.vy = me.vt = me.turn = 0
      navigator.vibrate?.(hit > 0.6 ? 12 : 7)
    }
    const ledgeAt = (n: number): Perch => ({ at: () => live.current.seat(n) })
    /** 起跳前先压低蓄力，再沿抛物线过去。 */
    function hop(to: Perch, height = 34, then?: () => void, wind = 115) {
      flat.to = 0.8
      lookX.to = clamp((to.at().x - me.x) / 60, -1, 1)
      later(still ? 0 : wind, () => {
        leave()
        const spot = to.at()
        const up = Math.max(height, me.y - spot.y + height)
        const rise = Math.sqrt((2 * up) / gravity)
        const dive = Math.sqrt((2 * (up + spot.y - me.y)) / gravity)
        goal = to
        target = spot
        me.time = rise + dive
        me.vy = -gravity * rise
        me.vx = (spot.x - me.x) / me.time
        mode = 'hop'
        flat.to = 1 + Math.min(0.12, height / 220)
        flat.v = Math.min(5, height / 6)
        doneHop = then
      })
    }
    /** 沿着沿口一小步一小步过去。 */
    function walk(to: number, step: number, height: number, wind: number, then?: () => void) {
      const left = to - shift
      if (prey) return
      if (Math.abs(left) < 3) return then?.()
      shift += clamp(left, -step, step)
      hop(ledgeAt(shift), height, () => walk(to, step, height, wind, then), wind)
    }
    /** 一处接一处地跳过去，最后回来。 */
    function tour(stops: Perch[], stay = 260) {
      const [next, ...rest] = stops
      // 有东西逗她，就不逛了
      if (prey) return void (engaged = false)
      if (!next) return back()
      engaged = true
      const p = next.at()
      const far = Math.hypot(p.x - me.x, p.y - me.y)
      hop(next, clamp(far * 0.26, 18, 54), () => {
        engaged = true
        const linger = () => (next.busy?.() ? later(200, linger) : tour(rest, stay))
        later(stay * between(0.7, 1.4), linger)
      })
    }
    function back() {
      hop(ledgeAt(shift), 46, () => {
        wear('idle')
        restart()
      })
    }

    /* —— 追 —— */
    /** 离手：带着原来的速度翻出去。 */
    function tumble(line: string[]) {
      const f = live.current.frame()
      inside = me.y > f.top + 24
      settle()
      hugged = 0
      mode = 'fly'
      me.bounces = 0
      // 转过来的身子接着翻
      me.turn = (turned * Math.PI) / 2
      turned = turning = 0
      me.vt = clamp(me.vx / 80, -14, 14) || 8
      wear('held')
      say(sample(line), 1400)
    }
    /** 从抱着的东西上滑下来，落到近处，接着追。 */
    function drop() {
      hugged = 0
      settle()
      goal = live.current.near?.({ x: me.x, y: me.y + 20 }) ?? ledgeAt(reach(me.x))
      target = goal.at()
      quick = true
      mode = 'fall'
      me.vx = 0
      me.vy = Math.min(me.vy, -160)
      wear('idle')
    }
    /** 窗沿上离 x 最近的位置。 */
    const reach = (x: number) =>
      clamp(x - live.current.seat(0).x, -Math.max(live.current.ledge, 40), 16)
    function hunt() {
      if (!prey || engaged || still) return
      const paw = { x: me.x, y: me.y - tall * 0.6 }
      const far = Math.hypot(prey.x - paw.x, prey.y - paw.y)
      // 刚递到眼前，先愣一下
      if (far < 40 && clock - teased > Math.max(0.5, cast.hunt.stare * 1.6)) return hug()
      lookX.to = clamp((prey.x - me.x) / 60, -1, 1)
      lookY.to = clamp((paw.y - prey.y) / 60, -1, 1)
      // 停住不动：压低，扭两下屁股，再扑
      if (clock < bored) return
      if (missed >= cast.hunt.tries) {
        missed = 0
        bored = clock + 7
        say(cast.hunt.bored)
        homing = clock + 0.8
        return
      }
      if (clock - moved > cast.hunt.stare && !stalked && far < 260) {
        stalked = engaged = true
        flat.to = 0.76
        for (let i = 0; i < 6; i++) later(90 + i * 65, () => (lean.v += i % 2 ? 6 : -6))
        later(560, () => {
          engaged = false
          pounce(far)
        })
        return
      }
      pounce(far)
    }
    /** 往它那边跳一大步。太远就分几步，不等人。 */
    function pounce(far: number) {
      if (!prey) return
      const k = Math.min(1, cast.hunt.stride / far)
      const next = { x: me.x + (prey.x - me.x) * k, y: me.y + (prey.y + 34 - me.y) * k }
      const spot = live.current.near?.(next)
      if (!spot) shift = reach(next.x)
      const to = spot ?? ledgeAt(shift)
      const end = to.at()
      // 跳到刚好能碰到它的高度
      const high = Math.min(me.y, end.y) - (prey.y + tall * 0.45)
      const same = Math.hypot(end.x - me.x, end.y - me.y) < 8
      if (same && (high < 6 || high > 170)) {
        engaged = true
        later(160, () => (engaged = false))
        return
      }
      engaged = true
      if (high > 30) raise(0.45)
      missed++
      // 螃蟹在沿口上是横着冲，不跳
      const crawl = theme === 'claude' && !spot && !stand && high < 40
      hop(
        to,
        crawl ? 4 : clamp(high, 14, 120),
        () => {
          engaged = true
          later(cast.hunt.lag * 1000, () => (engaged = false))
        },
        crawl ? 0 : 34,
      )
    }
    function hug() {
      if (!prey) return
      settle()
      leave()
      hugged = clock
      mode = 'held'
      pointer = prey
      // 两只前爪抱着，身子吊在下面
      // 彗星捏在指尖上，她挂在外侧，免得又被手指盖住
      grab = { x: theme === 'gpt' ? -18 : 0, y: tall * 0.86 }
      // 她一扑上来，棒子往下一沉
      live.current.toy?.()?.hit()
      wear('happy')
      missed = 0
      raise(3)
      burst(cast.joy, 3)
      say(sample(cast.hunt.got), 1300)
      navigator.vibrate?.(10)
    }

    /* —— 没人理时自己找事做 —— */
    const acts: Record<Act, () => void> = {
      look() {
        const side = Math.random() < 0.5 ? -1 : 1
        lookX.to = side
        lookY.to = between(-0.4, 0.5)
        lean.to = side * 0.16
        later(between(700, 1300), () => {
          lookX.to = -side * 0.8
          lean.to = -side * 0.1
        })
        later(2100, settle)
      },
      peek() {
        flat.to = 0.9
        later(120, () => (sink.to = tall * 0.45))
        later(700, () => (lookX.to = -0.9))
        later(1250, () => (lookX.to = 0.9))
        later(1900, () => {
          settle()
          sink.v = -200
          flat.v = 5
        })
      },
      hop() {
        hop(ledgeAt(shift), 22)
      },
      stretch() {
        flat.to = 0.9
        later(160, () => {
          flat.to = 1.17
          wear('blink')
          twitch()
        })
        later(950, () => {
          settle()
          flat.v = -5
          wear('idle')
        })
      },
      ear: () => twitch(3),
      nod() {
        lookY.to = -0.6
        later(420, () => wear('blink'))
        later(500, () => {
          lookY.to = -1
          flat.to = 0.86
        })
        // 猛地惊醒
        later(1700, () => {
          settle()
          wear('idle')
          flat.v = 6
        })
      },
      sway() {
        for (let i = 0; i < 4; i++) later(i * 330, () => (lean.to = i % 2 ? -0.32 : 0.32))
        later(1320, settle)
      },
      trot() {
        walk(between(-live.current.ledge, 14), 34, 15, 30)
      },
      scuttle() {
        // 身子不动，脚下一溜小碎步
        walk(between(-live.current.ledge, 14), 7, 2.5, 0)
      },
      stroll() {
        const stops = live.current.route?.() ?? []
        if (stops.length) tour(stops)
        else acts.hop()
      },
      leap() {
        const toy = live.current.toy?.()
        if (!toy) return acts.hop()
        const r = box.getBoundingClientRect()
        const seat = live.current.seat(0)
        const x = clamp(toy.at.x - r.left - seat.x, -live.current.ledge, 14)
        // 先跑到底下，盯住，再扑
        walk(x, 34, 15, 30, () => {
          lookY.to = 1
          later(260, () => {
            raise(0.7)
            hop(ledgeAt(shift), clamp(me.y - (toy.at.y - r.top) - tall * 0.55, 20, 90))
            later(230, () => {
              toy.hit()
              burst('star', 3)
            })
          })
        })
      },
      spin() {
        for (let i = 0; i < 9; i++)
          later(i * 75, () => {
            lookX.to = i % 2 ? 1 : -1
            lean.v += i % 2 ? 5 : -5
          })
        later(700, () => {
          settle()
          hop(ledgeAt(shift), 26)
        })
      },
    }
    let last: Act | undefined
    let next = 0
    let blink = 0
    let nap = 0
    function restart() {
      clearTimeout(next)
      clearTimeout(nap)
      if (still) return
      const wait = () => {
        next = window.setTimeout(
          () => {
            if (mode === 'perch' && face === 'idle' && !waits.size && !prey && !document.hidden) {
              // 还待在日历里就先回来
              if (stand) stand.busy?.() || back()
              else {
                // 不连着做同一件事
                last = sample(cast.acts.filter((a) => a !== last))
                acts[last]()
              }
            }
            wait()
          },
          between(...cast.every) * 1000,
        )
      }
      wait()
      nap = window.setTimeout(() => {
        if (mode !== 'perch') return
        settle()
        wear('doze')
        flat.to = 0.9
      }, cast.nap * 1000)
    }
    function wink() {
      blink = window.setTimeout(
        () => {
          if (face === 'idle' && !still) {
            wear('blink')
            window.setTimeout(() => face === 'blink' && !waits.size && wear('idle'), 115)
          }
          wink()
        },
        between(2400, 6000),
      )
    }

    /* —— 戳她：越戳反应越大 —— */
    const pokes = { count: 0, at: 0 }
    function poke(side: number) {
      const slept = face === 'doze'
      const now = performance.now()
      settle()
      flat.v -= 7
      lean.v -= side * 9
      if (slept) {
        wear('idle')
        say(sample(cast.wake ?? cast.poke))
        later(160, () => (flat.v = 7))
        restart()
        return
      }
      pokes.count = now - pokes.at > 4500 ? 1 : (pokes.count % 5) + 1
      pokes.at = now
      say(cast.poke[pokes.count - 1])
      const here = stand ?? ledgeAt(shift)
      if (pokes.count === 1) {
        wear('happy')
        burst(cast.joy, 2)
        later(140, () => hop(here, 16))
        later(1500, () => wear('idle'))
      } else if (pokes.count === 2) {
        twitch(4)
        for (let i = 0; i < 5; i++) later(i * 105, () => (lean.v += i % 2 ? 9 : -9))
      } else if (pokes.count === 3) {
        wear('idle')
        burst('ask')
        later(60, () => {
          lean.to = side < 0 ? 0.75 : -0.75
          lookX.to = side < 0 ? 1 : -1
        })
        later(1100, settle)
      } else if (pokes.count === 4) {
        wear('happy')
        raise(1.5)
        burst(cast.joy, 5)
        later(120, () => hop(here, 46))
        later(1700, () => wear('idle'))
      } else {
        // 不理你了：整个缩下去，过一会儿探出眼睛看看，再上来
        wear('idle')
        later(200, () => (sink.to = tall * 0.86))
        later(1900, () => (sink.to = tall * 0.45))
        later(2500, () => (lookX.to = -0.8))
        later(3100, () => (lookX.to = 0.8))
        later(3700, () => {
          settle()
          sink.v = -190
        })
      }
      restart()
    }

    /* —— 每帧 —— */
    function move(h: number) {
      if (mode === 'held') {
        if (hugged) {
          // 抱一会儿就没力气了，拽得太猛也会滑下来
          const pull = Math.hypot(pointer.x + grab.x - me.x, pointer.y + grab.y - me.y)
          if (pull > cast.hunt.grip || clock - hugged > cast.hunt.hold) return drop()
          if (cast.hunt.sleepy && face === 'happy' && clock - hugged > 1.6) wear('doze')
        } else if (grip?.up && !still) {
          // 拖得太快，抓不住。快慢还是按原来落后多少来算
          const pull = Math.hypot(
            pointer.x + grab.x - me.x + (rush.x * 34) / 520,
            pointer.y + grab.y - me.y + (rush.y * 34) / 520,
          )
          strain = pull > 104 ? strain + h : 0
          if (strain > 0.045) {
            strain = rush.x = rush.y = 0
            grip = undefined
            el.classList.remove('up')
            live.current.hover(0, 0, false)
            return tumble(cast.slip)
          }
        }
        // 后颈粘在指尖上，跟着手走；落在后面甩的只有身子
        const ax = 520 * (pointer.x + grab.x - me.x) - 34 * (me.vx - rush.x)
        const ay = 520 * (pointer.y + grab.y - me.y) - 34 * (me.vy - rush.y)
        rush.x *= 1 - Math.min(1, h * 16)
        rush.y *= 1 - Math.min(1, h * 16)
        me.vx += ax * h
        me.vy += ay * h
        me.x += me.vx * h
        me.y += me.vy * h
        // 下半身被甩在后面，停手后还要荡几下
        // 揪着耳朵时，重心往手指正下方坠
        const sag = part === 'ear' && !hugged ? -Math.sign(shape.shift) * 0.55 : 0
        lean.to = clamp(-me.vx / 210 + sag, -2.2, 2.2)
        flat.to = 1.07 + clamp(Math.abs(me.vy) / 4200, 0, 0.16)
        lookX.to = clamp(me.vx / 420, -1, 1)
      } else if (stand && (mode === 'perch' || mode === 'rest')) {
        Object.assign(me, stand.at())
      } else if (mode === 'fall') {
        me.vy += gravity * h
        me.x += (target.x - me.x) * Math.min(1, h * 20)
        me.y += me.vy * h
        me.turn -= me.turn * Math.min(1, h * 16)
        if (me.vy > 0 && me.y >= target.y) {
          me.x = target.x
          me.y = target.y
          stand = goal
          stand?.land?.(me.vy)
          land(me.vy)
          if (quick) {
            quick = false
            mode = 'perch'
            // 甩甩头，马上再来
            for (let i = 0; i < 4; i++) later(120 + i * 60, () => (lean.v += i % 2 ? 7 : -7))
            engaged = true
            later(380, () => (engaged = false))
            homing = clock + 1
            return
          }
          if (won) {
            won = false
            mode = 'perch'
            handle.current?.cheer(cast.hunt.won)
            homing = clock + 2.2
            return
          }
          mode = 'rest'
          wear('idle')
          // 低头看看这天有什么
          lookY.to = -1
          say(live.current.drop())
          later(1900, back)
        }
      } else if (mode === 'hop') {
        me.time -= h
        me.vy += gravity * h
        me.x += me.vx * h
        me.y += me.vy * h
        if (me.time <= 0) {
          me.x = target.x
          me.y = target.y
          mode = 'perch'
          settle()
          // 沿口上的落脚处不用跟着动
          stand = goal?.land ? goal : undefined
          stand?.land?.(me.vy)
          land(me.vy)
          const then = doneHop
          doneHop = undefined
          then?.()
        }
      } else if (mode === 'fly') {
        me.vy += gravity * 0.8 * h
        me.x += me.vx * h
        me.y += me.vy * h
        me.turn += me.vt * h
        crash(h)
      }
      for (const s of all) {
        if (still) s.set(s.to)
        else s.step(h)
      }
      flat.x = clamp(flat.x, 0.55, 1.45)
    }
    /** 飞着的时候：撞框、踩线、落地。 */
    function crash(h: number) {
      const f = live.current.frame()
      const hit = (power: number, x: number, y: number) => {
        // 贴着框滚的时候不算一直在撞
        if (clock - struck < 0.16 || power < 60) return
        struck = clock
        flat.v += 7
        me.vt *= -0.8
        live.current.bump(x, y, clamp(power / 900, 0.3, 1.4))
        burst('star', power > 700 ? 4 : 2)
        if (power > 420) say(sample(cast.bump), 1500)
      }
      // 身子中间
      const cy = me.y - tall / 2
      const half = 30
      let ground = inside ? f.bottom : f.top
      if (f.round) {
        const [ox, oy, r] = [
          (f.left + f.right) / 2,
          (f.top + f.bottom) / 2,
          ((f.right - f.left) / 2) * (inside ? f.round : 1),
        ]
        const dx = me.x - ox
        const arc = Math.sqrt(Math.max(0, r * r - dx * dx))
        ground = inside ? oy + arc : oy - arc
        const far = Math.hypot(dx, cy - oy)
        if (inside && far > r - half - 6) {
          const [nx, ny] = [dx / far, (cy - oy) / far]
          const out = me.vx * nx + me.vy * ny
          if (out > 0 && ny < 0.8) {
            me.vx -= 1.6 * out * nx
            me.vy -= 1.6 * out * ny
            hit(out, ox + nx * r, oy + ny * r)
          }
        }
      } else {
        const [left, right] = inside ? [f.left, f.right] : [0, box.clientWidth]
        if ((me.x < left + half && me.vx < 0) || (me.x > right - half && me.vx > 0)) {
          hit(Math.abs(me.vx), me.vx < 0 ? left : right, cy)
          me.vx *= -0.62
        }
        if (inside && me.y - tall < f.top && me.vy < 0) {
          hit(-me.vy, me.x, f.top)
          me.vy *= -0.5
        }
      }
      me.x = clamp(me.x, half, box.clientWidth - half)
      if (inside && me.vy > 0 && me.bounces < 4) {
        if (live.current.bounce?.(me.x, me.y - me.vy * h, me.y, me.vy)) {
          me.bounces++
          me.vy *= -0.62
          me.vx *= 0.86
          flat.v = -6
          return
        }
      }
      if (me.y < ground || me.vy <= 0) return
      me.y = ground
      me.bounces++
      if (me.vy < 420 || me.bounces > 3) {
        settle()
        land(me.vy)
        mode = 'rest'
        wear('held')
        burst('sweat', 2)
        later(500, () => say(sample(cast.thrown)))
        later(1900, back)
        return
      }
      live.current.bump(me.x, me.y, 0.5)
      flat.v = -clamp(me.vy / 130, 4, 11)
      me.vy *= -0.52
      me.vx *= 0.72
      me.vt *= 0.6
    }
    let wait = 0
    let grip: { id: number; x: number; y: number; on: Point; up: boolean } | undefined
    /** 抓的是哪儿，身子转了几个直角、要转到几个，下一次转在什么时候。 */
    let part: Part = 'nape'
    let shape = { shift: 0, since: 0 }
    let [turned, turning, turnAt] = [0, 0, 0]
    const high = heights(sprite)
    /** 从抓住时的位置挪到线底下，走了几成。 */
    let led = 0
    /** 手指这会儿有多快，乘了八成，留一点弹性。 */
    const rush: Point = { x: 0, y: 0 }
    /** 线绷直时，手到她最底下有多远。 */
    const below = (turns: number) => cord + high[((turns % 4) + 4) % 4] * unit
    function dangle(h: number) {
      if (still) turned = turning
      else if (turned !== turning && clock > turnAt) {
        turned += Math.sign(turning - turned)
        turnAt = clock + 0.07
        flat.v += 4
      }
      if (mode !== 'held' || hugged) return
      led = Math.min(1, led + h * 1.2)
      const k = led >= 1 ? 1 : Math.min(1, h * 16 * led)
      grab.x += (shape.shift - grab.x) * k
      grab.y += (below(turned) - grab.y) * k
    }
    /** 抓在哪儿，就有哪儿的反应。 */
    function fidget(span: number) {
      const t = clock - shape.since
      const every = (s: number, from = 0) =>
        t > from && Math.floor(t / s) !== Math.floor((t - span) / s)
      if (part === 'belly') {
        // 扭一阵，歇一口气，再扭
        const busy = t % 1.7 < 1
        if (busy && every(0.12)) lean.v += Math.floor(t / 0.12) % 2 ? 11 : -11
        flat.to = busy ? 0.93 : 1.04
      } else if (part === 'ear') {
        // 被拽着的那只一抖一抖
        if (every(0.42)) {
          if (shape.shift < 0) earR = clock + 0.16
          else earL = clock + 0.16
        }
      } else if (part === 'side') {
        if (every(0.9)) lean.v += t % 1.8 < 0.9 ? 6 : -6
      } else if (part === 'feet') {
        raise(0.2)
        if (every(1.5, 1)) burst('sweat')
      }
      // 小龙拎着不动也能睡着
      if (cast.hunt.sleepy && t > 4 && face === 'held' && Math.hypot(rush.x, rush.y) < 20)
        wear('doze')
    }
    const view = onscreen(canvas.current!)
    const stop = animate((dt) => {
      if (!view.seen() && mode === 'perch') return 250
      wait += dt
      const busy =
        (mode !== 'perch' && mode !== 'rest') ||
        Math.abs(flat.v) + Math.abs(lean.v) > 0.25 ||
        sparks.length > 0 ||
        !!prey ||
        !sink.still
      const span = Math.min(wait, 0.06)
      wait = 0
      clock += span
      for (let left = span; left > 0; left -= 1 / 200) {
        dangle(Math.min(left, 1 / 200))
        move(Math.min(left, 1 / 200))
      }
      if (mode === 'held' && grip?.up && !still) fidget(span)
      if (homing && clock > homing && !prey && mode === 'perch' && !waits.size) {
        homing = 0
        if (stand) back()
      }
      if (prey) {
        if (hugged) pointer = prey
        // 半空中碰到了也算抓住
        else if (
          mode === 'hop' &&
          Math.hypot(prey.x - me.x, prey.y - me.y + tall * 0.6) < 34 &&
          clock - teased > 0.5
        )
          hug()
        else if (mode === 'perch') hunt()
      }
      // 睡着时呼吸慢而深，冒 Z；平时隔一会儿起伏一格
      const slow = face === 'doze'
      const breathe = still
        ? 0
        : (slow ? 0.05 : cast.breath[0]) * Math.sin(clock * (slow ? 1.5 : cast.breath[1]))
      if (slow && Math.floor(clock / 1.9) !== Math.floor((clock - span) / 1.9)) burst('sleep')
      // 缩下去时躲到日历后面
      el.classList.toggle('behind', sink.x > 1)
      el.style.transform = `translate3d(${Math.round(me.x)}px,${Math.round(me.y)}px,0)`
      const dpr = Math.min(3, Math.max(1, Math.round(devicePixelRatio || 1)))
      const page = g.canvas
      // 画布默认 300 宽，两倍屏上正好对得上，所以看高度
      if (page.height !== room.h * dpr) {
        page.width = room.w * dpr
        page.height = room.h * dpr
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, room.w, room.h)
      const [cx, cy] = [room.w / 2, room.h - room.foot]
      g.save()
      if (me.turn) {
        // 翻跟头一次转四分之一圈，格子不会歪
        g.translate(cx, cy - tall / 2)
        g.rotate((Math.round(me.turn / (Math.PI / 2)) * Math.PI) / 2)
        g.translate(-cx, tall / 2 - cy)
      }
      const lively = mode === 'hop' || mode === 'held' || face === 'happy' ? 7 : slow ? 0.8 : 2.2
      paint(
        g,
        sprite,
        {
          flat: flat.x + breathe,
          lean: lean.x,
          lookX: lookX.x,
          lookY: lookY.x,
          earL: clock < earL,
          earR: clock < earR,
          tail: still ? 0 : ((Math.floor(clock * lively) % 2) as 0 | 1),
          hang: mode === 'held',
          turns: turned,
          face,
        },
        cx,
        cy + sink.x,
        unit,
      )
      g.restore()
      sparks = sparks.filter((s) => (s.life -= span) > 0)
      for (const s of sparks) {
        s.x += s.vx * span
        s.y += s.vy * span
        s.vy += (s.kind === 'sweat' ? 190 : 46) * span
        s.vx *= 0.985
        spark(g, s, s.x - me.x + cx, s.y - me.y + cy)
      }
      const b = bubble.current
      const rest = busy ? undefined : 70
      if (!b?.textContent) return rest
      const half = b.offsetWidth / 2 + 6
      const left = clamp(me.x, half, box.clientWidth - half)
      // 跳得高时也留在屏幕里
      const roof = b.offsetHeight + 8 - box.getBoundingClientRect().top
      const head = me.y - tall * 1.02 + Math.min(sink.x, tall * 0.7) - 8
      // 拎着时话说在指尖上面，手指挡不住
      const top = Math.max(roof, grip?.up ? Math.min(head, pointer.y - 46) : head)
      b.style.transform = `translate3d(${left.toFixed(1)}px,${top.toFixed(1)}px,0) translate(-50%,-100%)`
      b.style.setProperty('--tail', clamp(me.x - left, 14 - half, half - 14).toFixed(1) + 'px')
      return rest
    })

    /* —— 手指 —— */
    let flick = new Flick()
    const local = (e: PointerEvent): Point => {
      const r = box.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    const hand = el.querySelector<HTMLElement>('.grab')!
    const down = (e: PointerEvent) => {
      if (e.button || grip) return
      e.preventDefault()
      hand.setPointerCapture(e.pointerId)
      const at = local(e)
      const on = { x: at.x - me.x, y: me.y - at.y }
      grip = { id: e.pointerId, x: e.clientX, y: e.clientY, on, up: false }
      flick = new Flick()
      flick.add(e)
      // 按住就先陷下去一点
      flat.to = 0.88
      stop.wake()
    }
    const drag = (e: PointerEvent) => {
      if (!grip || e.pointerId !== grip.id) return
      flick.add(e)
      const last = pointer
      pointer = local(e)
      if (!grip.up) {
        if (Math.hypot(e.clientX - grip.x, e.clientY - grip.y) < 6) return
        grip.up = true
        settle()
        clearTimeout(next)
        clearTimeout(nap)
        grab = { x: me.x - pointer.x, y: me.y - pointer.y }
        me.vx = me.vy = 0
        leave()
        mode = 'held'
        wear('held')
        const held = holdBy(grip.on.x, grip.on.y, tall)
        part = el.dataset.part = held.part
        turning = held.turns
        shape = { shift: held.shift, since: clock }
        led = 0
        // 从沿口上「啵」地拔起来
        flat.v = 8
        el.classList.add('up')
        say(sample(cast.lift[part]), 1500)
      }
      const speed = flick.speed(e.timeStamp)
      Object.assign(rush, { x: speed.x * 0.8, y: speed.y * 0.8 })
      led += Math.hypot(pointer.x - last.x, pointer.y - last.y) / 60
      over(e, true)
    }
    /** 她脚下是哪一天。看她的脚，不看手指。 */
    const over = (e: PointerEvent, on: boolean) =>
      live.current.hover(e.clientX + shape.shift, e.clientY + below(0) + 14, on)
    const release = (e: PointerEvent) => {
      if (!grip || e.pointerId !== grip.id) return
      const { up } = grip
      grip = undefined
      rush.x = rush.y = turning = 0
      el.classList.remove('up')
      if (!up) {
        flat.to = 1
        const r = hand.getBoundingClientRect()
        if (e.type === 'pointerup' && mode === 'perch')
          poke(clamp((e.clientX - r.left) / r.width - 0.5, -0.5, 0.5) * 2)
        return
      }
      settle()
      const v = flick.speed(e.timeStamp)
      const cell = over(e, false)
      if (e.type === 'pointercancel') back()
      else if (Math.hypot(v.x, v.y) > 1150 && !still) {
        me.vx = clamp(v.x, -1500, 1500)
        me.vy = clamp(v.y, -1500, 900)
        tumble(cast.slip)
      } else if (cell) {
        goal = cell
        target = cell.at()
        mode = 'fall'
        me.vy = me.y > target.y - 8 ? -Math.sqrt(2 * gravity * (me.y - target.y + 26)) : 0
      } else {
        mode = 'rest'
        back()
      }
    }
    handle.current = {
      say,
      gaze(x, y) {
        if (mode !== 'perch' || face === 'doze' || waits.size) return
        if (x === undefined || y === undefined) {
          lookX.to = lookY.to = lean.to = 0
          return
        }
        const r = box.getBoundingClientRect()
        lookX.to = clamp((x - r.left - me.x) / 150, -1, 1)
        lookY.to = clamp((me.y - tall * 0.4 - (y - r.top)) / 160, -1, 1)
        lean.to = lookX.to * 0.12
        stop.wake()
      },
      cheer(line) {
        // 正在半空，落地再说
        if (mode === 'hop') doneHop = () => handle.current?.cheer(line)
        if (mode !== 'perch') return
        settle()
        wear('happy')
        say(line ?? sample(cast.cheer))
        raise(2)
        burst(cast.joy, 6)
        const here = stand ?? ledgeAt(shift)
        hop(here, 40, () => later(60, () => hop(here, 20)))
        window.setTimeout(() => face === 'happy' && wear('idle'), 2200)
        restart()
      },
      push(speed) {
        if (mode === 'perch' && !still) lean.v += clamp(speed, -7, 7) * 0.09
        stop.wake()
      },
      lure(x, y) {
        if (still) return
        if (x === undefined || y === undefined) {
          prey = undefined
          if (hugged) {
            // 松手时还抱着：连星星一起落下来，算她赢
            drop()
            quick = false
            won = true
          } else homing = clock + 0.6
          return
        }
        const r = box.getBoundingClientRect()
        const next = { x: x - r.left, y: y - r.top }
        if (!prey) {
          if (face === 'doze') wear('idle')
          if (mode === 'perch' && !stand) settle()
          restart()
          moved = teased = clock
          missed = bored = homing = 0
        } else if (Math.hypot(next.x - prey.x, next.y - prey.y) > 3) {
          moved = clock
          stalked = false
        }
        prey = next
        stop.wake()
      },
      ride(by, speed) {
        if (still || mode !== 'perch' || stand || prey) return
        if (Math.abs(speed) > 850 && clock - flung > 5) {
          flung = clock
          me.vx = Math.sign(speed) * 420
          me.vy = -620
          tumble(cast.slip)
          return
        }
        if (engaged) return
        shift += by * 0.7
        lean.to = clamp(-by * 0.12, -0.6, 0.6)
        later(120, () => (lean.to = 0))
        // 走到环的斜坡上站不住了，往回跳一步
        if (Math.abs(shift) > 62) {
          shift = -Math.sign(shift) * 24
          engaged = true
          hop(ledgeAt(shift), 26, () => (engaged = false), 0)
        } else home()
      },
      startle() {
        if (still || mode !== 'perch' || stand || prey) return
        settle()
        raise(0.7)
        hop(ledgeAt(shift), 26, undefined, 0)
      },
      visit(stops, stay) {
        if (mode !== 'perch' || engaged || still) return
        settle()
        if (face !== 'idle') wear('idle')
        restart()
        tour(stops, stay)
      },
    }
    home()
    wear('idle')
    restart()
    wink()
    if (!still) {
      // 进场：先从沿口后面冒出头顶，再「啵」地弹上来
      sink.set(tall)
      later(120, () => (sink.to = tall * 0.45))
      later(620, () => {
        sink.to = 0
        sink.v = -220
        flat.v = 7
      })
    }
    const observer = new ResizeObserver(
      // 切走的那一帧，日历已经不在了，尺寸变化还会报一次
      () => el.isConnected && mode === 'perch' && !stand && home(),
    )
    observer.observe(box)
    hand.addEventListener('pointerdown', down)
    hand.addEventListener('pointermove', drag)
    hand.addEventListener('pointerup', release)
    hand.addEventListener('pointercancel', release)
    return () => {
      stop()
      view.stop()
      observer.disconnect()
      waits.forEach(clearTimeout)
      for (const id of [next, nap, blink, hush]) clearTimeout(id)
      handle.current = null
    }
  }, [theme])
  return (
    <>
      <div class="chibi" ref={body} aria-hidden="true" key={theme}>
        <canvas
          ref={canvas}
          style={{
            width: room.w + 'px',
            height: room.h + 'px',
            left: -room.w / 2 + 'px',
            bottom: -room.foot + 'px',
          }}
        />
        <b class="grab" />
      </div>
      <div class={line ? 'bubble on' : 'bubble'} ref={bubble} role="status">
        {line}
      </div>
    </>
  )
}
