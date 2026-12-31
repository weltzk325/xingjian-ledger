import { h, render } from 'preact'
import type { Period } from './period'
import { load, outline, scenes, type Dot } from './picture'
import { paint, type Pose } from './pixel'
import { chinese, figureOf } from './report'
import { aside, heading, spoken, type Fact, type Look, type Mark, type Part } from './share'
import { sprites } from './sprites'
import type { Theme } from './theme'
import { iconOf } from './ui'

const W = 1080
/** 朋友圈用 3:4，状态和小红书用 9:16。 */
export const tall = { '3:4': 1440, '9:16': 1920 }
export type Order = {
  look: Look
  theme: Theme
  period: Period
  today: string
  size: keyof typeof tall
  /** 右下角写不写应用名。 */
  sign: boolean
  /** 她说不说话。 */
  talk: boolean
  facts: Fact[]
  /** 每天的图标，已经去掉用户点掉的。 */
  days: Map<string, Mark[]>
  parts: Part[]
  colors: Map<string, string>
  /** 这一年里画面取哪个月。 */
  month: number
}
type Text = {
  size: number
  color?: string
  align?: CanvasTextAlign
  weight?: number
  title?: boolean
  space?: number
}

/** iOS 15 没有圆角矩形，画直角。 */
function round(
  c: CanvasRenderingContext2D,
  ...[x, y, w, h, r]: [number, number, number, number, number | number[]]
) {
  if (c.roundRect) c.roundRect(x, y, w, h, r)
  else c.rect(x, y, w, h)
}
/** 一张正在画的图，和它要用的颜色、字体。 */
class Sheet {
  readonly canvas = document.createElement('canvas')
  readonly c: CanvasRenderingContext2D
  readonly h: number
  readonly theme: Theme
  private css = getComputedStyle(document.querySelector('.root')!)
  private sans = getComputedStyle(document.documentElement).fontFamily
  constructor(readonly o: Order) {
    this.h = tall[o.size]
    this.theme = o.theme
    this.canvas.width = W
    this.canvas.height = this.h
    this.c = this.canvas.getContext('2d')!
    this.fill(this.v('--bg'))
  }
  v(name: string) {
    const value = name.startsWith('var(') ? name.slice(4, -1) : name
    return value.startsWith('--') ? this.css.getPropertyValue(value).trim() : value
  }
  fill(color: string | CanvasPattern | CanvasGradient, x = 0, y = 0, w = W, h = this.h) {
    this.c.fillStyle = color
    this.c.fillRect(x, y, w, h)
  }
  text(t: string, x: number, y: number, o: Text) {
    const { c } = this
    const serif = "'Songti SC', STSong, 'Noto Serif CJK SC', serif"
    c.font = `${o.weight ?? 400} ${o.size}px ${o.title && this.theme === 'claude' ? serif : this.sans}`
    c.fillStyle = this.v(o.color ?? '--ink')
    c.textAlign = o.align ?? 'left'
    c.letterSpacing = (o.space ?? 0) + 'px'
    c.fillText(t, x, y)
    const { width } = c.measureText(t)
    c.letterSpacing = '0px'
    return width
  }
  /** 四角星；纸上的是墨点的，不发光。 */
  star(x: number, y: number, s: number, color: string, glow = this.theme !== 'claude') {
    const { c } = this
    c.save()
    c.shadowColor = color
    c.shadowBlur = glow ? s * 0.8 : 0
    c.fillStyle = color
    c.beginPath()
    c.moveTo(x, y - s)
    for (const [cx, cy, ex, ey] of [
      [1, -1, 1, 0],
      [1, 1, 0, 1],
      [-1, 1, -1, 0],
      [-1, -1, 0, -1],
    ])
      c.quadraticCurveTo(x + cx * s * 0.13, y + cy * s * 0.13, x + ex * s, y + ey * s)
    c.fill()
    c.restore()
  }
  dot(x: number, y: number, r: number, color: string, a = 1) {
    const { c } = this
    c.globalAlpha = a
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, 7)
    c.fill()
    c.globalAlpha = 1
  }
  box(x: number, y: number, w: number, h: number, r: number) {
    const { c } = this
    c.beginPath()
    round(c, x, y, w, h, r)
  }
  /** 铺满一块，按 at 指的地方裁。 */
  cover(
    img: HTMLImageElement,
    x: number,
    y: number,
    w: number,
    h: number,
    at = { x: 0.5, y: 0.3 },
  ) {
    const k = Math.max(w / img.width, h / img.height)
    const [sw, sh] = [w / k, h / k]
    this.c.drawImage(img, (img.width - sw) * at.x, (img.height - sh) * at.y, sw, sh, x, y, w, h)
  }
  /** 从 a 到 b 渐渐变成 color。 */
  fade(color: string, a: number, b: number, stops: [at: number, alpha: number][]) {
    const g = this.c.createLinearGradient(0, a, 0, b)
    for (const [at, alpha] of stops)
      g.addColorStop(
        at,
        color +
          Math.round(alpha * 255)
            .toString(16)
            .padStart(2, '0'),
      )
    this.fill(g, 0, a, W, this.h - a)
  }
  pet(x: number, y: number, unit: number, pose: Partial<Pose> = {}) {
    const usual: Pose = {
      flat: 1,
      lean: 0,
      lookX: 0,
      lookY: 0,
      earL: false,
      earR: false,
      tail: 0,
      hang: false,
      face: 'idle',
    }
    paint(this.c, sprites[this.theme], { ...usual, ...pose }, x, y, unit)
  }
  /** 主题自己的底：夜空、纸、紫色的星空。 */
  async ground() {
    const { c, theme } = this
    if (theme === 'claude') {
      const fiber = await load('./claude-fiber.webp').catch(() => undefined)
      if (fiber) this.fill(c.createPattern(fiber, 'repeat')!)
      return
    }
    if (theme === 'gpt') {
      const band = await load('./gpt-band.webp').catch(() => undefined)
      if (band) this.cover(band, 0, 0, W, this.h, { x: 0.5, y: 0.5 })
    }
    const random = this.random()
    const colors = theme === 'gpt' ? ['#dce9ff', '#a6c8ea'] : ['#e9defc', '#f3d3e6', '#efcf90']
    for (let i = 0; i < 210; i++)
      this.dot(
        random() * W,
        random() * this.h,
        0.9 + random() ** 4 * 2.8,
        colors[Math.floor(random() * colors.length)],
        0.12 + random() * 0.4,
      )
  }
  /** 同一段时间每次都一样。 */
  random() {
    let seed = (Number(this.o.period.start.replaceAll('-', '')) % 2147483646) + 1
    return () => (seed = (seed * 16807) % 2147483647) / 2147483647
  }
  foot(y = this.h - 40, color = '--muted') {
    this.text((this.o.sign ? '星笺记账　' : '') + '角色形象出自 ZipZipPipe', W / 2, y, {
      size: 23,
      color,
      align: 'center',
    })
  }
  done() {
    return new Promise<Blob | null>((done) => this.canvas.toBlob(done, 'image/jpeg', 0.93))
  }
}

