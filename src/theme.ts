import { native } from './native.ts'

/** 每个主题各是一个完整的世界，画面随所在页面变化，不单独挑选。图片在 style.css 中按主题指定。 */
export const themes = {
  gpt: {
    name: 'GPT',
    note: '星海、银龙与龙娘',
    bar: '#0b1019',
    empty: '今夜的星图还空着。记下第一笔，就会亮起一颗星。',
  },
  claude: {
    name: 'Claude',
    note: '书房、暖阳与文学少女',
    bar: '#faf6ef',
    empty: '这一页还空着。……我只是碰巧在看书，才没有在等你。',
  },
  gemini: {
    name: 'Gemini',
    note: '群星、双子与猫娘',
    bar: '#211d31',
    empty: '喵？一颗星星都还没有！快记下第一笔，我帮你抱着。',
  },
} as const
export type Theme = keyof typeof themes
export type Look = { theme: Theme; art: boolean }

/** 读取主题偏好。早期版本可以单独选画面，其中「无图」对应关闭插画，其余并入所属主题。 */
export function readLook(get: (key: string) => string | null): Look {
  const saved = get('yl-theme')
  const theme = saved && Object.hasOwn(themes, saved) ? (saved as Theme) : 'gpt'
  const art = get('yl-art')
  return {
    theme,
    art: art ? art !== 'off' : saved !== 'plain' && get('yl-scene-' + theme) !== 'none',
  }
}
/** 让系统状态栏和页面回弹区跟随主题。 */
export function paint(theme: Theme) {
  const { bar } = themes[theme]
  document.body.style.background = bar
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', bar)
  native?.paint(bar, parseInt(bar.slice(1, 3), 16) > 128)
}
