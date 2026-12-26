import { native } from './native.ts'

/** 每个主题各是一个完整的世界，画面随所在页面变化，不单独挑选。图片在 style.css 中按主题指定。 */
export const themes = {
  gpt: {
    name: 'GPT',
    note: '星海、银龙与龙娘',
    bar: '#0a0e17',
    hello: '接下来介绍四个地方。介绍不等于了解，但了解通常从介绍开始。',
    /** 连续记账 30 天后可以看的画面，图片是 public/<主题>-unlock.webp。 */
    unlock: '观星台',
    empty: '目前是空的。空，不代表没有花钱；没有花钱，也不代表不会花。记下第一笔，情况会明确一些。',
  },
  claude: {
    name: 'Claude',
    note: '书房、暖阳与文学少女',
    bar: '#faf6ef',
    hello: '……既然你来了，我就带你看一遍。',
    unlock: '写满的日记',
    empty: '这一页还空着。……我没有在等你。好吧，等了一会儿。',
  },
  gemini: {
    name: 'Gemini',
    note: '群星、双子与猫娘',
    bar: '#211d31',
    hello: '你来啦！极其欢迎喵！把手给我，我带你走一圈。',
    unlock: '双子屋顶',
    empty: '喵？一颗星星都还没有！快记下第一笔，我用这双充满力量的手稳稳接住。',
  },
} as const
export type Theme = keyof typeof themes
export type Look = { theme: Theme; art: boolean; talk: boolean }

/** 读取主题偏好。早期版本可以单独选画面，其中「无图」对应关闭插画，其余并入所属主题。 */
export function readLook(get: (key: string) => string | null): Look {
  const saved = get('yl-theme')
  const theme = saved && Object.hasOwn(themes, saved) ? (saved as Theme) : 'gpt'
  const art = get('yl-art')
  return {
    theme,
    art: art ? art !== 'off' : saved !== 'plain' && get('yl-scene-' + theme) !== 'none',
    talk: get('yl-talk') !== 'off',
  }
}
/** 让系统状态栏和页面回弹区跟随主题。 */
export function paint(theme: Theme) {
  const { bar } = themes[theme]
  document.body.style.background = bar
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', bar)
  native?.paint(bar, parseInt(bar.slice(1, 3), 16) > 128)
}
