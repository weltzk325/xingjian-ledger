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
const icons: Record<string, LucideIcon> = {
  早餐: Croissant,
  咖啡: Coffee,
  拿铁咖啡: Coffee,
  午餐: Soup,
  餐饮: Utensils,
  零食: Cookie,
  交通: TrainFront,
  购物: ShoppingBag,
  办公: BriefcaseBusiness,
  学习: BookOpen,
  娱乐: Gamepad2,
  居家: House,
  医疗: HeartPulse,
  旅行: Plane,
  工资: Wallet,
}
export function Badge({ item }: { item: Pick<Preset, 'category' | 'note'> }) {
  const Icon = Object.hasOwn(icons, item.note)
    ? icons[item.note]
    : Object.hasOwn(icons, item.category)
      ? icons[item.category]
      : Tag
  return (
    <span class="badge">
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
