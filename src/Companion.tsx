import { createContext } from 'preact'
import { ChevronRight } from 'lucide-preact'
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { casts, faces, fill, resting, type Cue, type Facts, type Mood } from './mood'
import type { Theme } from './theme'

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const sample = <T,>(list: T[], last?: T) => {
  const rest = list.length > 1 ? list.filter((x) => x !== last) : list
  return rest[Math.floor(Math.random() * rest.length)]
}
const pace = 30
/** 当前主题。弹窗里的立绘靠它知道该由谁出场，关掉互动时为空。 */
export const Stage = createContext<Theme | undefined>(undefined)

/** 管理立绘的神态：平时跟着状态走，有事时短暂反应，再回到平时。 */
export function useCompanion(
  theme: Theme | undefined,
  state: { hide: boolean; hour: number; dry: boolean },
) {
  const cast = theme && casts[theme]
  const [act, play] = useState<{ mood: Mood; line: string; long?: string }>()
  const [blink, close] = useState(false)
  const timer = useRef(0)
  const taps = useRef<number[]>([])
  const rest = resting(state)
  const mood = act?.mood ?? rest
  function react(cue: Cue | 'zap' | 'fib', facts: Facts = {}, ms = 4800) {
    const part = cast?.[cue]
    if (!part) return
    const { mood, lines, long } = part
    const line = sample(
      lines.map((l) => fill(l, facts)),
      act?.line,
    )
    // 几句短的各有各的下文时，按位置对应，否则随机挑一段
    const more =
      lines.length > 1
        ? long?.[lines.findIndex((l) => fill(l, facts) === line)]
        : long && sample(long)
    play({ mood, line, long: more && fill(more, facts) })
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => play(undefined), ms)
  }
  /** 展开长篇时不再自动收起。 */
  function hold() {
    clearTimeout(timer.current)
  }
  function hush() {
    clearTimeout(timer.current)
    play(undefined)
  }
  /** 第一下先说正事：设了预算时告诉你今天还能花多少，接着戳才是闲聊。连戳三下各有各的反应。 */
  function poke(allowance?: number) {
    const now = Date.now()
    taps.current = [...taps.current.filter((t) => now - t < 4000), now]
    const count = taps.current.length
    if (count === 1 && allowance) react('hint', { today: String(allowance) })
    else if (count === 3 && cast?.fib) react('fib')
    else if (count === 3 && state.dry && cast?.zap) react('zap')
    else react(count > 4 ? 'pester' : 'poke')
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    clearTimeout(timer.current)
    play(undefined)
    if (cast && !state.hide && state.hour < 5) react('night', { hour: String(state.hour || 12) })
  }, [cast])
  // 睁着眼时偶尔眨一下
  const open =
    !!cast &&
    !['hide', 'over', 'sleepy', 'smile', 'blink', 'zap', 'fluster', 'yield'].includes(mood)
  useEffect(() => {
    if (!open || calm()) return
    let id = 0
    const wait = () => {
      id = window.setTimeout(
        () => {
          close(true)
          id = window.setTimeout(() => {
            close(false)
            wait()
          }, 150)
        },
        3500 + Math.random() * 5000,
      )
    }
    wait()
    return () => {
      clearTimeout(id)
      close(false)
    }
  }, [open])
  return {
    mood: blink ? ('blink' as const) : mood,
    line: act?.line,
    long: act?.long,
    react,
    poke,
    hush,
    hold,
    cast,
  }
}
export type Companion = ReturnType<typeof useCompanion>

