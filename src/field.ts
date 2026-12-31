import { animate, calm, Spring } from './spring'

/** 方格铺到圆镜片上：中间舒展，越靠边越弯、越小，像隔着一块凸透镜看。 */
export function refract(u: number, v: number) {
  const [a, b] = [Math.min(1, u * u), Math.min(1, v * v)]
  const x = u * Math.sqrt(1 - b / 2)
  const y = v * Math.sqrt(1 - a / 2)
  return { x, y, size: Math.max(0.3, 1.08 - 0.3 * (x * x + y * y)) }
}

/** 日历的一块料子：格子怎么挂着、怎么弹，各主题不同，用法一样。 */
export interface Cloth {
  measure(): void
  focus(index: number | undefined): void
  press(index: number): void
  ripple(index: number, power?: number): void
  look(x: number, y: number): void
  pull(x: number, by: number): void
  release(): void
  enter(side: number, style: 'slide' | 'drop' | 'pop'): void
  dispose(): void
}

/** 选中框：自己滑到那一格，路上被拉长。 */
export class Halo {
  private x = new Spring(0, 300, 20)
  private y = new Spring(0, 300, 20)
  private on = false
  constructor(
    private mark: HTMLElement,
    private still: boolean,
    /** 在这一点上该有多大。 */
    private bend: (x: number, y: number) => number = () => 1,
  ) {}
  focus(at: { x: number; y: number } | undefined) {
    this.mark.style.opacity = at ? '1' : '0'
    if (at) {
      this.x.to = at.x
      this.y.to = at.y
      if (!this.on || this.still) this.jump()
    }
    this.on = !!at
  }
  jump() {
    const [x, y] = [this.x.to, this.y.to]
    this.x.set(x)
    this.y.set(y)
    this.mark.style.transform = `translate3d(${x}px,${y}px,0) scale(${this.bend(x, y)})`
  }
  step(dt: number) {
    const { x, y } = this
    const a = x.step(dt)
    const b = y.step(dt)
    const speed = Math.hypot(x.v, y.v)
    const long = 1 + Math.min(0.5, speed / 1500)
    const turn = speed > 20 ? Math.atan2(y.v, x.v) : 0
    const size = this.bend(x.x, y.x)
    this.mark.style.transform = `translate3d(${x.x.toFixed(2)}px,${y.x.toFixed(2)}px,0) rotate(${turn.toFixed(3)}rad) scale(${(long * size).toFixed(3)},${(size / Math.sqrt(long)).toFixed(3)}) rotate(${(-turn).toFixed(3)}rad)`
    return a || b
  }
}

type Cell = {
  el: HTMLElement
  x: number
  y: number
  /** 镜片里的位置，以镜心为原点，边缘为 1。 */
  u: number
  v: number
  size: Spring
  dx: Spring
  dy: Spring
}
/**
 * 日历格子的弹性场。每一格挂在自己的弹簧上：点下去陷进去，弹力像水波一样往外传；
 * 手指按住时附近的格子鼓起来让开；横着拖时离手越远的跟得越慢，松手一起荡回来。
 */
export class Field implements Cloth {
  private cells: Cell[] = []
  private waves: { at: number; cell: Cell; power: number; ux: number; uy: number }[] = []
  private lens?: { x: number; y: number }
  private drag?: { x: number; by: number }
  private halo: Halo
  private clock = 0
  private stop?: () => void
  private still = calm()
  constructor(
    private grid: HTMLElement,
    mark: HTMLElement,
    /** 弹得多软，越小越晃。 */
    private damp: number,
    /** 圆镜片的半径占格子区宽度的多少。不给就是平的。 */
    private lensed = 0,
  ) {
    this.halo = new Halo(mark, this.still, (x, y) => this.bend(x, y))
  }