/** 这个月的画。没有专属插画、旧系统不认 AVIF，或者离线时还没下载到，都用首页画面。 */
const monthly = (theme: Theme, month: number) =>
  load(`./${theme}-month-${month}.avif`).catch(() =>
    load(`./${theme}-home.webp`).catch(() => undefined),
  )
const focus = (img: HTMLImageElement, theme: Theme) =>
  img.width > img.height && theme === 'gpt' ? { x: scenes.gpt.x / (1776 - 830), y: 0 } : undefined

/** 把用到的图标准备好，返回一个「在这里盖一个」的函数。 */
async function stamps(s: Sheet, list: Mark[], ink: string) {
  const put = (img: HTMLImageElement, x: number, y: number, size: number, cut?: number[]) =>
    cut
      ? s.c.drawImage(img, cut[0], cut[1], cut[2], cut[2], x - size / 2, y - size / 2, size, size)
      : s.c.drawImage(img, x - size / 2, y - size / 2, size, size)
  if (s.theme === 'claude') {
    const made = new Map<string, HTMLImageElement>()
    await Promise.all(
      [...new Map(list.map((m) => [m.key, m])).values()].map(async (m) => {
        const box = document.createElement('div')
        render(h(iconOf(m), { size: 192, color: ink, strokeWidth: 1.6 }), box)
        const svg = 'data:image/svg+xml,' + encodeURIComponent(box.innerHTML)
        made.set(m.key, await load(svg))
      }),
    )
    return (m: Mark, x: number, y: number, size: number) => put(made.get(m.key)!, x, y, size * 0.74)
  }
  // 矢量图集先放大再画，不会糊
  const sheet = async (src: string, rows: number) => {
    const text = await (await fetch(src)).text()
    const big = text.replace(/width="\d+" height="\d+"/, `width="768" height="${rows * 192}"`)
    return load('data:image/svg+xml,' + encodeURIComponent(big))
  }
  const [cells, things] = await Promise.all(
    s.theme === 'gpt'
      ? [sheet('./gpt-icons.svg', 5), sheet('./gpt-labels.svg', 7)]
      : [load('./gemini-icons.webp')],
  )
  return (m: Mark, x: number, y: number, size: number) => {
    const [img, at] = m.thing === undefined ? [cells, m.cell] : [things!, m.thing]
    const edge = img.width / 4
    put(img, x, y, size, [(at % 4) * edge, Math.floor(at / 4) * edge, edge])
  }
}

