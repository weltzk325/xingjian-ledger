import { useEffect, useMemo, useState } from 'preact/hooks'
import { ArrowDownToLine, LockKeyhole, X } from 'lucide-preact'
import type { Book } from './model'
import { Badge, Modal, money } from './ui'
import { native, saveNative } from './native'
import { chinese, drawn, monthReport, remark, tiles, type Figure, type Report } from './report'
import { casts } from './mood'
import type { Theme } from './theme'

const W = 1080
const H = 2390
/** 图的上半截是画，下半截是数字。 */
const PICTURE = 1600
const load = (src: string) =>
  new Promise<HTMLImageElement>((done, fail) => {
    const img = new Image()
    img.onload = () => done(img)
    img.onerror = fail
    img.src = src
  })
type Dot = { x: number; y: number }
/** 把星图图标的轮廓拆成线和点。每格 48，坐标在格内。 */
async function outline({ cell }: Figure) {
  const text = await (await fetch('./gpt-icons.svg')).text()
  const group = new DOMParser().parseFromString(text, 'image/svg+xml').querySelectorAll('svg > g')[
    cell
  ]
  // 放进页面才能量长度，Safari 对游离的图形返回 0
  const stage = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  stage.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden'
  document.body.append(stage)
  const lines: Dot[][] = []
  const nodes: Dot[] = []
  let heart: Dot = { x: 24, y: 24 }
  const copy = document.importNode(group, true)
  copy.removeAttribute('transform')
  stage.append(copy)
  for (const el of copy.querySelectorAll<SVGGraphicsElement>('*')) {
    if (el.tagName === 'g') continue
    // 有的图标里还套着一层旋转
    const turn = (el.parentNode as SVGGraphicsElement).getCTM()!
    const at = (x: number, y: number) => ({
      x: turn.a * x + turn.c * y + turn.e,
      y: turn.b * x + turn.d * y + turn.f,
    })
    if (el.tagName === 'use') {
      const dot = at(Number(el.getAttribute('x')), Number(el.getAttribute('y')))
      if (el.getAttribute('xlink:href') === '#star') heart = dot
      else nodes.push(dot)
      continue
    }
    if (el.classList.contains('orbit') || el.classList.contains('detail')) continue
    const shape = el as SVGGeometryElement
    const length = shape.getTotalLength()
    let line: Dot[] = []
    for (let d = 0; d <= length; d += 0.35) {
      const p = shape.getPointAtLength(d)
      const { x, y } = at(p.x, p.y)
      const last = line.at(-1)
      // 一条路径里可能有几段，跳开的地方断线
      if (last && Math.hypot(x - last.x, y - last.y) > 1.2) {
        lines.push(line)
        line = []
      }
      line.push({ x, y })
    }
    lines.push(line)
  }
  stage.remove()
  return { lines, nodes, heart }
}
/** 主题画面里要露出来的那一块：左边缘，以及掌心那颗星（没有就从画面中间接）。 */
const scenes: Record<Theme, { x: number; w: number; from: Dot }> = {
  gpt: { x: 600, w: 1080, from: { x: 890, y: 605 } },
  claude: { x: 0, w: 860, from: { x: 430, y: 120 } },
  gemini: { x: 0, w: 860, from: { x: 430, y: 120 } },
}
/** lit 为假时只有暗星，不透露是什么星座。 */
async function draw(r: Report, theme: Theme, lit: boolean, amounts: boolean) {
  const css = getComputedStyle(document.querySelector('.root')!)
  const v = (name: string) => css.getPropertyValue(name).trim()
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const c = canvas.getContext('2d')!
  let monthly = drawn[theme]?.[+r.month.slice(5)]
  const sans = getComputedStyle(document.documentElement).fontFamily
  const title = theme === 'claude' ? "'Songti SC', STSong, 'Noto Serif CJK SC', serif" : sans
  const bg = v('--bg')
  const [glow, ink, soft, muted] = ['--glow', '--ink', '--soft-ink', '--muted'].map(v)
  const paper = theme === 'claude'
  const [art, figure, fiber] = await Promise.all([
    (monthly
      ? load(`./${theme}-month-${+r.month.slice(5)}.avif`)
      : Promise.reject<HTMLImageElement>()
    ).catch(() => {
      // 没有专属插画、旧系统不认 AVIF，或者离线时还没下载到，都用首页画面
      monthly = undefined
      return load(`./${theme}-home.webp`).catch(() => undefined)
    }),
    outline(r.figure),
    paper ? load('./claude-fiber.webp').catch(() => undefined) : undefined,
  ])
  c.fillStyle = bg
  c.fillRect(0, 0, W, H)
  const scene = scenes[theme]
  const k = W / scene.w
  const top = monthly?.top ?? 520
  const spot = (x: number, y: number, s: number, color: string, a = 1) => {
    c.globalAlpha = a
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, s, 0, 7)
    c.fill()
    c.globalAlpha = 1
  }
  const star = (x: number, y: number, s: number, color: string) => {
    c.save()
    c.shadowColor = color
    // 纸上的星是墨点的，不发光
    c.shadowBlur = paper ? 0 : s * 0.7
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
  if (art) {
    // 画比画面区短时，在它自己的底边之前就化进纸里
    const end = monthly
      ? Math.min(PICTURE - 40, top + (art.height / art.width) * W * (monthly.zoom ?? 1))
      : PICTURE - 40
    if (monthly) {
      // 要紧的东西在画面下方时缩小一点，两侧渐隐进纸里
      const w = W * (monthly.zoom ?? 1)
      const x = (W - w) / 2
      c.drawImage(art, x, top, w, (art.height / art.width) * w)
      if (x)
        for (const [from, to] of [
          [x - 1, x + 110],
          [W - x + 1, W - x - 110],
        ]) {
          const side = c.createLinearGradient(from, 0, to, 0)
          side.addColorStop(0, bg)
          side.addColorStop(1, bg + '00')
          c.fillStyle = side
          c.fillRect(Math.min(from, to), top, 111, H)
        }
    } else c.drawImage(art, scene.x, 0, scene.w, art.height, 0, top, W, art.height * k)
    for (const [a, b, from, to] of [
      ...(top ? ([[top - 2, top + 200, bg, bg + '00']] as const) : []),
      [end - (monthly?.zoom ? 130 : 250), end, bg + '00', bg],
    ] as const) {
      const fade = c.createLinearGradient(0, a, 0, b)
      fade.addColorStop(0, from)
      fade.addColorStop(1, to)
      c.fillStyle = fade
      c.fillRect(0, a, W, b - a)
    }
    c.fillStyle = bg
    c.fillRect(0, end - 1, W, H)
  }
  // 远处的暗星，同一个月每次都一样
  let seed = Number(r.month.replace('-', ''))
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const {
    at: [midX, midY],
    size,
    to,
  } = monthly ?? {
    at: [W / 2, 292],
    size: 10.6,
    to: art && [(scene.from.x - scene.x) * k, top + scene.from.y * k],
  }
  if (monthly) {
    // 星座背后垫一层暗晕，压在银河和雪山上也看得清
    const shade = c.createRadialGradient(midX, midY, size * 12, midX, midY, size * 36)
    shade.addColorStop(0, bg + 'a6')
    shade.addColorStop(1, bg + '00')
    c.fillStyle = shade
    c.fillRect(0, 0, W, midY + size * 36)
  }
  for (let i = 0; i < (monthly ? 70 : 190); i++) {
    // 专属插画只在星座周围撒暗星，不盖住画里的人
    const [x, y] = monthly
      ? [midX + (random() - 0.5) * 52 * size, midY + (random() - 0.5) * 52 * size]
      : [random() * W, random() ** 1.3 * 760]
    spot(x, y, 0.8 + random() ** 4 * 2.6, soft, 0.12 + random() * 0.35)
  }

  const place = (d: Dot) => ({ x: midX + (d.x - 24) * size, y: midY + (d.y - 24) * size })
  const heart = place(figure.heart)
  // 记过账的每一天是一颗星：先占关键顶点，其余沿轮廓均匀排开，花得最多的那天放在金色主星上
  const days = [...r.days.values()].sort((a, b) => b - a)
  const along = figure.lines.flat()
  const taken: Dot[] = [figure.heart]
  const gap = (d: Dot) => Math.min(...taken.map((t) => Math.hypot(t.x - d.x, t.y - d.y)))
  const pick = (list: Dot[]) => list.reduce((a, b) => (gap(b) > gap(a) ? b : a))
  while (taken.length < days.length) {
    const corner = pick(figure.nodes)
    // 离得太近的顶点跳过，改在轮廓上找最空的地方
    taken.push(gap(corner) > 3.2 ? corner : pick(along))
  }
  const spots = taken.slice(1).map(place)
  if (lit) {
    if (to) {
      const [x, y] = to
      c.setLineDash([2, 13])
      c.lineCap = 'round'
      c.strokeStyle = glow
      c.globalAlpha = 0.8
      c.lineWidth = 3.6
      c.beginPath()
      c.moveTo(heart.x, heart.y)
      c.quadraticCurveTo(x - 40, (heart.y + y) / 2 + 60, x, y - 46)
      c.stroke()
      c.setLineDash([])
      c.globalAlpha = 1
    }
    c.strokeStyle = v('--blue')
    c.lineJoin = 'round'
    for (const [width, alpha] of [
      [9, 0.07],
      [2.2, 0.62],
    ]) {
      c.lineWidth = width
      c.globalAlpha = alpha
      for (const line of figure.lines) {
        c.beginPath()
        line.map(place).forEach(({ x, y }, i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
        c.stroke()
      }
    }
    c.globalAlpha = 1
  }
  spots.forEach(({ x, y }, i) => {
    const s = (5 + 8 * (1 - i / Math.max(1, spots.length))) * (0.35 + size / 16.3)
    if (lit) {
      star(x, y, s * 1.75, paper ? soft : ink)
    } else spot(x, y, s * 0.42, soft, 0.75)
  })
  if (lit) star(heart.x, heart.y, 14 + size * 2.3, glow)
  else spot(heart.x, heart.y, 5, glow, 0.9)

  if (fiber) {
    c.fillStyle = c.createPattern(fiber, 'repeat')!
    c.fillRect(0, 0, W, H)
  }
  if (lit) {
    c.textBaseline = 'alphabetic'
    const text = (t: string, x: number, y: number, font: string, color: string, align = 'left') => {
      c.font = font
      c.fillStyle = color
      c.textAlign = align as CanvasTextAlign
      c.fillText(t, x, y)
    }
    const [left, right] = [84, W - 84]
    text(
      `${r.month.slice(0, 4)} 年${chinese(+r.month.slice(5))}月`,
      W / 2,
      PICTURE - 92,
      `400 30px ${sans}`,
      soft,
      'center',
    )
    c.letterSpacing = '14px'
    text(r.figure.name, W / 2 + 7, PICTURE - 4, `500 80px ${title}`, ink, 'center')
    c.letterSpacing = '0px'
    const three = tiles(r, amounts)
    three.forEach(([label, value], i) => {
      const x = left + ((right - left) / three.length) * (i + 0.5)
      text(value, x, PICTURE + 132, `500 52px ${sans}`, ink, 'center')
      text(label, x, PICTURE + 178, `400 27px ${sans}`, muted, 'center')
    })
    let y = PICTURE + 274
    for (const { name, amount, share } of r.parts) {
      text(name.slice(0, 6), left, y, `400 35px ${sans}`, ink)
      const [from, to] = [300, amounts ? 690 : 860]
      c.lineCap = 'round'
      c.lineWidth = 12
      for (const [end, color] of [
        [to, v('--line')],
        [from + (to - from) * share, v('--primary')],
      ] as const) {
        c.strokeStyle = color
        c.beginPath()
        c.moveTo(from, y - 12)
        c.lineTo(end, y - 12)
        c.stroke()
      }
      if (amounts)
        text(
          (amount / 100).toLocaleString('en-US'),
          right - 100,
          y,
          `400 33px ${sans}`,
          soft,
          'right',
        )
      text(Math.round(share * 100) + '%', right, y, `500 35px ${sans}`, ink, 'right')
      y += 66
    }
    y += 14
    for (const line of r.notes) {
      star(left + 9, y - 12, 13, glow)
      text(line, left + 40, y, `400 34px ${sans}`, ink)
      y += 56
    }
    if (casts[theme]) {
      c.font = `400 28px ${title}`
      const lines = ['']
      for (const ch of remark(r, theme)) {
        const now = lines.at(-1)!
        if (c.measureText(now + ch).width > right - left && !'，。：！？…]'.includes(ch))
          lines.push(ch)
        else lines[lines.length - 1] = now + ch
      }
      lines.forEach((line, i) =>
        text(line, left, H - 96 - (lines.length - i) * 43 + 12, `400 28px ${title}`, muted),
      )
    }
    text('星笺记账　角色形象出自 ZipZipPipe', W / 2, H - 36, `400 23px ${sans}`, muted, 'center')
  }
  return new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.92))
}
/** 存图片：安卓走系统保存，手机浏览器走系统菜单里的「存储图像」，电脑直接下载。 */
async function keep(blob: Blob, name: string) {
  if (native) {
    const url = await new Promise<string>((done) => {
      const reader = new FileReader()
      reader.onload = () => done(String(reader.result))
      reader.readAsDataURL(blob)
    })
    return saveNative(native, name, blob.type, url)
  }
  const file = new File([blob], name, { type: blob.type })
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] }).catch(() => {})
    return
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
/** 一个月连成的星座。只有用户点开才计算，再点一下才亮。 */
export function MonthReport({
  book,
  month,
  theme,
  hide,
  close,
}: {
  book: Book
  month: string
  theme: Theme
  hide: boolean
  close: () => void
}) {
  const report = useMemo(() => monthReport(book, month), [book, month])
  const [lit, light] = useState(false)
  const [amounts, write] = useState(false)
  const [dark, setDark] = useState('')
  const [bright, setBright] = useState('')
  useEffect(() => {
    if (!report) return
    let live = true
    const made: string[] = []
    for (const [on, show] of [
      [true, setBright],
      [false, setDark],
    ] as const)
      void draw(report, theme, on, false).then((b) => {
        if (!live || !b) return
        made.push(URL.createObjectURL(b))
        show(made.at(-1)!)
      })
    return () => {
      live = false
      made.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [report, theme])
  const title = chinese(+month.slice(5)) + '月的星图'
  if (!report)
    return (
      <Modal title={title} close={close}>
        <p>这个月没有记录。</p>
      </Modal>
    )
  return (
    <Modal title={title} close={close}>
      <button
        class={lit ? 'skychart lit' : 'skychart'}
        disabled={lit || !bright}
        onClick={() => light(true)}
      >
        {dark && <img src={dark} alt="" />}
        {bright && <img class="bright" src={bright} alt={lit ? report.figure.name : ''} />}
        {!lit && <span>点一下，连起来看看</span>}
      </button>
      <dl class="tally">
        {tiles(report, !hide).map(([label, value]) => (
          <div key={label}>
            <dd>{value}</dd>
            <dt>{label}</dt>
          </div>
        ))}
      </dl>
      {report.parts.map(({ name, amount, share }) => (
        <div class="share" key={name}>
          <Badge item={{ category: name, note: '' }} />
          <span>{name}</span>
          <i>
            <em style={{ width: share * 100 + '%' }} />
          </i>
          {!hide && <small>{money(amount)}</small>}
          <b>{Math.round(share * 100)}%</b>
        </div>
      ))}
      {report.notes.map((line) => (
        <p class="noted" key={line}>
          {line}
        </p>
      ))}
      {casts[theme] && lit && <p class="aside">{remark(report, theme)}</p>}
      <div class="actions">
        {!hide && (
          <label class="toggle">
            <input
              type="checkbox"
              checked={amounts}
              onChange={(e) => write(e.currentTarget.checked)}
            />
            图里带金额
          </label>
        )}
        <button
          class="primary"
          onClick={() =>
            void draw(report, theme, true, amounts && !hide).then(
              (b) => b && keep(b, `星图-${month}.jpg`),
            )
          }
        >
          <ArrowDownToLine size={18} />
          保存图片
        </button>
      </div>
      <small class="private">
        <LockKeyhole size={13} />
        只在这台设备上画出来，没有上传
      </small>
    </Modal>
  )
}
/** 首页上的一行告知。不弹窗，不带数字，点了才打开。 */
export function Notice({
  title,
  action,
  open,
  dismiss,
}: {
  title: string
  action: string
  open: () => void
  dismiss: () => void
}) {
  return (
    <div class="notice" role="status">
      <button class="text" onClick={open}>
        <i class="sigil" aria-hidden="true" />
        <span>{title}</span>
        <b>{action}</b>
      </button>
      <button class="icon" aria-label="不看" onClick={dismiss}>
        <X />
      </button>
    </div>
  )
}
/** 解锁的画面，整屏看，也能存下来。 */
export function Picture({ theme, close }: { theme: Theme; close: () => void }) {
  const src = `./${theme}-unlock.webp`
  return (
    <Modal title="连续 30 天" close={close}>
      <img class="unlocked" src={src} alt="" width={1024} height={1824} />
      <button
        class="soft again"
        onClick={() =>
          void fetch(src)
            .then((r) => r.blob())
            .then((b) => keep(b, `星笺记账-${theme}.webp`))
        }
      >
        <ArrowDownToLine size={18} /> 保存图片{' '}
      </button>{' '}
      <p>角色形象出自 ZipZipPipe 的 AI 娘系列，请勿用于商业用途。</p>{' '}
    </Modal>
  )
}
