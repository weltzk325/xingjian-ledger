import type { Face, Layer, Sprite } from './sprites'

/** 这一帧的姿态，数值连续，画的时候才落到整格上。 */
export interface Pose {
  /** 高矮，1 为原样，小于 1 压扁。 */
  flat: number
  /** 身子往一侧歪，正数向右。 */
  lean: number
  /** 看向哪里，-1 到 1。 */
  lookX: number
  lookY: number
  /** 左右耳朵（钳子）是否抖起来。 */
  earL: boolean
  earR: boolean
  /** 尾巴两帧。 */
  tail: 0 | 1
  /** 拎着时头不动、下面晃。 */
  hang: boolean
  /** 整个身子顺时针转了几个直角。 */
  turns?: number
  face: Face
}
const width = 24

function stamp(grid: string[][], layer: Layer, dx = 0, dy = 0) {
  layer.rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (row[c] === '.') continue
      const line = grid[layer.at[1] + dy + r]
      const x = layer.at[0] + dx + c
      if (line && x >= 0 && x < width) line[x] = row[c]
    }
  })
}
/** 按顺序抽掉或加倍几行几列。像素画不能缩放，只能这样改高矮，边缘才永远是整格。 */
function seams(length: number, order: number[], count: number) {
  const times = Array<number>(length).fill(1)
  for (let i = 0; i < Math.min(Math.abs(count), order.length); i++)
    times[order[i]] += count < 0 ? -1 : 1
  return times.flatMap((n, at) => Array<number>(n).fill(at))
}
/** 拼好这一帧的格子。 */
export function compose(sprite: Sprite, p: Pose): string[][] {
  const { body } = sprite
  const grid = body.map(() => Array<string>(width).fill('.'))
  for (const layer of sprite.back[p.tail]) stamp(grid, layer)
  stamp(grid, { at: [0, 0], rows: body.map((half) => half + [...half].reverse().join('')) })
  stamp(grid, sprite.ears.left[+p.earL])
  stamp(grid, sprite.ears.right[+p.earR])
  for (const layer of sprite.front) stamp(grid, layer)
  const [lx, ly] = [Math.round(p.lookX), -Math.round(p.lookY)]
  for (const layer of sprite.faces[p.face]) stamp(grid, layer, lx, ly)
  // 高一格就窄一点，矮一格就宽一点
  const step = Math.max(-6, Math.min(5, Math.round((p.flat - 1) * body.length)))
  const rows = seams(body.length, step < 0 ? sprite.squash : sprite.stretch, step)
  const wide = Math.round(-step * 0.62)
  const half = seams(width / 2, wide > 0 ? sprite.widen : sprite.narrow, wide)
  const cols = [...half, ...half.map((c) => width - 1 - c).reverse()]
  let out = rows.map((r) => cols.map((c) => grid[r][c]))
  for (let i = (((p.turns ?? 0) % 4) + 4) % 4; i > 0; i--)
    out = out[0].map((_, c) => out.map((row) => row[c]).reverse())
  return out
}
/** 把一帧画到画布上：底边正中落在 (x, y)，一格 unit 像素。 */
export function paint(
  g: CanvasRenderingContext2D,
  sprite: Sprite,
  p: Pose,
  x: number,
  y: number,
  unit: number,
) {
  const grid = compose(sprite, p)
  const tall = grid.length
  grid.forEach((row, r) => {
    const up = (tall - 1 - r) / tall
    // 歪的时候一行一行错开整格，边缘还是方的
    const shift = Math.round(p.lean * (p.hang ? (1 - up) ** 1.4 : up ** 1.4) * 5)
    const left = Math.round(x / unit - row.length / 2) + shift
    const top = Math.round(y / unit) - tall + r
    for (let c = 0; c < row.length;) {
      const ink = row[c]
      let end = c + 1
      while (end < row.length && row[end] === ink) end++
      if (ink !== '.') {
        g.fillStyle = sprite.ink[ink]
        g.fillRect((left + c) * unit, top * unit, (end - c) * unit, unit)
      }
      c = end
    }
  })
}

/** 冒出来的小东西，也是像素块。 */
export interface Spark {
  kind: 'star' | 'heart' | 'note' | 'sleep' | 'sweat' | 'ask'
  x: number
  y: number
  vx: number
  vy: number
  life: number
}
const shapes: Record<Spark['kind'], [colour: string, rows: string[]]> = {
  star: ['#ffdf9a', ['..#..', '.###.', '#####', '.###.', '..#..']],
  heart: ['#ff7f9f', ['##.##', '#####', '#####', '.###.', '..#..']],
  note: ['#c5b5f3', ['.###', '.#.#', '.#.#', '##.#', '##..']],
  sleep: ['#a6c8ea', ['####', '..#.', '.#..', '####']],
  sweat: ['#7fcfff', ['.#.', '###', '###']],
  ask: ['#ffdf9a', ['###.', '...#', '..#.', '....', '..#.']],
}
export function spark(g: CanvasRenderingContext2D, s: Spark, x: number, y: number, unit = 2) {
  const [colour, rows] = shapes[s.kind]
  g.fillStyle = colour
  // 快没了就闪一闪，不渐隐，像素不该半透明
  if (s.life < 0.3 && Math.floor(s.life * 24) % 2) return
  const [left, top] = [Math.round(x), Math.round(y)]
  rows.forEach((row, r) =>
    [...row].forEach((c, i) => {
      if (c === '#') g.fillRect(left + i * unit, top + r * unit, unit, unit)
    }),
  )
}
