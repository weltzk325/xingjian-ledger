import type { Theme } from './theme'
import { Spring, animate, calm } from './spring'

interface Point {
  x: number
  y: number
}
/** 鼠标不挡东西，抓在哪就是哪。手机预览里的鼠标当手指用。 */
export const finger = (e: PointerEvent) => e.pointerType !== 'mouse' || self !== top

/** 本来就该握着用的两样：逗猫棒、铅笔。手指握着尾巴，头上那一端离手多远。 */
type Tool = 'gemini' | 'claude'
const reach: Record<Tool, Point> = { gemini: { x: -44, y: -98 }, claude: { x: -46, y: -80 } }
/** 棒头到星星之间的线。铅笔没有线，用的就是笔尖。 */
const string: Record<Tool, number> = { gemini: 15, claude: 0 }
export const holdable = (theme: Theme): theme is Tool => theme !== 'gpt'

/** 手指在这里时，东西在哪。靠左边、靠顶上就收近一点，免得伸出屏幕。 */
export function hook(theme: Theme, hand: Point, roof: number): Point {
  // 彗星没有柄，就在看得见的指尖前面一点
  if (!holdable(theme)) return { x: Math.max(hand.x - 26, 16), y: hand.y - 42 }
  const { x, y } = reach[theme]
  return { x: Math.max(hand.x + x, 34), y: Math.max(hand.y + y, roof) }
}

const unit = 3
const room = { w: 330, h: 330, x: 222, y: 246 }
/** 从手到头，每段到哪儿、什么颜色：亮面、本色、暗面。 */
const wood: Record<Tool, [upto: number, light: string, body: string, dark: string][]> = {
  gemini: [
    [0.42, '#c9b3ff', '#9877e0', '#5f45a0'],
    [0.46, '#fff3cf', '#ffd98a', '#c08d3e'],
    [1, '#ffe9b8', '#e2b673', '#9c6c38'],
  ],
  claude: [
    [0.06, '#f2b7a6', '#e8a08c', '#c57a66'],
    [0.11, '#efe2c6', '#d8c6a4', '#a8936b'],
    [0.86, '#e07a5e', '#c4492e', '#8e2c18'],
    [0.96, '#fbeed6', '#f0dcb8', '#cfae7c'],
    [1, '#8e2c18', '#8e2c18', '#6d1f10'],
  ],
}
const line = '#cdb6ff'
/** 棒头上的毛线结。 */
const cap: Record<Tool, [colour: string, rows: string[]] | undefined> = {
  gemini: ['#cdb6ff', ['.#.', '###', '.#.']],
  claude: undefined,
}

