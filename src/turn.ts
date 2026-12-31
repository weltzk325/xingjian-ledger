import { calm } from './spring'
import type { Theme } from './theme'

const bounce =
  'linear(0, .31 6%, .82 13%, 1.08 20%, 1.12 26%, 1.06 36%, .985 47%, .98 55%, 1 71%, 1)'
const spring = () =>
  CSS.supports('transition-timing-function', bounce) ? bounce : 'cubic-bezier(.3,1.4,.45,1)'

/** 切页：旧的一页往一边滑走。留一份影子做这件事，新页不用等它。 */
export function leave(main: HTMLElement, side: number) {
  if (calm()) return
  const at = main.getBoundingClientRect()
  const ghost = main.cloneNode(true) as HTMLElement
  ghost.className += ' ghost'
  ghost.inert = true
  ghost.setAttribute('aria-hidden', 'true')
  Object.assign(ghost.style, { top: at.top + 'px', left: at.left + 'px', width: at.width + 'px' })
  main.after(ghost)
  // 画布不会跟着拷贝，像素小兽补画一遍
  const from = main.querySelectorAll<HTMLCanvasElement>('.chibi canvas')
  ghost.querySelectorAll<HTMLCanvasElement>('.chibi canvas').forEach((c, i) => {
    if (from[i].width) c.getContext('2d')?.drawImage(from[i], 0, 0)
  })
  ghost.animate(
    [
      { translate: '0', opacity: 1 },
      { translate: -side * 26 + '% 0', opacity: 0 },
    ],
    { duration: 240, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' },
  ).onfinish = () => ghost.remove()
}
/** 新的一页一块接一块弹进来。用 translate，不碰各块自己的 transform。 */
export function arrive(main: HTMLElement, side: number) {
  if (calm()) return
  const blocks = [
    ...main.querySelectorAll<HTMLElement>(':scope > *, :scope > .almanac > *'),
    // 没说话的气泡本来就看不见，别把它带出来
  ].filter((el) => !el.matches('.almanac, .bubble'))
  blocks.slice(0, 9).forEach((el, i) =>
    el.animate(
      [
        { translate: side * (54 + i * 16) + 'px 0', opacity: 0 },
        { opacity: 1, offset: 0.3 },
        { translate: '0', opacity: 1 },
      ],
      { duration: 620, delay: i * 34, easing: spring(), fill: 'backwards' },
    ),
  )
}

/** 点一下，手指底下留个印子：GPT 是星芒，Claude 是小花，Gemini 是猫爪。 */
export function stamps(theme: Theme) {
  let from = { x: 0, y: 0 }
  const down = (e: PointerEvent) => (from = { x: e.clientX, y: e.clientY })
  const add = (e: MouseEvent) => {
    // 键盘触发的点击没有位置；拖完松手也不算点
    if (calm() || !e.detail) return
    if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 12) return
    const mark = document.createElement('i')
    mark.className = 'stamp ' + theme
    mark.style.left = e.clientX + 'px'
    mark.style.top = e.clientY + 'px'
    ;(document.querySelector('dialog[open]') ?? document.querySelector('.root'))?.append(mark)
    const tilt = Math.random() * 50 - 25
    mark.animate(
      [
        { transform: `rotate(${tilt}deg) scale(.3)`, opacity: 0 },
        { transform: `rotate(${tilt}deg) scale(1.15)`, opacity: 0.9, offset: 0.25 },
        { transform: `rotate(${tilt}deg) scale(1)`, opacity: 0.8, offset: 0.45 },
        { transform: `rotate(${tilt}deg) scale(1.05)`, opacity: 0 },
      ],
      { duration: 620, easing: 'ease-out' },
    ).onfinish = () => mark.remove()
  }
  document.addEventListener('pointerdown', down, true)
  document.addEventListener('click', add)
  return () => {
    document.removeEventListener('pointerdown', down, true)
    document.removeEventListener('click', add)
  }
}