/** 画面铺满，底下三件小事。 */
async function me(s: Sheet) {
  const { o, h, theme } = s
  const bg = s.v('--bg')
  const art = await monthly(theme, o.month)
  if (art) s.cover(art, 0, 0, W, 1440, focus(art, theme))
  const { title, small, which } = heading(o.period, o.today)
  const base = h - (o.talk ? 196 : 124)
  const top = base - 250
  // 画到底边之前化进底色里，字才看得清
  s.fade(bg, top - 170, top + 200, [
    [0, 0],
    [0.3, 0.26],
    [0.62, 0.78],
    [1, 0.96],
  ])
  if (h > 1440)
    s.fade(bg, 1440 - 260, 1440, [
      [0, 0],
      [0.9, 1],
      [1, 1],
    ])
  const left = 84
  s.text(which, left + 4, base - 244, { size: 32, color: '--soft-ink', space: 5 })
  const wide = s.text(title, left - 4, base - 140, {
    size: o.period.unit === '周' ? 80 : 96,
    weight: 600,
    title: true,
    space: 4,
  })
  s.text(small, left + wide + 22, base - 142, { size: 30, color: '--soft-ink' })
  const each = (W - left * 2) / Math.max(1, o.facts.length)
  o.facts.forEach((f, i) => {
    const x = left + each * i
    const n = s.text(String(f.count), x, base, {
      size: 96,
      weight: 500,
      color: theme === 'claude' ? '--primary' : '--glow',
    })
    s.text(f.unit, x + n + 12, base - 3, { size: 32 })
  })
  if (o.talk)
    s.text(aside(o.period, theme), left, h - 118, { size: 29, color: '--soft-ink', title: true })
  s.foot()
}

