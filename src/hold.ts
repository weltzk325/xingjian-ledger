import type { Pose } from './pixel'
import { compose } from './pixel'
import type { Sprite } from './sprites'

/** 手指和她被抓住的那一头之间，隔着多长一段看不见的线，单位 CSS 像素。在真机上试出来的。 */
export const cord = 18
/** 抓在她身上哪儿：后颈，耳朵（角、花），肚子，侧面，脚。 */
export type Part = 'nape' | 'ear' | 'belly' | 'side' | 'feet'
/** x 从身子正中往右数，y 从脚底往上数，单位像素。手指粗，每一块都尽量分得大。 */
export function partOf(x: number, y: number): Part {
  if (y < 19) return 'feet'
  if (y > 45) return Math.abs(x) > 14 ? 'ear' : 'nape'
  return Math.abs(x) > 19 ? 'side' : 'belly'
}
/**
 * 抓住的那一头朝上，所以整个身子要转几个直角，正数顺时针。
 * shift 是身子正中该偏开手指多少，这样手指正对着的还是抓住的那一点。
 */
export function holdBy(x: number, y: number, tall: number) {
  const part = partOf(x, y)
  const near = (n: number) => Math.max(-20, Math.min(20, n))
  if (part === 'feet') return { part, turns: x < 0 ? 2 : -2, shift: near(x) }
  if (part === 'side')
    return x < 0
      ? { part, turns: 1, shift: near(tall / 2 - y) }
      : { part, turns: -1, shift: near(y - tall / 2) }
  return { part, turns: 0, shift: near(-x) }
}
/** 转过几个直角以后，从最底下一格到最上面有东西的那一格有多高，单位是格。 */
export function heights(sprite: Sprite) {
  const pose: Pose = {
    flat: 1,
    lean: 0,
    lookX: 0,
    lookY: 0,
    earL: false,
    earR: false,
    tail: 0,
    hang: true,
    face: 'held',
  }
  return [0, 1, 2, 3].map((turns) => {
    const grid = compose(sprite, { ...pose, turns })
    return grid.length - grid.findIndex((row) => row.some((c) => c !== '.'))
  })
}
