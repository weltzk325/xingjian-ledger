import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Check, Plus, Trash2 } from 'lucide-preact'
import {
  record,
  suits,
  validDate,
  type Book,
  type Kind,
  type Preset,
  type Entry,
  type Plan,
} from './model'
import { Badge, Modal, money } from './ui'
import { now } from './storage'
import { Keypad, usePhone } from './Keypad'
import { calc, isSum } from './calc'
import { isGift, occasions, recentPeople } from './gifts'
import { Plead } from './Companion'
export type Commit = (book: Book, message: string, date?: string, guard?: string) => Promise<void>
/** 切换收支后默认选中的分类。 */
export const firstOf = (categories: string[], kinds: Book['kinds'], kind: Kind) =>
  categories.find((c) => suits(kinds, c, kind)) ?? categories[0]
/** 改账单时，没有填的对象与场合要真正去掉。 */
function revised(old: Entry, next: Partial<Entry>): Entry {
  const { person: _person, occasion: _occasion, ...rest } = old
  return { ...rest, ...next }
}
export function Editor({
  book,
  draft,
  shortcut,
  close,
  commit,
}: {
  book: Book
  draft: Preset | Entry
  shortcut: boolean
  close: () => void
  commit: Commit
}) {
  const entry = 'date' in draft ? draft : null
  const editing = Boolean(draft.id)
  const [item, update] = useState<Preset>(draft)
  const [date, setDate] = useState(entry?.date)
  const [amount, edit] = useState(draft.amount ? (draft.amount / 100).toFixed(2) : '')
  const [pin, setPin] = useState(false)
  const [adding, add] = useState(false)
  const [newCat, rename] = useState('')
  const [categories, setCats] = useState(book.categories)
  const [kinds, setKinds] = useState(book.kinds)
  const [monthly, repeat] = useState(false)
  const [person, meet] = useState(entry?.person ?? '')
  const [occasion, attend] = useState(entry?.occasion ?? '')
  const gift = !shortcut && isGift(item.category)
  const names = useMemo(() => (gift ? recentPeople(book.entries) : []), [gift, book.entries])
  // 只列当前收支用得上的分类。旧账单若记在另一边的分类里，照样显示出来
  const shown = categories.filter((c) => c === item.category || suits(kinds, c, item.kind))
  const [error, report] = useState('')
  const [removing, remove] = useState(false)
  const cash = useRef<HTMLInputElement>(null)
  const phone = usePhone()
  // 写备注或分类名时让位给系统键盘，点回金额再出现数字键
  const [writing, write] = useState(false)
  const pad = phone && !writing
  const shelf = useRef<HTMLDivElement>(null)
  // 手机上分类左右滑动，选中的分类要露出来。弹窗在 Modal 的 effect 里才打开，这里要排在它后面
  useEffect(() => {
    const box = shelf.current
    if (!box) return
    const chosen = box.querySelector<HTMLElement>('[aria-pressed=true]')
    if (!chosen) return
    const a = chosen.getBoundingClientRect()
    const b = box.getBoundingClientRect()
    if (a.left < b.left) box.scrollLeft -= b.left - a.left
    else if (a.right > b.right) box.scrollLeft += a.right - b.right
  }, [item.category, categories, phone, removing])
  const about = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (gift) about.current?.scrollIntoView({ block: 'nearest' })
  }, [gift])
  // 输入算式时随手算出得数，没写完或算不出时不显示
  let sum = ''
  if (isSum(amount))
    try {
      sum = '= ' + money(calc(amount))
    } catch {}
  const saveLabel = shortcut ? '保存快捷键' : '保存账单'
  function create() {
    const cat = newCat.trim()
    if (!cat || shown.includes(cat)) {
      report('请输入新的分类名称')
      return
    }
    // 另一边已有同名分类时，改为两边都能用
    const others = Object.entries(kinds ?? {}).filter(([c]) => c !== cat)
    if (categories.includes(cat)) setKinds(Object.fromEntries(others))
    else {
      setCats([...categories, cat])
      setKinds(Object.fromEntries([...others, [cat, item.kind]]))
    }
    update({ ...item, category: cat })
    add(false)
    rename('')
    report('')
  }
  function save() {
    // 没改过日期就用保存这一刻，避免表单隔夜后记到前一天
    const when = date ?? now()
    try {
      if (adding) {
        create()
        return
      }
      if (!shortcut && !validDate(when)) throw Error('请检查日期和时间')
      const { category, note, kind } = item
      const p: Preset = {
        category,
        note: note.trim(),
        kind,
        id: shortcut && editing ? item.id : crypto.randomUUID(),
        amount: shortcut && !amount.trim() ? 0 : calc(amount),
      }
      let presets = book.presets
      if (pin || shortcut)
        presets =
          shortcut && editing ? presets.map((x) => (x.id === p.id ? p : x)) : [p, ...presets]
      const next: Book = { ...book, categories, kinds, presets }
      if (shortcut) {
        void commit(next, '快捷键已保存')
        return
      }
      const social = {
        ...(gift && person.trim() && { person: person.trim() }),
        ...(gift && occasion.trim() && { occasion: occasion.trim() }),
      }
      // 从日历上记入的，带上是哪个定期账单的哪一期
      const { plan, due } = draft as Partial<Entry>
      const link = plan && due ? { plan, due } : {}
      if (monthly) {
        // 这一笔就是第一期
        const start = when.slice(0, 10)
        const made: Plan = { ...p, id: crypto.randomUUID(), cycle: '月', every: 1, start }
        next.plans = [...(book.plans ?? []), made]
        Object.assign(link, { plan: made.id, due: start })
      }
      const entries = entry
        ? book.entries.map((x) =>
            x.id === entry.id ? revised(entry, { ...p, ...social, id: x.id, date: when }) : x,
          )
        : [record({ ...p, ...social, ...link }, when), ...book.entries]
      void commit({ ...next, entries }, entry ? '账单已修改' : '已记一笔' + kind, when)
    } catch (e) {
      report((e as Error).message)
    }
  }
  if (removing)
    return (
      <Modal title={shortcut ? '删除快捷键' : '删除账单'} close={() => remove(false)}>
        {!shortcut && <Plead />}
        <div class="doomed">
          <Badge item={draft} />
          <div>
            <strong>{draft.note || draft.category}</strong>
            <small>{entry ? entry.date.replace('T', ' ') : '快捷键'}</small>
          </div>
          {!!draft.amount && (
            <b>
              {entry && (entry.kind === '支出' ? '−' : '+')}
              {money(draft.amount)}
            </b>
          )}
        </div>
        <div class="actions">
          <button class="soft" onClick={() => remove(false)}>
            再想想
          </button>
          <button
            class="danger"
            onClick={() =>
              void commit(
                shortcut
                  ? { ...book, presets: book.presets.filter((x) => x.id !== item.id) }
                  : { ...book, entries: book.entries.filter((x) => x.id !== item.id) },
                '已删除',
              )
            }
          >
            确认删除
          </button>
        </div>
      </Modal>
    )
  return (
    <Modal
      title={shortcut ? (editing ? '编辑快捷键' : '新建快捷键') : entry ? '编辑账单' : '记一笔'}
      close={close}
    >
      <form
        class={pad ? 'entry with-keys' : 'entry'}
        onFocusCapture={(e) => {
          const el = e.target as HTMLElement
          if (el !== cash.current && el.matches('input:not([type])')) write(true)
        }}
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <div class="segment">
          {(['支出', '收入'] as const).map((kind) => (
            <button
              type="button"
              aria-pressed={item.kind === kind}
              onClick={() =>
                update({
                  ...item,
                  kind,
                  category:
                    item.kind === kind || suits(kinds, item.category, kind)
                      ? item.category
                      : firstOf(categories, kinds, kind),
                })
              }
            >
              {kind}
            </button>
          ))}
        </div>
        <div class="till">
          {error && <p role="alert">{error}</p>}
          <label class={'cash' + (isSum(amount) ? ' sum' : '')}>
            ¥
            <input
              ref={cash}
              aria-label="金额（元）"
              data-focus
              autoComplete="off"
              inputMode={phone ? 'none' : 'decimal'}
              placeholder={shortcut ? '留空则每次输入' : '0.00'}
              value={amount}
              onFocus={(e) => {
                write(false)
                e.currentTarget.select()
              }}
              onInput={(e) => edit(e.currentTarget.value)}
            />
            <output aria-label="得数">{sum}</output>
          </label>
          {pad && <Keypad input={cash} edit={edit} label={saveLabel} />}
        </div>
        <div class="categories" ref={shelf}>
          {shown.map((c) => (
            <button
              type="button"
              aria-pressed={c === item.category}
              onClick={() => update({ ...item, category: c })}
            >
              <Badge item={{ category: c, note: '' }} />
              <span>{c}</span>
            </button>
          ))}
          <button type="button" aria-label="添加分类" onClick={() => add(!adding)}>
            <span class="badge add">
              <Plus size={20} />
            </span>
            新增
          </button>
        </div>
        {adding && (
          <div class="inline">
            <input
              aria-label="分类名称"
              value={newCat}
              placeholder="分类名称"
              maxLength={32}
              onInput={(e) => rename(e.currentTarget.value)}
            />
            <button type="button" class="soft" onClick={create}>
              确认添加
            </button>
          </div>
        )}
        {gift && (
          <div class="gift" ref={about}>
            <input
              aria-label="对象"
              list="yl-people"
              autoComplete="off"
              maxLength={32}
              placeholder={item.kind === '支出' ? '送给谁' : '谁送的'}
              value={person}
              onInput={(e) => meet(e.currentTarget.value)}
            />
            <input
              aria-label="场合"
              autoComplete="off"
              maxLength={32}
              placeholder="场合"
              value={occasion}
              onInput={(e) => attend(e.currentTarget.value)}
            />
            <datalist id="yl-people">
              {names.map((n) => (
                <option value={n} />
              ))}
            </datalist>
            <div class="chips">
              {occasions.map((o) => (
                <button
                  type="button"
                  aria-pressed={occasion === o}
                  onClick={() => attend(occasion === o ? '' : o)}
                >
                  {o}
                </button>
              ))}
            </div>
          </div>
        )}
        <div class="extra">
          {!shortcut && (
            <div class="fields">
              <label>
                日期
                <input
                  aria-label="日期"
                  type="datetime-local"
                  required
                  value={date ?? now()}
                  onInput={(e) => setDate(e.currentTarget.value)}
                />
              </label>
            </div>
          )}
          <input
            aria-label="备注"
            maxLength={200}
            placeholder={shortcut ? '快捷键名称 / 备注（可选）' : '备注（可选）'}
            value={item.note}
            onInput={(e) => update({ ...item, note: e.currentTarget.value })}
          />
        </div>
        {!shortcut && (
          <div class="also">
            {!entry && !(draft as Partial<Entry>).plan && (
              <label class="toggle">
                <input
                  type="checkbox"
                  aria-label="每个月这天都有这笔"
                  checked={monthly}
                  onChange={(e) => repeat(e.currentTarget.checked)}
                />
                每月都有
              </label>
            )}
            <label class="toggle">
              <input
                type="checkbox"
                aria-label="同时设为固定快捷键"
                checked={pin}
                onChange={(e) => setPin(e.currentTarget.checked)}
              />
              存为快捷键
            </label>
          </div>
        )}
        <div class="actions">
          {editing && (
            <button type="button" class="danger" onClick={() => remove(true)}>
              <Trash2 size={16} />
              {shortcut ? '删除快捷键' : '删除账单'}
            </button>
          )}
          {!pad && (
            <button class="primary" type="submit">
              <Check size={19} />
              {saveLabel}
            </button>
          )}
        </div>
      </form>
    </Modal>
  )
}