/** 标题，两种没有大画面的样子共用。 */
function head(s: Sheet, y = 190) {
  const { title, small } = heading(s.o.period, s.o.today)
  s.text(small, 82, y - 122, { size: 30, color: '--soft-ink', space: 2 })
  s.text(title, 76, y, {
    size: s.o.period.unit === '周' ? 84 : 112,
    weight: 600,
    title: true,
    space: 4,
  })
}
const notes = ['#ffe08a', '#ffc3ae', '#cfe2b4', '#c2dcec']
/** 猫耳朵，长在窗框上沿。 */
function ears(s: Sheet, x: number, y: number, w: number) {
  const { c } = s
  for (const [at, turn] of [
    [x + 130, 1],
    [x + w - 130, -1],
  ]) {
    c.beginPath()
    c.moveTo(at - 74 * turn, y + 4)
    c.quadraticCurveTo(at - 62 * turn, y - 62, at - 44 * turn, y - 84)
    c.quadraticCurveTo(at + 14 * turn, y - 56, at + 66 * turn, y + 4)
    c.fill()
    c.stroke()
  }
}
/** 一根线：两头钉住，中间微微垂着，两股拧在一起。 */
function thread(s: Sheet, x: number, y: number, w: number, color: string, sag = 10) {
  const { c } = s
  const at = (t: number) => y + Math.sin(t * Math.PI) * sag
  c.lineCap = 'round'
  for (const [phase, alpha] of [
    [0, 0.95],
    [Math.PI, 0.5],
  ]) {
    c.globalAlpha = alpha
    c.strokeStyle = color
    c.lineWidth = 3.4
    c.beginPath()
    for (let i = 0; i <= w; i += 4) {
      const t = i / w
      c.lineTo(x + i, at(t) + Math.sin(i / 7 + phase) * 2.6)
    }
    c.stroke()
  }
  c.globalAlpha = 1
  return at
}