/** 底部一行：她的短句，加上修改与撤销。长篇折叠着，点「已思考」才展开，字一个个出来。 */
export function Speech({
  line,
  long,
  hold,
  close,
  edit,
  undo,
}: {
  line: string
  long?: string
  hold: () => void
  close: () => void
  edit?: () => void
  undo?: () => void
}) {
  const theme = useContext(Stage)
  const [open, expand] = useState(false)
  const [shown, type] = useState(0)
  useEffect(() => {
    if (!open || !long || shown >= long.length) return
    if (calm()) {
      type(long.length)
      return
    }
    // 标点处稍停
    const wait = '，。；：？'.includes(long[shown - 1]) ? pace * 4 : pace
    const id = window.setTimeout(() => type(shown + 1), wait)
    return () => clearTimeout(id)
  }, [open, shown, long])
  return (
    <div class="talk" role="status">
      <div class="brief">
        <button class="say" onClick={close}>
          {line}
        </button>
        {edit && (
          <button class="text" onClick={edit}>
            修改
          </button>
        )}
        {undo && (
          <button class="text" onClick={undo}>
            撤销
          </button>
        )}
      </div>
      {long && (
        <button
          class="thought"
          aria-expanded={open}
          onClick={() => {
            if (open) close()
            else {
              hold()
              expand(true)
            }
          }}
        >
          {theme === 'gemini'
            ? '显示思路'
            : theme === 'claude'
              ? '没说出口的'
              : `已思考 ${Math.round(long.length / 6)} 秒`}
          <ChevronRight size={13} />
        </button>
      )}
      {open && long && (
        <p class="long" onClick={() => type(long.length)}>
          <span>{long.slice(0, shown)}</span>
          <span class="unsaid">{long.slice(shown)}</span>
        </p>
      )}
    </div>
  )
}
/** 首页画面：定稿原图打底，表情只叠改动的那一块，周围一个像素都不动。 */
export function Scene({
  theme,
  mood,
  close,
  spent,
  days,
  today,
  last,
}: {
  theme: Theme
  mood: Mood
  /** 有反应时镜头推近，表情和手势在手机上才看得清。 */
  close: boolean
  /** 预算用掉的比例，那颗星随它变暗：龙娘的在掌心，猫娘的是天上的双子星。 */
  spent: number
  /** 当月记过账的日子。 */
  days: Set<number>
  today: number
  last: number
}) {
  const marks = useMemo(
    () =>
      Array.from({ length: last }, (_, i) => {
        const a = ((i + 0.5) / last) * Math.PI * 2 - Math.PI * 0.62
        return { day: i + 1, x: 100 + 88 * Math.cos(a), y: 60 + 30 * Math.sin(a) }
      }),
    [last],
  )
  return (
    <i class="home live">
      <span class={'cam' + (close ? ' close' : '') + (mood === 'zap' ? ' zapped' : '')}>
        {faces(theme).map((m) => (
          <img
            key={m}
            class={m === mood ? 'face-patch on' : 'face-patch'}
            src={`./${theme}-face-${m}.webp`}
            fetchpriority="low"
            alt=""
          />
        ))}
        <span class="palm" style={{ '--spent': String(spent) }}>
          <b />
          <svg viewBox="0 0 200 120">
            <ellipse cx="100" cy="60" rx="88" ry="30" />
            {marks.map(({ day, x, y }) => (
              <circle
                key={day}
                cx={x}
                cy={y}
                r={day === today ? 3.4 : days.has(day) ? 2.2 : 1}
                class={day === today ? 'now' : days.has(day) ? 'lit' : ''}
              />
            ))}
          </svg>
        </span>
        {mood === 'zap' && (
          <svg class="spark" viewBox="0 0 100 100">
            <path d="M50 38V22M62 50H78M50 62V76M38 50H22M59 41L66 34M41 59L35 65" />
          </svg>
        )}
      </span>
    </i>
  )
}
/** 记完账，一颗星从按钮飞到她那里。 */
export function sendStar() {
  if (calm()) return
  const from = [...document.querySelectorAll('.new')].find((e) => e.getClientRects().length)
  const to = document.querySelector('.palm')
  if (!from || !to) return
  const a = from.getBoundingClientRect()
  const b = to.getBoundingClientRect()
  if (b.bottom < 0) return
  const star = document.createElement('i')
  star.className = 'flying'
  document.querySelector('.root')!.append(star)
  const x0 = a.left + a.width / 2
  const y0 = a.top
  const x1 = b.left + b.width / 2
  const y1 = b.top + b.height / 2
  const at = (x: number, y: number, s: number) => `translate(${x}px, ${y}px) scale(${s})`
  star
    .animate(
      [
        { transform: at(x0, y0, 0.4), opacity: 0 },
        { transform: at(x0 + (x1 - x0) * 0.25 - 30, y0 + (y1 - y0) * 0.55, 1.1), opacity: 1 },
        { transform: at(x1, y1, 0.7), opacity: 1 },
      ],
      { duration: 900, easing: 'cubic-bezier(.3,.1,.2,1)' },
    )
    .finished.catch(() => {})
    .then(() => {
      star.remove()
      to.animate([{ filter: 'brightness(2.4)' }, { filter: 'none' }], { duration: 700 })
    })
}
/** 删除、恢复这类收不回来的操作，她抱着账本拦一下。 */
export function Plead() {
  const theme = useContext(Stage)
  const cast = theme && casts[theme]
  if (!cast) return null
  return (
    <div class="plead">
      <img src={`./${theme}-plead.webp`} alt="" width={960} height={860} />
      <p>{cast.plead.lines[0]}</p>
    </div>
  )
}
