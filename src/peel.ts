import { animate, calm, Spring } from './spring'

type Point = [x: number, y: number]
/** 多边形被一条直线切开，留下 n 指向的反面。 */
function cut(shape: Point[], m: Point, n: Point) {
  const side = ([x, y]: Point) => (x - m[0]) * n[0] + (y - m[1]) * n[1]
  const kept: Point[] = []
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length]
    const [p, q] = [side(a), side(b)]
    if (p <= 0) kept.push(a)
    if (p * q < 0) {
      const t = p / (p - q)
      kept.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  })
  return kept
}
const polygon = (shape: Point[], dx = 0, dy = 0) =>
  shape.length > 2
    ? `polygon(${shape.map(([x, y]) => `${(x + dx).toFixed(1)}px ${(y + dy).toFixed(1)}px`).join()})`
    : 'polygon(0 0, 0 0, 0 0)'

/**
 * 把一页纸从下角掀起来。纸角被捏到哪，折线就在纸角原位与现位的正中间；
 * 折线外的部分翻过来，露出背面。撕下以后整页卷过去，上沿崩落几片碎屑。
 */
export class Peel {
  private back: HTMLElement
  private shade: HTMLElement
  private wide: number
  private tall: number
  private corner: Point
  private x: Spring
  private y: Spring
  private stop?: () => void
  constructor(
    private host: HTMLElement,
    /** 正被掀起的那一页，已经是一份拷贝。 */
    private page: HTMLElement,
    /** 从哪边掀：1 是右下角，-1 是左下角。 */
    private side: number,
  ) {
    this.wide = host.clientWidth
    this.tall = host.clientHeight
    this.corner = [side > 0 ? this.wide : 0, this.tall]
    this.x = new Spring(this.corner[0], 210, 22)
    this.y = new Spring(this.corner[1], 210, 22)
    this.shade = document.createElement('div')
    this.shade.className = 'peel-shade'
    this.back = document.createElement('div')
    this.back.className = 'peel-back'
    // 连着撕几页时，先撕的在上面
    host.prepend(this.shade, page, this.back)
    this.draw()
  }
  /** 手指横着拖了 by，竖着拖了 lift。 */
  drag(by: number, lift: number) {
    this.stop?.()
    const pull = Math.max(0, -by * this.side)
    this.x.to = this.corner[0] - this.side * (26 + pull * 1.35)
    this.y.to = this.corner[1] - 18 - pull * 0.5 + Math.max(-60, Math.min(20, lift * 0.6))
    this.x.k = this.y.k = 900
    this.x.c = this.y.c = 52
    this.run()
  }
  /** 松手：go 为真就撕走，否则弹回去贴平。 */
  finish(go: boolean, done: () => void) {
    if (go) {
      this.x.to = this.corner[0] - this.side * this.wide * 2.5
      this.y.to = this.tall * -0.3
      this.x.k = this.y.k = 46
      this.x.c = this.y.c = 11
      this.crumbs()
    } else {
      this.x.to = this.corner[0]
      this.y.to = this.corner[1]
      this.x.k = this.y.k = 230
      this.x.c = this.y.c = 17
    }
    this.run(() => {
      const left = this.x.x * this.side
      const flat = Math.hypot(this.x.x - this.corner[0], this.y.x - this.corner[1]) < 2
      if (go ? left > (this.corner[0] - this.side * this.wide * 2.2) * this.side : !flat)
        return false
      // 先让底下换回来，下一帧再收走这张
      done()
      requestAnimationFrame(() => this.remove())
      return true
    })
  }
  remove() {
    this.stop?.()
    for (const el of [this.shade, this.page, this.back]) el.remove()
  }
  private run(over: () => boolean = () => false) {
    this.stop?.()
    this.stop = animate((dt) => {
      const a = this.x.step(dt)
      const b = this.y.step(dt)
      this.draw()
      if (over()) return false
      return a || b
    })
  }
  private draw() {
    const [w, h] = [this.wide, this.tall]
    const [px, py] = [this.x.x, this.y.x]
    const [dx, dy] = [this.corner[0] - px, this.corner[1] - py]
    const far = Math.hypot(dx, dy)
    const sheet: Point[] = [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ]
    if (far < 1) {
      this.page.style.clipPath = ''
      this.back.style.clipPath = this.shade.style.clipPath = polygon([])
      return
    }
    const n: Point = [dx / far, dy / far]
    const m: Point = [(this.corner[0] + px) / 2, (this.corner[1] + py) / 2]
    this.page.style.clipPath = polygon(cut(sheet, m, n))
    const gone = cut(sheet, m, [-n[0], -n[1]])
    // 折过去的那块沿折线镜像
    const flap = gone.map(([x, y]): Point => {
      const d = 2 * ((x - m[0]) * n[0] + (y - m[1]) * n[1])
      return [x - d * n[0], y - d * n[1]]
    })
    // 背面这一层比纸大一圈，折过去的部分才画得下
    const [ox, oy] = [w, h]
    this.back.style.clipPath = polygon(flap, ox, oy)
    // 渐变从折线往纸角走：折线处最亮，往里一道暗影，像卷着的筒
    const [bw, bh] = [w * 3, h * 3]
    const turn = Math.atan2(-n[0], n[1])
    const long = Math.abs(bw * Math.sin(turn)) + Math.abs(bh * Math.cos(turn))
    const at = (m[0] + ox - bw / 2) * -n[0] + (m[1] + oy - bh / 2) * -n[1] + long / 2
    const curl = Math.min(64, far * 0.3)
    this.back.style.backgroundImage =
      `linear-gradient(${turn.toFixed(4)}rad,#d9c09c ${(at - 1).toFixed(1)}px,#fff6e6 ${(at + curl * 0.3).toFixed(1)}px,` +
      `#ecd9bd ${(at + curl * 0.78).toFixed(1)}px,#f6ead6 ${(at + curl * 1.3).toFixed(1)}px,#fbf3e4 ${(at + curl * 3).toFixed(1)}px)`
    // 投在下一页上的影子
    this.shade.style.clipPath = polygon(gone)
    const down = Math.atan2(n[0], -n[1])
    const span = Math.abs(w * Math.sin(down)) + Math.abs(h * Math.cos(down))
    const from = (m[0] - w / 2) * n[0] + (m[1] - h / 2) * n[1] + span / 2
    this.shade.style.backgroundImage = `linear-gradient(${down.toFixed(4)}rad,#4a2f1c70 ${from.toFixed(1)}px,#4a2f1c1f ${(from + 26).toFixed(1)}px,transparent ${(from + 70).toFixed(1)}px)`
  }
  /** 上沿撕开时崩下来的纸屑。 */
  private crumbs() {
    if (calm()) return
    for (let i = 0; i < 9; i++) {
      const bit = document.createElement('i')
      bit.className = 'crumb'
      bit.style.left = 8 + Math.random() * 84 + '%'
      bit.style.width = 5 + Math.random() * 9 + 'px'
      bit.style.height = 4 + Math.random() * 6 + 'px'
      this.host.append(bit)
      const [x, turn] = [(Math.random() - 0.5) * 90, (Math.random() - 0.5) * 900]
      bit.animate(
        [
          { transform: 'none', opacity: 0 },
          {
            transform: `translate(${x * 0.3}px,-14px) rotate(${turn * 0.2}deg)`,
            opacity: 1,
            offset: 0.18,
          },
          { transform: `translate(${x}px,190px) rotate(${turn}deg)`, opacity: 0 },
        ],
        {
          duration: 900 + Math.random() * 500,
          delay: 90 + Math.random() * 160,
          easing: 'cubic-bezier(.3,.1,.7,1)',
          fill: 'both',
        },
      ).onfinish = () => bit.remove()
    }
  }
}
