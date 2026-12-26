import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import {
  CalendarClock,
  ChevronRight,
  Compass,
  ScrollText,
  Gift,
  History,
  Tags,
  Sparkles,
  Target,
  Zap,
} from 'lucide-preact'
import { Modal } from './ui'
import { themes, type Theme } from './theme'

/** 依次照亮真实的按钮。at 可以对应多个元素，照亮它们合起来的范围。 */
const steps = [
  {
    at: '.presets',
    title: '常买的，点一下',
    text: '点「早餐」，填金额，保存就好。价钱固定的，在「管理」里先写好，以后点一下就记入今天。',
  },
  {
    at: '.new',
    title: '其他的，从这里记',
    text: '金额可以直接写算式，例如 12.5+8。分类选「人情」，还能写下对象和场合。',
  },
  {
    at: 'nav button:last-child',
    title: '钱花在哪，看统计',
    text: '按周、月、年看。折线和圆环都能点开看账单，人情往来会按人算净额。',
  },
  {
    at: '.theme-button, .settings',
    title: '换主题，管备份',
    text: '调色盘换主题。齿轮里有预算、提醒、分类和功能指南。账单只存在这台设备里，请隔一阵导出一次备份。',
  },
]
export function Tour({ theme, close }: { theme: Theme; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const [step, go] = useState(0)
  const [spot, light] = useState<Record<'left' | 'top' | 'width' | 'height', string>>()
  const [place, put] = useState<{ left: string; top: string }>()
  const { at, title, text } = steps[step]
  const last = step === steps.length - 1
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  useLayoutEffect(() => {
    function measure() {
      const targets = [...document.querySelectorAll(at)].filter((e) => e.getClientRects().length)
      targets[0]?.scrollIntoView({ block: 'nearest' })
      const boxes = targets.map((e) => e.getBoundingClientRect())
      if (!boxes.length) return
      const pad = 7
      const left = Math.min(...boxes.map((b) => b.left)) - pad
      const top = Math.min(...boxes.map((b) => b.top)) - pad
      const width = Math.max(...boxes.map((b) => b.right)) + pad - left
      const height = Math.max(...boxes.map((b) => b.bottom)) + pad - top
      light({ left: left + 'px', top: top + 'px', width: width + 'px', height: height + 'px' })
      const { offsetWidth: w, offsetHeight: h } = card.current!
      const below = top + height + 16
      put({
        left: Math.max(16, Math.min(innerWidth - w - 16, left + width / 2 - w / 2)) + 'px',
        top: Math.max(16, below + h + 16 < innerHeight ? below : top - h - 16) + 'px',
      })
    }
    measure()
    window.addEventListener('resize', measure)
    // 页面中途变高变矮时，光圈跟着目标走
    const watch = new ResizeObserver(measure)
    watch.observe(document.body)
    return () => {
      window.removeEventListener('resize', measure)
      watch.disconnect()
    }
  }, [at])
  return (
    <dialog ref={ref} class="tour" aria-label="新手引导" onCancel={close}>
      <i class="spot" style={spot} />
      <div class="guide-card" ref={card} style={place}>
        <i class="face" aria-hidden="true" />
        <div aria-live="polite">
          {!step && <small>{themes[theme].hello}</small>}
          <h2>{title}</h2>
          <p>{text}</p>
        </div>
        <div class="guide-foot">
          <small>
            {step + 1} / {steps.length}
          </small>
          {!last && (
            <button class="text" onClick={close}>
              跳过
            </button>
          )}
          <button class="primary" autoFocus onClick={() => (last ? close() : go(step + 1))}>
            {last ? '开始记账' : '下一步'}
          </button>
        </div>
      </div>
    </dialog>
  )
}

const features = [
  [Zap, '一键记账', '在「管理」里写好固定金额，点一下就记入今天。金额也能写算式，例如 12.5+8。'],
  [CalendarClock, '每月账单', '房租、话费在「管理」里选每月几号，到那天首页会提示。'],
  [Gift, '人情往来', '分类选「人情」，写下对象和场合，统计页按人算净额。'],
  [
    Tags,
    '分类',
    '支出和收入各用各的，在设置的「分类管理」里调整。备注写了火锅、猫粮，图标会跟着换。',
  ],
  [Target, '每月预算', '在设置里填额度，首页显示还能花多少。'],
  [
    Sparkles,
    '她们会回应',
    '记账、藏金额、快超支时都有反应。点一下，会说今天还能花多少，多点几下试试。',
  ],
  [ScrollText, '每月星图', '每个月的账连成一个星座。月初告诉你，以前的在统计页看。'],
  [History, '备份', '账单只在这台设备里。请定期导出 JSON，可以完整恢复。'],
] as const
export function Guide({ close, tour }: { close: () => void; tour: () => void }) {
  return (
    <Modal title="功能指南" close={close}>
      <button class="soft again" onClick={tour}>
        <Compass size={18} />
        带我走一遍
        <ChevronRight size={16} />
      </button>
      <ul class="features">
        {features.map(([Icon, title, text]) => (
          <li>
            <Icon size={20} />
            <div>
              <strong>{title}</strong>
              <p>{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
