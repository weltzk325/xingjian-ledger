import { useEffect, useState } from 'preact/hooks'
import { Check, Delete } from 'lucide-preact'

const query = '(max-width: 820px)'
/** 手机宽度用自带键盘，电脑直接打字。 */
export function usePhone() {
  const [phone, set] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const media = matchMedia(query)
    const change = () => set(media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  return phone
}
/** 在选区处输入一个键，返回新文本和光标。不合金额格式时返回 null。 */
export function press(text: string, start: number, end: number, key: string) {
  const back = key === '⌫'
  if (back && start === end) start = Math.max(0, start - 1)
  let next = text.slice(0, start) + (back ? '' : key) + text.slice(end)
  let caret = start + (back ? 0 : key.length)
  if (next.startsWith('.')) {
    next = '0' + next
    caret++
  }
  const trimmed = next.replace(/^0+(?=\d)/, '')
  caret = Math.max(0, caret - (next.length - trimmed.length))
  return /^(\d{1,9}(\.\d{0,2})?)?$/.test(trimmed) ? { text: trimmed, caret } : null
}
export function Keypad({
  input,
  edit,
  label,
}: {
  input: { current: HTMLInputElement | null }
  edit: (text: string) => void
  label: string
}) {
  function tap(key: string) {
    const el = input.current
    if (!el) return
    const end = el.value.length
    const result = press(el.value, el.selectionStart ?? end, el.selectionEnd ?? end, key)
    if (!result) return
    el.value = result.text
    el.setSelectionRange(result.caret, result.caret)
    edit(result.text)
  }
  return (
    // 按键不抢走金额框的光标
    <div class="keys" onMouseDown={(e) => e.preventDefault()}>
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '00'].map((key) => (
        <button
          type="button"
          key={key}
          aria-label={key === '.' ? '小数点' : key}
          onClick={() => tap(key)}
        >
          {key}
        </button>
      ))}
      <button type="button" class="erase" aria-label="退格" onClick={() => tap('⌫')}>
        <Delete size={23} />
      </button>
      <button type="submit" class="primary" aria-label={label}>
        <Check size={21} />
        保存
      </button>
    </div>
  )
}