/** 一天一个图标。周是一天一行，年是一月一张画。 */
async function calendar(s: Sheet) {
  const { o, h, c, theme } = s
  const { unit, keys } = o.period
  await s.ground()
  const stamp = await stamps(
    s,
    [...o.days.values()].flat(),
    theme === 'claude' ? '#6b3a1a' : s.v('--ink'),
  )
  const paper = theme === 'claude'
  const [x, w] = [56, W - 112]
  const extra = h - 1440
  head(s, 226 + extra * 0.22)
  const y = 330 + extra * 0.32
  const bottom = h - (o.talk ? 176 : 104) - extra * 0.18
  const month = +o.period.start.slice(5, 7)
  // 底板
  c.save()
  if (paper) {
    c.shadowColor = '#5a3a2240'
    c.shadowBlur = 30
    c.shadowOffsetY = 12
  }
  c.fillStyle = paper ? '#fffcf7' : theme === 'gpt' ? '#0c1420cc' : '#2b2740d9'
  c.strokeStyle = theme === 'gemini' ? '#a996e6' : s.v('--line')
  c.lineWidth = theme === 'gemini' ? 4 : 2
  if (theme === 'gemini') ears(s, x, y, w)
  s.box(x, y, w, bottom - y, paper ? 6 : 44)
  c.fill()
  c.shadowColor = 'transparent'
  c.stroke()
  c.restore()
  if (paper)
    for (const [tx, turn, color] of [
      [x + 40, -0.42, '#eab48fc0'],
      [x + w - 34, 0.42, '#b9c9a5cc'],
    ] as const) {
      c.save()
      c.translate(tx, y + 6)
      c.rotate(turn)
      s.fill(color, -76, -23, 152, 46)
      c.restore()
    }
  s.pet(x + w - (theme === 'gemini' ? 330 : 190), y + 6, 9, { face: 'happy', lookY: 0.4 })

  /** 一格：有图标就盖上，记过但不露的画一颗星，没记的什么也没有。 */
  const seal = (key: string, cx: number, cy: number, size: number, tilt = 0) => {
    const list = o.days.get(key)
    if (!list) return
    if (!list.length) return s.star(cx, cy, size * 0.17, s.v('--glow'))
    c.save()
    c.translate(cx, cy)
    if (paper) {
      c.rotate(tilt)
      const half = size * 0.48
      c.shadowColor = '#5a3a2259'
      c.shadowBlur = 9
      c.shadowOffsetY = 6
      c.fillStyle = notes[list[0].cell % 4]
      c.beginPath()
      round(c, -half, -half * 0.94, half * 2, half * 1.88, [3, 3, half * 0.62, 5])
      c.fill()
      c.shadowColor = 'transparent'
    }
    stamp(list[0], 0, 0, size)
    c.restore()
  }
  if (unit === '年') {
    const [cols, gap, pad] = [4, 18, 30]
    const cw = (w - pad * 2 - gap * (cols - 1)) / cols
    const ch = (bottom - y - pad * 2 - gap * 2) / 3
    for (let i = 0; i < 12; i++) {
      const [cx, cy] = [
        x + pad + (i % cols) * (cw + gap),
        y + pad + Math.floor(i / cols) * (ch + gap),
      ]
      const list = o.days.get(keys[i])
      c.save()
      s.box(cx, cy, cw, ch, paper ? 4 : 20)
      c.fillStyle = s.v('--veil')
      c.fill()
      if (list) {
        // 一张一张来，十二张同时解开太占内存
        const art = await monthly(theme, i + 1)
        c.clip()
        if (art) s.cover(art, cx, cy, cw, ch, { x: 0.5, y: 0.25 })
        const g = c.createLinearGradient(0, cy + ch * 0.55, 0, cy + ch)
        g.addColorStop(0, '#06081000')
        g.addColorStop(1, '#060810cc')
        s.fill(g, cx, cy + ch * 0.55, cw, ch * 0.45)
      }
      c.restore()
      s.text(chinese(i + 1) + '月', cx + 16, cy + ch - 20, {
        size: 30,
        weight: 600,
        color: list ? '#ffffff' : '--muted',
      })
    }
  } else if (unit === '周') {
    const row = (bottom - y - 40) / 7
    keys.forEach((key, i) => {
      const cy = y + 20 + row * (i + 0.5)
      if (theme === 'gemini') thread(s, x + 176, cy + 34, w - 220, i % 2 ? '#e3bd76' : '#a58ff0', 6)
      else if (i) {
        c.strokeStyle = s.v('--grid')
        c.lineWidth = 2
        c.beginPath()
        c.moveTo(x + 40, cy - row / 2)
        c.lineTo(x + w - 40, cy - row / 2)
        c.stroke()
      }
      s.text('周' + '一二三四五六日'[i], x + 48, cy + 4, { size: 36, weight: 600, title: true })
      s.text(`${+key.slice(5, 7)}.${+key.slice(8)}`, x + 50, cy + 44, {
        size: 25,
        color: '--muted',
      })
      const list = o.days.get(key)
      if (!list) return
      if (!list.length) return s.star(x + 226, cy, 17, s.v('--glow'))
      list.slice(0, 7).forEach((m, k) => {
        const own = `${key}#${k}`
        o.days.set(own, [m])
        seal(
          own,
          x + 226 + k * 108,
          cy - (theme === 'gemini' ? 8 : 0),
          88,
          (((k * 7 + i * 5) % 5) - 2) * 0.035,
        )
        o.days.delete(own)
      })
    })
  } else {
    const first = (new Date(o.period.start + 'T12:00').getDay() + 6) % 7
    const rows = Math.ceil((first + keys.length) / 7)
    const pad = 26
    const cw = (w - pad * 2) / 7
    const line = y + 76
    const ch = (bottom - line - 14) / rows
    ;[...'一二三四五六日'].forEach((d, i) =>
      s.text(d, x + pad + cw * (i + 0.5), y + 56, { size: 26, color: '--muted', align: 'center' }),
    )
    if (theme === 'gemini')
      for (let r = 0; r < rows; r++)
        thread(s, x + 14, line + ch * r + 34, w - 28, r % 2 ? '#e3bd76' : '#a58ff0', 8)
    else {
      c.strokeStyle = s.v('--grid')
      c.lineWidth = 2
      for (let r = 0; r < rows; r++) {
        c.beginPath()
        c.moveTo(x + pad, line + ch * r)
        c.lineTo(x + w - pad, line + ch * r)
        c.stroke()
      }
    }
    const size = Math.min(cw * 0.76, ch * 0.62)
    keys.forEach((key, i) => {
      const [col, row] = [(first + i) % 7, Math.floor((first + i) / 7)]
      const [cx, cy] = [x + pad + cw * (col + 0.5), line + ch * row]
      const on = o.days.has(key)
      if (theme === 'gemini') s.dot(cx, cy + 36, 21, '#2b2740')
      s.text(String(i + 1), cx, cy + (theme === 'gemini' ? 45 : 38), {
        size: 25,
        color: on ? '--soft-ink' : '--muted',
        align: 'center',
      })
      seal(key, cx, cy + ch * 0.34 + size * 0.5, size, (((i * 7 + month * 3) % 5) - 2) * 0.035)
    })
  }
  if (o.talk)
    s.text(aside(o.period, theme), W / 2, bottom + 74, {
      size: 29,
      color: '--soft-ink',
      align: 'center',
      title: true,
    })
  s.foot()
}

