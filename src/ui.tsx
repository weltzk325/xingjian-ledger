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
  Laptop,
  KeyRound,
  Sprout,
  Gift,
  Trophy,
  Smartphone,
  Shirt,
  Footprints,
  Handbag,
  Brush,
  CookingPot,
  CupSoda,
  CakeSlice,
  Apple,
  Wine,
  Cat,
  Dog,
  Flower2,
  Bike,
  Car,
  BedDouble,
  Clapperboard,
  MicVocal,
  Dumbbell,
  Camera,
  Lightbulb,
  Wifi,
  Scissors,
  Pill,
  Smile,
  Armchair,
  ToyBrick,
  type LucideIcon,
} from 'lucide-preact'
import type { Preset } from './model'
import { labelOf } from './labels'
/** 线条图标，以及它在手绘图集 *-icons.webp（4 列 × 5 行）里的序号。 */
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
  兼职: [Laptop, 15],
  房租: [KeyRound, 16],
  投资: [Sprout, 17],
  人情: [Gift, 18],
  奖金: [Trophy, 19],
}
/** 与 labels.ts 同序，给没有手绘标签的主题用。 */
const things: LucideIcon[] = [
  Smartphone,
  Laptop,
  Shirt,
  Footprints,
  Handbag,
  Brush,
  CookingPot,
  CupSoda,
  CakeSlice,
  Apple,
  Wine,
  Cat,
  Dog,
  Flower2,
  Bike,
  Car,
  BedDouble,
  Clapperboard,
  MicVocal,
  Dumbbell,
  Camera,
  Lightbulb,
  Wifi,
  Scissors,
  Pill,
  Smile,
  Armchair,
  ToyBrick,
]
/** 4 列图集里第 cell 格的背景位置。 */
const spot = (cell: number, rows: number) =>
  `${((cell % 4) * 100) / 3}% ${(Math.floor(cell / 4) * 100) / (rows - 1)}%`
/** 先认备注里的东西，再看分类，自建分类按名字认。 */
export function Badge({ item }: { item: Pick<Preset, 'category' | 'note'> }) {
  const own = (name: string) => (Object.hasOwn(icons, name) ? icons[name] : undefined)
  const named = own(item.note)
  const known = own(item.category)
  const thing = named
    ? undefined
    : (labelOf(item.note) ?? (known ? undefined : labelOf(item.category)))
  const [icon, cell] = named ?? known ?? [Tag, 14]
  const Icon = thing === undefined ? icon : things[thing]
  return (
    <span
      class={thing === undefined ? 'badge' : 'badge thing'}
      style={{
        '--drawn': spot(cell, 5),
        ...(thing !== undefined && { '--label': spot(thing, 7) }),
      }}
    >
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