export class Wand {
  private page = document.createElement('canvas')
  private g = this.page.getContext('2d')!
  private out = new Spring(0, 300, 23)
  private tip = { x: new Spring(0, 520, 21), y: new Spring(0, 520, 21) }
  private hand: Point = { x: 0, y: 0 }
  private load?: Point
  private ideal: Point = { x: 0, y: 0 }
  private stop?: ReturnType<typeof animate>
  constructor(
    private layer: HTMLElement,
    private theme: Tool,
  ) {
    this.page.className = 'wand'
    this.page.setAttribute('aria-hidden', 'true')
    Object.assign(this.page.style, { width: room.w + 'px', height: room.h + 'px' })
  }
  /** 握着。ideal 是东西该挂的地方，load 是它这一刻真正在的地方，差多少棒子就弯多少。 */
  hold(hand: Point, ideal: Point, load: Point) {
    Object.assign(this, { hand, ideal, load })
    this.out.to = 1
    if (this.stop) return
    if (calm()) this.out.set(1)
    this.tip.x.set(ideal.x)
    this.tip.y.set(ideal.y - string[this.theme])
    this.layer.append(this.page)
    this.stop = animate((dt) => this.draw(dt))
  }
  /** 松开，或者东西滑掉了：棒头弹回去，再收起来。 */
  drop() {
    if (!this.stop) return
    if (this.load) {
      this.tip.x.v += (this.ideal.x - this.load.x) * 14
      this.tip.y.v -= 420
    }
    this.load = undefined
    this.out.to = 0
    this.stop.wake()
    if (calm()) this.end()
  }
  end() {
    this.stop?.()
    this.stop = undefined
    this.out.set(0)
    this.page.remove()
  }
  private draw(dt: number) {
    const { out, tip, hand, load, ideal, theme, page, g } = this
    out.step(dt)
    if (!out.to && out.x < 0.06) {
      this.end()
      return false
    }
    const rigid = !string[theme]
    const pull = load ? { x: load.x - ideal.x, y: load.y - ideal.y } : { x: 0, y: 0 }
    tip.x.to = ideal.x + pull.x * 0.4
    tip.y.to = ideal.y - string[theme] + pull.y * 0.4
    tip.x.step(dt)
    tip.y.step(dt)
    // 铅笔不会弯，笔尖就在她钳子里
    const end = rigid && load ? load : { x: tip.x.x, y: tip.y.x }
    const dpr = Math.min(3, Math.max(1, Math.round(devicePixelRatio || 1)))
    if (page.height !== room.h * dpr) {
      page.width = room.w * dpr
      page.height = room.h * dpr
    }
    const [left, top] = [Math.round(hand.x) - room.x, Math.round(hand.y) - room.y]
    page.style.transform = `translate3d(${left}px,${top}px,0)`
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, room.w, room.h)
    const cell = (x: number, y: number, colour: string) => {
      g.fillStyle = colour
      g.fillRect(Math.round(x) * unit, Math.round(y) * unit, unit, unit)
    }
    const far = Math.hypot(end.x - hand.x, end.y - hand.y) || 1
    // 尾巴从手指底下露出来一点；逗猫棒先往上走，到头再弯过去
    const back = rigid
      ? { x: hand.x - ((end.x - hand.x) / far) * 24, y: hand.y - ((end.y - hand.y) / far) * 24 }
      : { x: hand.x + 7, y: hand.y + 24 }
    const bend = rigid
      ? { x: (back.x + end.x) / 2, y: (back.y + end.y) / 2 }
      : { x: hand.x + 5, y: end.y + (hand.y - end.y) * 0.06 - 8 }
    const at = (t: number) => ({
      x: ((1 - t) ** 2 * back.x + 2 * t * (1 - t) * bend.x + t * t * end.x - left) / unit,
      y: ((1 - t) ** 2 * back.y + 2 * t * (1 - t) * bend.y + t * t * end.y - top) / unit,
    })
    const long = Math.min(1, Math.max(0, out.x))
    const steps = Math.ceil(far / 2.2) + 12
    let last = at(0)
    for (let i = 1; i <= steps * long; i++) {
      const t = i / steps
      const p = at(t)
      const [, light, body, dark] = wood[theme].find(([upto]) => t <= upto + 1e-6)!
      const flat = Math.abs(p.x - last.x) > Math.abs(p.y - last.y)
      const thick = rigid ? (t > 0.95 ? 1 : t > 0.9 ? 2 : 4) : t < 0.46 ? 3 : 2
      for (let n = 0; n < thick; n++) {
        const off = n - (thick - 1) / 2
        const colour = thick === 1 ? body : !n ? light : n === thick - 1 ? dark : body
        cell(p.x + (flat ? 0 : off), p.y + (flat ? off : 0), colour)
      }
      last = p
    }
    const nose = at(long)
    const knot = cap[theme]
    if (knot && long > 0.5)
      knot[1].forEach((row, r) =>
        [...row].forEach((c, i) => c === '#' && cell(nose.x + i - 1, nose.y + r - 1, knot[0])),
      )
    if (rigid) return
    // 线：挂着东西时绷直，空着时垂下来
    const to = load
      ? { x: (load.x - left) / unit, y: (load.y - top) / unit }
      : { x: nose.x - tip.x.v / 260, y: nose.y + (string[theme] / unit) * 1.6 }
    const n = Math.ceil(Math.max(Math.abs(to.x - nose.x), Math.abs(to.y - nose.y), 1))
    for (let i = 1; i <= n; i++)
      cell(nose.x + ((to.x - nose.x) * i) / n, nose.y + ((to.y - nose.y) * i) / n, line)
  }
}