/** 露出来的几类，加上合在一起的其余。 */
function whole(parts: Part[]) {
  const rest = 1 - parts.reduce((n, p) => n + p.share, 0)
  return rest > 0.005 ? [...parts, { name: '', share: rest }] : parts
}
const percent = (share: number) => (share < 0.01 ? '<1' : Math.round(share * 100)) + '%'

/** GPT：占得最多的那一类连成星座，每一类是一颗星。 */
async function sky(s: Sheet) {
  const { o, c, h } = s
  await s.ground()
  const { title, small } = heading(o.period, o.today)
  const figure = figureOf(o.parts[0]?.name ?? '')
  const { lines, nodes, heart } = await outline(figure)
  const extra = h - 1440
  const [size, midX, midY] = [14.6, W / 2, 400 + extra * 0.4]
  const place = (d: Dot) => ({ x: midX + (d.x - 24) * size, y: midY + (d.y - 24) * size })
  c.lineJoin = c.lineCap = 'round'
  c.strokeStyle = s.v('--blue')
  for (const [width, alpha] of [
    [15, 0.06],
    [3, 0.7],
  ]) {
    c.lineWidth = width
    c.globalAlpha = alpha
    for (const line of lines) {
      c.beginPath()
      line.map(place).forEach(({ x, y }) => c.lineTo(x, y))
      c.stroke()
    }
  }
  c.globalAlpha = 1
  // 记过账的每一天是一颗星，沿着线排开，先占转角
  const taken = [heart]
  const gap = (d: Dot) => Math.min(...taken.map((t) => Math.hypot(t.x - d.x, t.y - d.y)))
  const far = (list: Dot[]) => list.reduce((p, q) => (gap(q) > gap(p) ? q : p))
  const along = lines.flat()
  for (let i = 1; i < Math.min(40, o.days.size); i++) {
    const corner = nodes.length ? far(nodes) : heart
    taken.push(gap(corner) > 3.2 ? corner : far(along))
  }
  taken.slice(1).forEach((d, i) => {
    const { x, y } = place(d)
    s.star(x, y, 24 - 13 * Math.min(1, i / 24), '#edf2fa')
  })
  const main = place(heart)
  s.star(main.x, main.y, 56, s.v('--glow'))
  const y = 880 + extra * 0.62
  s.text([title, small].filter(Boolean).join('　'), W / 2, y - 118, {
    size: 30,
    color: '--soft-ink',
    align: 'center',
  })
  s.text(figure.name, W / 2 + 8, y - 24, {
    size: 88,
    weight: 500,
    align: 'center',
    space: 16,
  })
  s.pet(912, y - 14, 7, { face: 'doze', flat: 0.9 })
  s.text('z', 984, y - 128, { size: 40, weight: 700, color: '--blue' })
  s.text('z', 1014, y - 164, { size: 28, weight: 700, color: '--blue' })
  const list = whole(o.parts)
  const step = Math.min(66, (h - (o.talk ? 176 : 130) - y - 74) / Math.max(1, list.length - 1))
  list.forEach(({ name, share }, i) => {
    const at = y + 74 + step * i
    // 占得越多，星越大
    s.star(150, at - 12, 9 + 26 * Math.sqrt(share), name ? s.v('--glow') : '#97a4b8')
    s.text(name.slice(0, 6) || '其余', 208, at, { size: 35, color: name ? '--ink' : '--muted' })
    c.lineWidth = 6
    for (const [to, color] of [
      [860, s.v('--line')],
      [400 + 460 * share, name ? s.v('--primary') : '#97a4b8'],
    ] as const) {
      c.strokeStyle = color
      c.beginPath()
      c.moveTo(400, at - 12)
      c.lineTo(to, at - 12)
      c.stroke()
    }
    s.text(percent(share), 972, at, { size: 35, weight: 500, align: 'right' })
  })
  if (o.talk)
    s.text(aside(o.period, s.theme), W / 2, h - 96, { size: 28, color: '--muted', align: 'center' })
  s.foot()
}

