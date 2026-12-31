import { Halo, type Cloth } from './field'
import { animate, calm, Spring } from './spring'

type Node = { y: number; v: number; load: number }
type Cell = {
  body: HTMLElement
  /** 吊在线下面的牌子或星星。 */
  hang: HTMLElement
  row: number
  col: number
  x: number
  y: number
  size: Spring
  /** 上一帧写下的样式，没变就不再写，省电。 */
  last: string
}
/** 线从格子上沿往下多少像素。数字骑在线上，牌子吊在线下。 */
export const level = 19

/**
 * Gemini 的日历：每一周是一根绷着的毛线，日期骑在上面，账单吊在下面。
 * 一根线七个节点，左右邻居互相牵着，两头钉在窗框上，所以按一下、踩一脚，整根线都会颤。
 */
export class Yarn implements Cloth {
  private cells: Cell[] = []
  private rows: {
    nodes: Node[]
    dx: Spring
    swing: Spring
    lines: SVGPathElement[]
    last: string
  }[] = []
  private waves: { at: number; row: number; col: number; v: number }[] = []
  private lens?: { x: number; y: number }
  private drag?: { x: number; by: number }
  private halo: Halo
  private held?: Cell
  private clock = 0
  private wide = 1
  private tall = 1
  private stop?: () => void
  private still = calm()
  constructor(
    private grid: HTMLElement,
    mark: HTMLElement,
  ) {
    this.halo = new Halo(mark, this.still)
  }

