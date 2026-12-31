import { native, saveNative, shareNative } from './native'
import type { Figure } from './report'
import type { Theme } from './theme'

export const load = (src: string) =>
  new Promise<HTMLImageElement>((done, fail) => {
    const img = new Image()
    img.onload = () => done(img)
    img.onerror = fail
    img.src = src
  })
export type Dot = { x: number; y: number }
/** 把星图图标的轮廓拆成线和点。每格 48，坐标在格内。 */
export async function outline({ cell }: Figure) {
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
export const scenes: Record<Theme, { x: number; w: number; from: Dot }> = {
  gpt: { x: 600, w: 1080, from: { x: 890, y: 605 } },
  claude: { x: 0, w: 860, from: { x: 430, y: 120 } },
  gemini: { x: 0, w: 860, from: { x: 430, y: 120 } },
}
/** 手机浏览器的系统菜单里能直接收图片。 */
export const sheet = (file: File) =>
  matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [file] })
const encoded = (blob: Blob) =>
  new Promise<string>((done) => {
    const reader = new FileReader()
    reader.onload = () => done(String(reader.result))
    reader.readAsDataURL(blob)
  })
/**
 * 存图片：安卓走系统保存，手机浏览器走系统菜单里的「存储图像」，电脑直接下载。
 * 系统菜单必须在点下去的当时就弹，所以图要先画好再传进来，这里之前不能有等待。
 */
export async function keep(blob: Blob, name: string) {
  if (native) return saveNative(native, name, blob.type, await encoded(blob))
  const file = new File([blob], name, { type: blob.type })
  if (sheet(file))
    try {
      return await navigator.share({ files: [file] })
    } catch (e) {
      // 用户自己关掉菜单不算失败；其他情况退回下载
      if (e instanceof DOMException && e.name === 'AbortError') return
    }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
/** 安卓应用里弹出系统分享菜单。 */
export const send = async (blob: Blob, name: string) =>
  native && shareNative(native, name, blob.type, await encoded(blob))