  /** 换了月份或重新排版后，重新认一遍格子。 */
  measure() {
    const found = [...this.grid.querySelectorAll<HTMLElement>('.cell')]
    this.cells = found.map((cell, i) => {
      const el = cell.firstElementChild as HTMLElement
      const old = this.cells[i]
      const at = {
        el,
        x: cell.offsetLeft + cell.offsetWidth / 2,
        y: cell.offsetTop + cell.offsetHeight / 2,
        u: +(cell.dataset.u ?? 0),
        v: +(cell.dataset.v ?? 0),
      }
      return old
        ? Object.assign(old, at)
        : {
            ...at,
            size: new Spring(1, 330, this.damp),
            dx: new Spring(0, 250, this.damp + 2),
            dy: new Spring(0, 250, this.damp + 2),
          }
    })
  }
  focus(index: number | undefined) {
    this.halo.focus(index === undefined ? undefined : this.cells[index])
    this.run()
  }
  press(index: number) {
    const cell = this.cells[index]
    if (cell) cell.size.to = 0.8
    this.run()
  }
  /** 从这一格荡开一圈。 */
  ripple(index: number, power = 1) {
    const from = this.cells[index]
    if (!from || this.still) return
    for (const cell of this.cells) {
      const [dx, dy] = [cell.x - from.x, cell.y - from.y]
      const far = Math.hypot(dx, dy)
      this.waves.push({
        at: this.clock + far / 620,
        cell,
        power: power * Math.exp(-far / 150),
        ux: far ? dx / far : 0,
        uy: far ? dy / far : 0,
      })
    }
    this.run()
  }
  look(x: number, y: number) {
    this.lens = { x, y }
    this.run()
  }
  /** 横着拖了多少。x 是手指在格子区里的位置。 */
  pull(x: number, by: number) {
    this.drag = { x, by }
    this.run()
  }
  release() {
    this.lens = undefined
    this.drag = undefined
    for (const cell of this.cells) cell.size.to = 1
    this.run()
  }
  /** 新的一月进来。side 为 1 从右边来，-1 从左边来；drop 时从上面掉下来。 */
  enter(side: number, style: 'slide' | 'drop' | 'pop') {
    this.release()
    if (this.still) return
    const wide = this.grid.clientWidth
    for (const cell of this.cells) {
      const lag = side > 0 ? cell.x / wide : 1 - cell.x / wide
      if (style === 'slide') {
        cell.dx.x = side * (90 + 150 * lag)
        cell.dx.v = -side * 300
        cell.size.x = 0.6
      } else if (style === 'drop') {
        cell.dy.x = -(60 + 150 * Math.random() + cell.y * 0.5)
        cell.dx.x = side * 40 * Math.random()
        cell.size.x = 0.4 + 0.3 * Math.random()
      } else cell.size.x = 0.55 + 0.25 * (1 - lag)
    }
    this.run()
  }
  /** 选中框在镜片边上也跟着变小。 */
  private bend(x: number, y: number) {
    if (!this.lensed) return 1
    const r = this.grid.clientWidth * this.lensed
    const far = (x - this.grid.clientWidth / 2) ** 2 + (y - this.grid.clientHeight / 2) ** 2
    return Math.max(0.3, 1.08 - (0.3 * far) / (r * r))
  }
  private run() {
    if (this.still) {
      for (const c of this.cells)
        c.el.style.transform = this.lensed ? `scale(${refract(c.u, c.v).size})` : ''
      this.halo.jump()
      return
    }
    this.stop ??= animate((dt) => this.tick(Math.min(dt, 0.05)))
  }
  private tick(dt: number) {
    this.clock += dt
    this.waves = this.waves.filter((w) => {
      if (w.at > this.clock) return true
      w.cell.size.to = 1
      w.cell.size.v += 9 * w.power
      w.cell.dx.v += w.ux * 210 * w.power
      w.cell.dy.v += w.uy * 210 * w.power
      return false
    })
    let moving = this.waves.length > 0 || !!this.lens || !!this.drag
    for (const c of this.cells) {
      let [tx, ty] = [0, 0]
      if (this.lens) {
        const [dx, dy] = [c.x - this.lens.x, c.y - this.lens.y]
        const far = Math.hypot(dx, dy) || 1
        c.size.to = 1 + 0.42 * Math.exp(-((far / 44) ** 2))
        const push = 9 * Math.exp(-((far / 78) ** 2)) * Math.min(1, far / 26)
        tx = (dx / far) * push
        ty = (dy / far) * push
      } else if (this.drag) {
        const far = Math.abs(c.x - this.drag.x)
        tx = this.drag.by * (1 - Math.min(0.34, far / 700))
        c.dx.k = 420 - Math.min(270, far * 1.1)
      }
      if (!this.lens && c.size.to !== 0.8 && c.size.to !== 1) c.size.to = 1
      if (!this.drag) c.dx.k = 250
      c.dx.to = tx
      c.dy.to = ty
      const a = c.size.step(dt)
      const b = c.dx.step(dt)
      const d = c.dy.step(dt)
      if (a || b || d) moving = true
      const s = Math.max(0.3, c.size.x)
      // 被推着走时顺着方向略微拉长
      if (this.lensed) {
        // 整片天在球面上转：往边上走的变小、变弯，转出镜片
        const r = this.grid.clientWidth * this.lensed
        const from = refract(c.u, c.v)
        const to = refract(c.u + c.dx.x / r, c.v + c.dy.x / r)
        c.el.style.transform = `translate3d(${((to.x - from.x) * r).toFixed(2)}px,${((to.y - from.y) * r).toFixed(2)}px,0) scale(${(s * to.size).toFixed(4)})`
        continue
      }
      const skew = Math.max(-0.22, Math.min(0.22, c.dx.v / 2600))
      c.el.style.transform = `translate3d(${c.dx.x.toFixed(2)}px,${c.dy.x.toFixed(2)}px,0) skewX(${(-skew).toFixed(3)}rad) scale(${s.toFixed(4)})`
    }
    // 连线跟着格子走，走远了先淡掉，停稳再接上
    const middle = this.cells[15]
    const links = this.grid.querySelector<SVGElement>('.links')
    if (links && middle) {
      const [dx, dy] = [middle.dx.x, middle.dy.x]
      links.style.transform = `translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0)`
      links.style.opacity = Math.max(0, 1 - Math.hypot(dx, dy) / 70).toFixed(2)
    }
    if (this.halo.step(dt)) moving = true
    if (!moving) this.stop = undefined
    return moving
  }
  dispose() {
    this.stop?.()
  }
}
