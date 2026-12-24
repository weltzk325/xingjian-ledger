import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Check, Plus, Trash2 } from 'lucide-preact'
import { record, validDate, type Book, type Preset, type Entry } from './model'
import { Badge, Modal, money } from './ui'
import { now } from './storage'
import { Keypad, usePhone } from './Keypad'
import { calc, isSum } from './calc'
export type Commit = (book: Book, message: string, date?: string, guard?: string) => Promise<void>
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
  const [error, report] = useState('')
  const [removing, remove] = useState(false)
  const cash = useRef<HTMLInputElement>(null)
  const phone = usePhone()
  // 写备注或分类名时让位给系统键盘，点回金额再出现数字键
  const [writing, write] = useState(false)
  const pad = phone && !writing
  const shelf = useRef<HTMLDivElement>(null)
  // 手机上分类左右滑动，选中的分类要露出来
  useLayoutEffect(() => {
    const box = shelf.current!
    const chosen = box.querySelector<HTMLElement>('[aria-pressed=true]')
    if (!chosen) return
    const a = chosen.getBoundingClientRect()
    const b = box.getBoundingClientRect()
    if (a.left < b.left) box.scrollLeft -= b.left - a.left
    else if (a.right > b.right) box.scrollLeft += a.right - b.right
  }, [item.category, categories, phone])
  // 输入算式时随手算出得数，没写完或算不出时不显示
  let sum = ''
  if (isSum(amount))
    try {
      sum = '= ' + money(calc(amount))
    } catch {}
  const saveLabel = shortcut ? '保存快捷键' : '保存账单'
  function create() {
    const cat = newCat.trim()
    if (!cat || categories.includes(cat)) {
      report('请输入新的分类名称')
      return
    }
    setCats([...categories, cat])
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
      const next = { ...book, categories, presets }
      if (shortcut) {
        void commit(next, '快捷键已保存')
        return
      }
      const entries = entry
        ? book.entries.map((x) =>
            x.id === entry.id ? { ...entry, ...p, id: x.id, date: when } : x,
          )
        : [record(p, when), ...book.entries]
      void commit({ ...next, entries }, entry ? '账单已修改' : '已记一笔' + kind, when)
    } catch (e) {
      report((e as Error).message)
    }
  }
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
                    item.kind === kind
                      ? item.category
                      : kind === '收入' && categories.includes('工资')
                        ? '工资'
                        : categories[0],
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
          {categories.map((c) => (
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
            <span class="badge">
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
          <label class="toggle">
            <input
              type="checkbox"
              checked={pin}
              onChange={(e) => setPin(e.currentTarget.checked)}
            />
            同时设为固定快捷键
          </label>
        )}
        <div class="actions">
          {editing && (
            <button
              type="button"
              class="danger"
              aria-label={removing ? '确认删除' : shortcut ? '删除快捷键' : '删除账单'}
              onClick={() => {
                if (!removing) {
                  remove(true)
                  return
                }
                void commit(
                  shortcut
                    ? { ...book, presets: book.presets.filter((x) => x.id !== item.id) }
                    : { ...book, entries: book.entries.filter((x) => x.id !== item.id) },
                  '已删除',
                )
              }}
            >
              {removing ? (
                '确认删除'
              ) : (
                <>
                  <Trash2 size={16} />
                  {shortcut ? '删除快捷键' : '删除账单'}
                </>
              )}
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
