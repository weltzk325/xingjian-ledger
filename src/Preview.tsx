import { useEffect, useRef, useState } from 'preact/hooks'
import {
  ArrowUpRight,
  BatteryFull,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Copy,
  Maximize2,
  RefreshCw,
  Share,
  Signal,
  Wifi,
} from 'lucide-preact'

type Device = {
  name: string
  width: number
  height: number
  /** 状态栏高度与底部横条安全区，单位 CSS 像素。 */
  top: number
  bottom: number
  /** Safari 底部地址栏与工具栏展开时的高度。 */
  chrome: number
  camera?: 'notch' | 'island'
}
const devices: Device[] = [
  { name: '小屏 SE', width: 320, height: 568, top: 20, bottom: 0, chrome: 94 },
  { name: 'iPhone SE', width: 375, height: 667, top: 20, bottom: 0, chrome: 94 },
  { name: 'iPhone 12', width: 390, height: 844, top: 47, bottom: 34, chrome: 133, camera: 'notch' },
  {
    name: 'iPhone 15',
    width: 393,
    height: 852,
    top: 59,
    bottom: 34,
    chrome: 133,
    camera: 'island',
  },
  {
    name: '15 Pro Max',
    width: 430,
    height: 932,
    top: 59,
    bottom: 34,
    chrome: 133,
    camera: 'island',
  },
]
type Pad = '' | 'decimal' | 'text'
const padHeight = { '': 0, decimal: 291, text: 336 }
const typed = 'input:not([type=checkbox],[type=file],[type=time],[type=datetime-local])'