/** Claude：写在横线信纸上的一页。 */
async function letter(s: Sheet) {
  const { o, c, h } = s
  await s.ground()
  const { title, small } = heading(o.period, o.today)
  const extra = h - 1440
  const [left, right, step] = [196, W - 96, 96 + extra * 0.055]
  // 横线和红边线
  const first = 330 + extra * 0.22
  c.lineWidth = 2
  c.strokeStyle = '#7ba0b64d'
  for (let y = first; y < h - 90; y += step) {
    c.beginPath()
    c.moveTo(0, y)
    c.lineTo(W, y)
    c.stroke()
  }
  c.strokeStyle = '#c8502880'
  for (const x of [left - 44, left - 36]) {
    c.beginPath()
    c.moveTo(x, 0)
    c.lineTo(x, h)
    c.stroke()
  }
  s.text(title, left - 4, first - 100, {
    size: o.period.unit === '周' ? 84 : 108,
    weight: 600,
    title: true,
    space: 6,
  })
  s.text(small, left, first - 222, { size: 30, color: '--muted', title: true, space: 2 })
  let y = first + step - 22
  const it = { 周: '这一周', 月: '这个月', 年: '这一年' }[o.period.unit]
  s.text(`${it}，你把`, left, y, { size: 46, title: true })
  const list = whole(o.parts)
  const room = Math.floor((h - 420 - y) / step)
  list.slice(0, room).forEach(({ name, share }, i, all) => {
    y += step
    const tens = Math.round(share * 10)
    const much =
      share < 0.05
        ? '一点点'
        : tens > 9
          ? '几乎全部'
          : tens === 2
            ? '两成'
            : chinese(Math.max(1, tens)) + '成'
    const last = i === all.length - 1
    // 荧光笔先划，字写在上面
    c.fillStyle = name ? notes[i % 4] + 'b0' : '#a3968640'
    c.beginPath()
    round(c, left + 52, y - 20, Math.max(26, (right - left - 190) * share), 24, [9, 4, 12, 5])
    c.fill()
    s.text(`${much}给了${name || '别的事'}${last ? '。' : '，'}`, left + 58, y, {
      size: 46,
      title: true,
    })
    s.text(percent(share), right, y, { size: 38, color: '--primary', align: 'right', title: true })
  })
  if (o.talk) {
    const [a, b] = aside(o.period, 'claude').split(/。(?=.)/)
    s.text(a + '。', right - 176, h - 220, {
      size: 36,
      color: '--soft-ink',
      align: 'right',
      title: true,
    })
    s.text(b, right - 176, h - 162, { size: 36, color: '--soft-ink', align: 'right', title: true })
  }
  s.pet(right - 70, h - 130, 7, { face: 'happy', lookX: -0.6 })
  s.foot()
}