  measure() {
    const { grid } = this
    this.wide = grid.clientWidth
    const lines = [...grid.querySelectorAll<SVGGElement>('.yarn g')]
    this.tall = grid.clientHeight / Math.max(1, lines.length)
    this.rows = lines.map((g, i) => ({
      ...(this.rows[i] ?? {
        nodes: Array.from({ length: 7 }, () => ({ y: 0, v: 0, load: 0 })),
        dx: new Spring(0, 150 - i * 9, 15),
        swing: new Spring(0, 95, 3.4),
      }),
      lines: [...g.querySelectorAll('path')],
      last: '',
    }))
    this.cells = [...grid.querySelectorAll<HTMLElement>('.cell')].map((cell, i) => {
      const [x, y] = [cell.offsetLeft + cell.offsetWidth / 2, cell.offsetTop]
      const body = cell.firstElementChild as HTMLElement
      return {
        body,
        hang: body.lastElementChild as HTMLElement,
        row: Math.round(y / this.tall),
        col: Math.floor((x / this.wide) * 7),
        x,
        y: y + cell.offsetHeight / 2,
        size: this.cells[i]?.size ?? new Spring(1, 330, 11),
        last: '',
      }
    })
    this.run()
  }
  focus(index: number | undefined) {
    const cell = index === undefined ? undefined : this.cells[index]
    this.halo.focus(cell)
    this.run()
  }
  press(index: number) {
    this.held = this.cells[index]
    this.run()
  }
  ripple(index: number, power = 1) {
    const from = this.cells[index]
    if (!from || this.still) return
    from.size.v += 7 * power
    // 自己那根弹得最狠，上下几根跟着颤，离得越远越晚越轻
    this.rows.forEach((_, row) => {
      const far = Math.abs(row - from.row)
      this.waves.push({
        at: this.clock + far * 0.055,
        row,
        col: from.col,
        v: (230 * power) / (1 + far * 1.7),
      })
    })
    this.run()
  }
  look(x: number, y: number) {
    this.lens = { x, y }
    this.run()
  }
  pull(x: number, by: number) {
    this.drag = { x, by }
    this.run()
  }
  release() {
    this.lens = this.drag = this.held = undefined
    this.run()
  }
  enter(side: number) {
    this.release()
    if (this.still) return
    // 新的一月是一根接一根被拽进来的
    this.rows.forEach((row, i) => {
      row.dx.x = side * this.wide * (0.75 + i * 0.16)
      row.dx.v = -side * 500
      for (const node of row.nodes) node.v += 60 * Math.random() - 30
    })
    this.run()
  }
  /** 线上的一点此刻在哪，以格子区左上角为原点。 */
  spot(row: number, col: number) {
    const line = this.rows[row]
    const x = ((col + 0.5) / 7) * this.wide
    if (!line) return { x, y: 0 }
    return { x: x + line.dx.x, y: this.base(row, col) + line.nodes[col].y }
  }
  /** 有东西落在线上：砸一下，再一直压着。weight 为 0 时离开。 */
  weigh(row: number, col: number, weight: number, hit = 0) {
    const node = this.rows[row]?.nodes[col]
    if (!node) return
    node.load = weight
    node.v += hit
    this.run()
  }
  /** 不动时线自己垂下来的弧度。 */
  private base(row: number, col: number) {
    return row * this.tall + level + 4 * (1 - ((col - 3) / 4) ** 2)
  }
  private run() {
    if (this.still) {
      for (const n of this.rows.flatMap((r) => r.nodes)) n.y = 0
      this.halo.jump()
      this.draw()
      return
    }
    this.stop ??= animate((dt) => this.tick(Math.min(dt, 0.05)))
  }
  private tick(dt: number) {
    this.clock += dt
    this.waves = this.waves.filter((w) => {
      if (w.at > this.clock) return true
      const node = this.rows[w.row]?.nodes[w.col]
      if (node) node.v += w.v
      return false
    })
    let moving = this.waves.length > 0 || !!this.lens || !!this.drag || !!this.held
    this.rows.forEach((row, r) => {
      // 横着拖：手指所在那根最跟手，别的慢半拍
      row.dx.to = this.drag ? this.drag.by * (1 - 0.07 * r) : 0
      const before = row.dx.v
      if (row.dx.step(dt)) moving = true
      row.swing.v += (before - row.dx.v) * 0.004
      row.swing.step(dt)
      // 晃到看不出来就算停了，不为最后那一丝颤动多算一两秒
      if (Math.abs(row.swing.v) > 0.06 || Math.abs(row.swing.x) > 0.008) moving = true
      const { nodes } = row
      for (let left = dt; left > 0; left -= 1 / 240) {
        const h = Math.min(left, 1 / 240)
        const force = nodes.map((node, i) => {
          const [a, b] = [nodes[i - 1]?.y ?? 0, nodes[i + 1]?.y ?? 0]
          let push = 1100 * (a + b - 2 * node.y) - 70 * node.y - 4.6 * node.v + node.load * 4800
          if (this.held?.row === r && this.held.col === i) push += 4200
          if (this.lens) {
            const dx = ((i + 0.5) / 7) * this.wide - this.lens.x
            const dy = this.base(r, i) - this.lens.y
            push += 2600 * Math.sign(dy || 1) * Math.exp(-(dx * dx + dy * dy) / 3200)
          }
          return push
        })
        nodes.forEach((node, i) => {
          node.v += force[i] * h
          node.y = Math.max(-34, Math.min(34, node.y + node.v * h))
        })
      }
      if (nodes.some((n) => Math.abs(n.v) > 6)) moving = true
    })
    for (const c of this.cells) {
      let size = c === this.held ? 0.88 : 1
      if (this.lens) {
        const far = Math.hypot(c.x - this.lens.x, c.y - this.lens.y)
        size = 1 + 0.36 * Math.exp(-((far / 42) ** 2))
      }
      c.size.to = size
      if (c.size.step(dt)) moving = true
    }
    if (this.halo.step(dt)) moving = true
    this.draw()
    if (!moving) this.stop = undefined
    return moving
  }
  private draw() {
    this.rows.forEach((row, r) => {
      // 两头钉在窗框外面一点，中间用平滑曲线穿过七个节点
      const at = [
        [-14, r * this.tall + level - 3],
        ...row.nodes.map((n, i) => [((i + 0.5) / 7) * this.wide + row.dx.x, this.base(r, i) + n.y]),
        [this.wide + 14, r * this.tall + level - 3],
      ].filter(([x], i) => i % 8 === 0 || (x > -10 && x < this.wide + 10))
      let d = `M${at[0][0]} ${at[0][1].toFixed(1)}`
      for (let i = 0; i < at.length - 1; i++) {
        const [a, b, c, e] = [at[i - 1] ?? at[i], at[i], at[i + 1], at[i + 2] ?? at[i + 1]]
        const k = 1 / 6
        d +=
          `C${(b[0] + (c[0] - a[0]) * k).toFixed(1)} ${(b[1] + (c[1] - a[1]) * k).toFixed(1)}` +
          ` ${(c[0] - (e[0] - b[0]) * k).toFixed(1)} ${(c[1] - (e[1] - b[1]) * k).toFixed(1)}` +
          ` ${c[0].toFixed(1)} ${c[1].toFixed(1)}`
      }
      if (d === row.last) return
      row.last = d
      for (const line of row.lines) line.setAttribute('d', d)
    })
    for (const c of this.cells) {
      const row = this.rows[c.row]
      if (!row) continue
      const node = row.nodes[c.col]
      const y = node.y + 4 * (1 - ((c.col - 3) / 4) ** 2)
      // 线往哪边斜，吊着的东西就往哪边荡
      const slope = (row.nodes[c.col + 1]?.y ?? 0) - (row.nodes[c.col - 1]?.y ?? 0)
      const turn = Math.max(-0.7, Math.min(0.7, row.swing.x - slope * 0.012 + node.v * 0.0006))
      const move = `translate3d(${row.dx.x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${c.size.x.toFixed(3)})`
      const swing = `${turn.toFixed(2)}rad`
      if (move + swing === c.last) continue
      c.last = move + swing
      c.body.style.transform = move
      c.hang.style.rotate = swing
    }
  }
  dispose() {
    this.stop?.()
  }
}
