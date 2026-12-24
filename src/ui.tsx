import type { ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import {
  Coffee,
  Croissant,
  Utensils,
  TrainFront,
  ShoppingBag,
  BookOpen,
  BriefcaseBusiness,
  Gamepad2,
  House,
  HeartPulse,
  Plane,
  Wallet,
  Cookie,
  Tag,
  X,
  Soup,
  type LucideIcon,
} from 'lucide-preact'
import type { Preset } from './model'
/** 线条图标，以及它在 gemini-icons.webp（4 × 4）里的序号。 */
const icons: Record<string, [LucideIcon, number]> = {
  早餐: [Croissant, 0],
  咖啡: [Coffee, 1],
  拿铁咖啡: [Coffee, 1],
  午餐: [Soup, 2],
  餐饮: [Utensils, 3],
  零食: [Cookie, 4],
  交通: [TrainFront, 5],
  购物: [ShoppingBag, 6],
  办公: [BriefcaseBusiness, 7],
  学习: [BookOpen, 8],
  娱乐: [Gamepad2, 9],
  居家: [House, 10],
  医疗: [HeartPulse, 11],
  旅行: [Plane, 12],
  工资: [Wallet, 13],
}
export function Badge({ item }: { item: Pick<Preset, 'category' | 'note'> }) {
  const [Icon, cell] = Object.hasOwn(icons, item.note)
    ? icons[item.note]
    : Object.hasOwn(icons, item.category)
      ? icons[item.category]
      : [Tag, 14]
  const drawn = `${((cell % 4) * 100) / 3}% ${(Math.floor(cell / 4) * 100) / 3}%`
  return (
    <span class="badge" style={{ '--drawn': drawn }}>
      <Icon size={21} />
    </span>
  )
}
export function money(value: number) {
  const n = Math.abs(value)
  return (
    (value < 0 ? '−' : '') +
    Math.floor(n / 100).toLocaleString('en-US') +
    '.' +
    String(n % 100).padStart(2, '0')
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ComponentChildren
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    dialog.querySelector<HTMLInputElement>('[data-focus]')?.focus()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(event) => {
        if (event.target === ref.current) close()
      }}
    >
      <div class="sheet">
        <div class="heading">
          <h2>{title}</h2>
          <button class="icon" onClick={close} aria-label="关闭">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
