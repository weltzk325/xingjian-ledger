import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { ArrowDownToLine, LockKeyhole, Share2 } from 'lucide-preact'
import type { Book } from './model'
import { native } from './native'
import { rowsIn, type Period } from './period'
import { keep, send, sheet } from './picture'
import { poster, said, tall, type Order } from './poster'
import { choices, facts, flip, heading, marks, portions, type Look } from './share'
import { hues } from './slices'
import type { Theme } from './theme'
import { Modal } from './ui'

const looks: Look[] = ['me', 'days', 'keep']
const keepsake = { gpt: '星座', claude: '一页信', gemini: '拍立得' }
/** key 是这张图对应的全部选项，和现在的选项对不上就不能分享。 */
type Shot = { key: string; blob: Blob; url: string }

/** 统计页的分享图。图提前画好，点下去马上能弹出系统菜单。 */
export function Share({
  book,
  period,
  theme,
  today,
  close,
}: {
  book: Book
  period: Period
  theme: Theme
  today: string
  close: () => void
}) {
  const data = useMemo(() => {
    const rows = rowsIn(book.entries, period)
    const { kinds, days } = marks(rows, period, theme)
    // 一年里取记得最勤的那个月的画
    const busy = new Map<number, number>()
    for (const e of rows) {
      const m = +e.date.slice(5, 7)
      busy.set(m, (busy.get(m) ?? 0) + 1)
    }
    const month =
      period.unit === '年'
        ? [...busy].reduce((a, b) => (b[1] > a[1] ? b : a))[0]
        : +period.start.slice(5, 7)
    return { facts: facts(book, rows), kinds, days, parts: portions(rows), month }
  }, [book, period, theme])
  const items = useMemo(() => looks.map((look) => choices(look, data)), [data])
  const [on, light] = useState(() => items.map((l) => l.filter((i) => i.on).map((i) => i.key)))
  const [at, move] = useState(0)
  const [size, stretch] = useState<keyof typeof tall>('3:4')
  const [sign, write] = useState(true)
  const [talk, speak] = useState(true)
  const [shots, shoot] = useState<(Shot | undefined)[]>([])
  const [failed, fail] = useState(false)
  const gallery = useRef<HTMLDivElement>(null)

  const colors = useMemo(() => hues(book.entries, '支出'), [book])
  const order = (i: number): Order => ({
    look: looks[i],
    theme,
    period,
    today,
    size,
    sign,
    talk,
    colors,
    month: data.month,
    facts: data.facts.filter((f) => on[0].includes(f.unit)).slice(0, 3),
    days: new Map(
      [...data.days].map(([day, keys]) => [
        day,
        keys.filter((k) => on[1].includes(k)).map((k) => data.kinds.find((m) => m.key === k)!),
      ]),
    ),
    parts: data.parts.filter((p) => on[2].includes(p.name)),
  })
  const keys = looks.map((look, i) => JSON.stringify([look, theme, size, sign, talk, on[i]]))
  const made = useRef<(Shot | undefined)[]>([])
  useEffect(() => {
    let live = true
    void (async () => {
      // 先画正在看的这张
      for (const i of [at, ...looks.keys()]) {
        if (made.current[i]?.key === keys[i]) continue
        const blob = await poster(order(i)).catch(() => null)
        if (!live) return
        if (!blob) {
          fail(true)
          continue
        }
        const old = made.current[i]
        made.current[i] = { key: keys[i], blob, url: URL.createObjectURL(blob) }
        shoot([...made.current])
        if (old) setTimeout(() => URL.revokeObjectURL(old.url), 1000)
      }
    })()
    return () => {
      live = false
    }
  }, [at, ...keys])
  useEffect(() => () => made.current.forEach((s) => s && URL.revokeObjectURL(s.url)), [])

  const go = (i: number) => {
    move(i)
    const box = gallery.current!
    box.scrollTo({ left: (box.children[i] as HTMLElement).offsetLeft - box.offsetLeft - 32 })
  }
  const shot = shots[at]
  const ready = shot?.key === keys[at] ? shot : undefined
  const { title } = heading(period, today)
  const name = `星笺-${title.replace(/ – /, '到')}-${at + 1}.jpg`
  const menu = !native && !!shot && sheet(new File([shot.blob], name, { type: 'image/jpeg' }))
  const names = [
    { 周: '这一周的我', 月: '这个月的我', 年: '这一年的我' }[period.unit],
    period.unit === '年' ? '一格一月' : '一格一天',
    keepsake[theme],
  ]
  return (
    <Modal title="分享图" close={close}>
      <div class="segment">
        {names.map((n, i) => (
          <button key={n} aria-pressed={i === at} onClick={() => go(i)}>
            {n}
          </button>
        ))}
      </div>
      <div
        class={'gallery' + (size === '9:16' ? ' long' : '')}
        ref={gallery}
        onScroll={(e) => {
          const box = e.currentTarget
          const step =
            (box.children[1] as HTMLElement).offsetLeft -
            (box.children[0] as HTMLElement).offsetLeft
          const i = Math.max(0, Math.min(2, Math.round(box.scrollLeft / step)))
          if (i !== at) move(i)
        }}
      >
        {looks.map((look, i) => (
          <figure key={look} class={shots[i]?.key === keys[i] ? '' : 'drawing'}>
            {shots[i] && <img src={shots[i]!.url} alt={said(order(i))} />}
          </figure>
        ))}
      </div>
      {failed && !ready && <p role="alert">这张没画出来，关掉再试一次。</p>}
      {!!items[at].length && (
        <>
          <small class="tip">
            {['点一下选或不选，最多三件', '点掉的只画成一颗星', '点掉的并进「其余」，不写名字'][at]}
          </small>
          <div class="picks">
            {items[at].map((item) => (
              <button
                key={item.key}
                aria-pressed={on[at].includes(item.key)}
                onClick={() =>
                  light(on.map((l, i) => (i === at ? flip(looks[at], l, item.key) : l)))
                }
              >
                {item.text}
              </button>
            ))}
          </div>
        </>
      )}
      <div class="knobs">
        <label class="toggle">
          <input type="checkbox" checked={talk} onChange={(e) => speak(e.currentTarget.checked)} />
          她的话
        </label>
        <label class="toggle">
          <input type="checkbox" checked={sign} onChange={(e) => write(e.currentTarget.checked)} />
          应用名
        </label>
        <label class="toggle">
          <input
            type="checkbox"
            checked={size === '9:16'}
            onChange={(e) => stretch(e.currentTarget.checked ? '9:16' : '3:4')}
          />
          长一点
        </label>
      </div>
      <div class="actions">
        {native && (
          <button class="soft" disabled={!ready} onClick={() => void keep(ready!.blob, name)}>
            <ArrowDownToLine size={18} />
            保存
          </button>
        )}
        <button
          class="primary"
          disabled={!ready}
          onClick={() => void (native ? send : keep)(ready!.blob, name)}
        >
          {native || menu ? <Share2 size={18} /> : <ArrowDownToLine size={18} />}
          {native ? '分享' : menu ? '分享或保存' : '保存图片'}
        </button>
      </div>
      <small class="private">
        <LockKeyhole size={13} />
        没有金额、备注和人名，只在这台设备上画，没有上传
      </small>
    </Modal>
  )
}
