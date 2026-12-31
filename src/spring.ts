/** 弹簧：跟着目标走，带惯性，略微过头再弹回。k 越大越快，c 越小越弹。 */
export class Spring {
  v = 0
  to: number
  constructor(
    public x: number,
    public k = 170,
    public c = 18,
  ) {
    this.to = x
  }
  /** 每步不超过 1/120 秒，掉帧时也不会飞出去。返回是否还在动。 */
  step(dt: number) {
    for (let left = Math.min(dt, 0.064); left > 0;) {
      const h = Math.min(left, 1 / 120)
      this.v += (this.k * (this.to - this.x) - this.c * this.v) * h
      this.x += this.v * h
      left -= h
    }
    return !this.still
  }
  get still() {
    return Math.abs(this.v) < 0.004 && Math.abs(this.to - this.x) < 0.0008
  }
  /** 直接停在某处。 */
  set(x: number) {
    this.x = this.to = x
    this.v = 0
  }
}
type Loop = { tick: Tick; last: number; due: number }
/** 返回 false 就停；返回数字表示眼下没什么动静，隔这么多毫秒再叫；其余情况下一帧接着来。 */
type Tick = (dt: number, now: number) => boolean | number | void
const loops = new Set<Loop>()
let frame = 0
let nap = 0
/**
 * 所有动画共用一个节拍。只要有人要下一帧，浏览器就得把整页走一遍，
 * 所以大家都闲着时先睡一会儿，到点再要，静置时省一多半电。
 */
function schedule() {
  if (frame) return
  clearTimeout(nap)
  if (!loops.size) return
  const wait = Math.min(...[...loops].map((l) => l.due)) - performance.now()
  if (wait > 20) nap = window.setTimeout(ask, wait - 12)
  else ask()
}
function ask() {
  frame ||= requestAnimationFrame((now) => {
    frame = 0
    for (const loop of [...loops]) {
      // 差几毫秒到点的一并叫上，免得多走一帧
      if (!loops.has(loop) || loop.due > now + 6) continue
      const dt = Math.max(0, now - loop.last) / 1000
      loop.last = now
      const rest = loop.tick(dt, now)
      if (rest === false) loops.delete(loop)
      else loop.due = typeof rest === 'number' ? now + rest : now
    }
    schedule()
  })
}
/** 逐帧调用。返回用来停下的函数，它的 wake 把正歇着的马上叫起来。 */
export function animate(tick: Tick) {
  const loop = { tick, last: performance.now(), due: 0 }
  loops.add(loop)
  schedule()
  return Object.assign(
    () => {
      loops.delete(loop)
    },
    {
      wake() {
        loop.due = 0
        schedule()
      },
    },
  )
}
/** 元素此刻在不在屏幕里。滚出去以后动画就不必再算。 */
export function onscreen(el: Element) {
  let seen = true
  const watch = new IntersectionObserver(([e]) => (seen = e.isIntersecting), { rootMargin: '80px' })
  watch.observe(el)
  return { seen: () => seen, stop: () => watch.disconnect() }
}
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** 只看松手前一小段的速度，停住再松手就是零。单位：像素每秒。 */
export class Flick {
  private seen: [t: number, x: number, y: number][] = []
  add(e: PointerEvent) {
    this.seen.push([e.timeStamp, e.clientX, e.clientY])
    if (this.seen.length > 12) this.seen.shift()
  }
  speed(now: number) {
    const recent = this.seen.filter(([t]) => now - t < 90)
    if (recent.length < 2) return { x: 0, y: 0 }
    const [a, b] = [recent[0], recent[recent.length - 1]]
    const dt = Math.max(8, b[0] - a[0]) / 1000
    return { x: (b[1] - a[1]) / dt, y: (b[2] - a[2]) / dt }
  }
}