/** Gemini：一张拍立得，底下的毛线按占比分段，猫踩在上面。 */
async function snap(s: Sheet) {
  const { o, c, h } = s
  await s.ground()
  const extra = h - 1440
  const { title, small } = heading(o.period, o.today)
  const art = await monthly('gemini', o.month)
  const [pw, ph] = [710, 756 + extra * 0.42]
  c.save()
  c.translate(W / 2, 104 + extra * 0.26 + (ph + 150) / 2)
  c.rotate(-0.045)
  c.shadowColor = '#0c0820a6'
  c.shadowBlur = 50
  c.shadowOffsetY = 22
  c.fillStyle = '#f8f3ff'
  s.box(-pw / 2 - 34, -(ph + 150) / 2 - 34, pw + 68, ph + 184, 14)
  c.fill()
  c.shadowColor = 'transparent'
  const y0 = -(ph + 150) / 2
  if (art) s.cover(art, -pw / 2, y0, pw, ph, { x: 0.5, y: 0.2 })
  s.text(title, -pw / 2 + 8, y0 + ph + 92, { size: 68, weight: 700, color: '#2b2147', space: 4 })
  s.text(small, pw / 2 - 6, y0 + ph + 88, { size: 28, color: '#6b5f8c', align: 'right' })
  c.restore()
  // 夹子：一金一紫两颗星
  s.star(W / 2 - 14, 78 + extra * 0.26, 46, '#efcf90')
  s.star(W / 2 + 40, 52 + extra * 0.26, 25, '#cbb8ff')

  const y = h - (o.talk ? 292 : 232) - extra * 0.1
  const [x, w] = [80, W - 160]
  const list = whole(o.parts)
  const random = s.random()
  let from = 0
  c.lineCap = 'butt'
  // 毛线一股一股地拧，颜色按占比换
  const color = (t: number) => {
    let sum = 0
    for (const p of list)
      if (t <= (sum += p.share) + 1e-6) return s.v(o.colors.get(p.name) ?? '--c0')
    return s.v('--c0')
  }
  const at = (t: number) => y + Math.sin(t * Math.PI) * 14
  for (const [width, dark] of [
    [30, true],
    [24, false],
  ] as const) {
    c.lineWidth = width
    for (let i = 0; i < w; i += 6) {
      c.strokeStyle = dark ? '#171226' : color(i / w)
      c.beginPath()
      c.moveTo(x + i - 0.5, at(i / w))
      c.lineTo(x + i + 6.5, at((i + 6) / w))
      c.stroke()
    }
  }
  c.lineWidth = 2.5
  c.lineCap = 'round'
  for (let i = 8; i < w - 8; i += 15) {
    c.strokeStyle = random() > 0.5 ? '#ffffff59' : '#1712264d'
    c.beginPath()
    c.moveTo(x + i - 6, at(i / w) - 9)
    c.quadraticCurveTo(x + i + 5, at(i / w) - 3, x + i + 6, at(i / w) + 9)
    c.stroke()
  }
  // 名字按颜色写在底下，太短的一段往后让
  let edge = -Infinity
  for (const p of list) {
    const mid = x + (from + p.share / 2) * w
    from += p.share
    const name = p.name.slice(0, 5) || '其余'
    c.font = `500 30px sans-serif`
    const half = Math.max(58, (name.length * 30) / 2 + 10)
    const cx = Math.min(W - 60 - half, Math.max(edge + half, 60 + half, mid))
    if (cx - half < edge - 1) continue
    edge = cx + half
    s.text(name, cx, y + 76, { size: 30, align: 'center', color: p.name ? '--ink' : '--muted' })
    s.text(percent(p.share), cx, y + 114, { size: 28, align: 'center', color: '--soft-ink' })
  }
  s.pet(x + w * 0.86, at(0.86) - 10, 8, { face: 'happy', tail: 1 })
  if (o.talk)
    s.text(aside(o.period, 'gemini'), W / 2, h - 98, {
      size: 29,
      color: '--soft-ink',
      align: 'center',
    })
  s.foot()
}

export async function poster(o: Order) {
  const s = new Sheet(o)
  const { theme } = s
  if (o.look === 'me') await me(s)
  else if (o.look === 'days') await calendar(s)
  else await { gpt: sky, claude: letter, gemini: snap }[theme](s)
  return s.done()
}
/** 图在读屏软件里怎么念。 */
export const said = (o: Order) => {
  const { title, which } = heading(o.period, o.today)
  return o.look === 'me' ? `${title}，${which}：${o.facts.map(spoken).join('，')}` : title
}