export function Preview() {
  const [size, setSize] = useState(390)
  const [demo, example] = useState(true)
  const [safari, browse] = useState(false)
  const [key, reload] = useState(0)
  const [fit, auto] = useState(true)
  const [pad, type] = useState<Pad>('')
  const [bar, tint] = useState('#0c1017')
  const [view, resize] = useState([innerWidth, innerHeight])
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    document.title = 'iPhone 预览 · 星笺记账'
    const change = () => resize([innerWidth, innerHeight])
    addEventListener('resize', change)
    return () => removeEventListener('resize', change)
  }, [])
  const device = devices.find((d) => d.width === size)!
  const { width, height, top } = device
  const below = safari ? device.chrome : 0
  const keyboard = Math.max(0, padHeight[pad] - below)
  const scale = fit
    ? Math.min(1, (view[0] - 48) / width, (view[1] - (view[0] < 820 ? 215 : 160)) / height)
    : 1
  const url = demo ? './?demo=1' : './'
  /** env() 在桌面浏览器恒为 0，由预览把真机数值写进应用的变量。 */
  function inset() {
    const style = frame.current?.contentDocument?.documentElement?.style
    style?.setProperty('--safe-bottom', (safari ? 0 : device.bottom) + 'px')
    style?.setProperty('--keyboard', keyboard + 'px')
  }
  useEffect(inset)
  function connect() {
    const doc = frame.current?.contentDocument
    if (!doc) return
    inset()
    type('')
    const meta = doc.querySelector('meta[name=theme-color]')
    const read = () => tint(meta?.getAttribute('content') ?? '#0c1017')
    read()
    if (meta) new MutationObserver(read).observe(meta, { attributes: true })
    // 桌面上按下按钮会让输入框先失焦。等松手再收键盘，否则按钮会从指针下移走。
    let pressed = false
    const settle = () => {
      if (pressed) return
      const el = doc.activeElement
      type(
        !el?.matches(typed) || (el as HTMLInputElement).inputMode === 'none'
          ? ''
          : (el as HTMLInputElement).inputMode === 'decimal'
            ? 'decimal'
            : 'text',
      )
    }
    doc.addEventListener('pointerdown', () => (pressed = true), true)
    for (const name of ['pointerup', 'pointercancel'])
      doc.addEventListener(
        name,
        () => {
          pressed = false
          setTimeout(settle, 60)
        },
        true,
      )
    doc.addEventListener('focusin', () => setTimeout(settle))
    doc.addEventListener('focusout', () => setTimeout(settle))
    // 弹窗被移除时浏览器不一定派发 focusout
    new MutationObserver(() => setTimeout(settle)).observe(doc.body, {
      childList: true,
      subtree: true,
    })
    settle()
  }
  const light = parseInt(bar.slice(1, 3), 16) > 128
  return (
    <div class="studio">
      <div class="studio-tools">
        <h1>
          <img alt="" width="26" src="./mark.webp" />
          手机预览
        </h1>
        <div class="studio-controls">
          <select
            aria-label="设备尺寸"
            value={size}
            onChange={(e) => setSize(+e.currentTarget.value)}
          >
            {devices.map((d) => (
              <option value={d.width}>
                {d.name} · {d.width} × {d.height}
              </option>
            ))}
          </select>
          <select
            aria-label="打开方式"
            value={safari ? 'safari' : 'app'}
            onChange={(e) => browse(e.currentTarget.value === 'safari')}
          >
            <option value="app">主屏幕图标</option>
            <option value="safari">Safari</option>
          </select>
          <select
            aria-label="预览账本"
            value={demo ? 'demo' : 'personal'}
            onChange={(e) => example(e.currentTarget.value === 'demo')}
          >
            <option value="demo">示例账本</option>
            <option value="personal">个人账本</option>
          </select>
          <button title="切换原始尺寸与适应窗口" onClick={() => auto(!fit)}>
            <Maximize2 size={15} />
            {fit ? '适应窗口' : '100%'}
          </button>
          <button aria-label="重新载入" title="重新载入" onClick={() => reload(key + 1)}>
            <RefreshCw size={17} />
          </button>
        </div>
        <a href={url} target="_blank" rel="noopener">
          桌面版 <ArrowUpRight size={16} />
        </a>
      </div>
      <div class="stage">
        <div
          class={'phone ' + (device.camera ?? 'classic')}
          style={{
            width: width * scale + 'px',
            height: height * scale + 'px',
            borderRadius: (device.camera ? 57 : 38) * scale + 'px',
          }}
        >
          <div
            class={'screen' + (light ? ' light' : '')}
            style={{
              width: width + 'px',
              height: height + 'px',
              background: bar,
              transform: `scale(${scale})`,
            }}
          >
            <div class="status" style={{ height: top + 'px' }} aria-hidden="true">
              <time>9:41</time>
              {device.camera && <i class="camera" />}
              <span>
                <Signal size={16} />
                <Wifi size={16} />
                <BatteryFull size={22} />
              </span>
            </div>
            <iframe
              ref={frame}
              key={key}
              src={url}
              title="账本手机预览"
              width={width}
              height={height - top - below}
              onLoad={connect}
            />
            {safari && (
              <div class="safari" style={{ height: below + 'px' }} aria-hidden="true">
                <b>{location.host}</b>
                <div>
                  <ChevronLeft />
                  <ChevronRight />
                  <Share />
                  <BookOpen />
                  <Copy />
                </div>
              </div>
            )}
            {pad && (
              <div
                class={'pad ' + (pad === 'text' ? 'letters' : pad)}
                style={{ height: padHeight[pad] + 'px' }}
                aria-hidden="true"
              >
                {(pad === 'decimal'
                  ? '1 2 3 4 5 6 7 8 9 . 0 ⌫'
                  : 'q w e r t y u i o p a s d f g h j k l ⇧ z x c v b n m ⌫'
                )
                  .split(' ')
                  .map((k) => (
                    <kbd>{k}</kbd>
                  ))}
              </div>
            )}
            {!!device.bottom && <i class="home-bar" aria-hidden="true" />}
          </div>
        </div>
      </div>
      <div class="footnote">
        {demo ? '示例数据，重载后复原' : '个人账本，与当前端口共用，修改会保存'}
        {' · '}
        {Math.round(scale * 100)}%{' · '}键盘为示意，请用电脑键盘输入
      </div>
    </div>
  )
}
