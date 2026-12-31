import { useEffect, useState } from 'preact/hooks'
import { Check, Delete } from 'lucide-preact'
import { press } from './calc'

const query = '(max-width: 820px)'
/** 手机宽度用自带键盘，电脑直接打字。 */
export const usePhone = () => useMedia(query)
/** 底部导航出现的宽度，与 style.css 一致。 */
export const useNarrow = () => useMedia('(max-width: 760px)')
function useMedia(query: string) {
  const [phone, set] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const media = matchMedia(query)
    const change = () => set(media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  return phone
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
    // 算式较长时让光标处保持可见
    if (result.caret === result.text.length) el.scrollLeft = el.scrollWidth
    edit(result.text)
  }
  return (
    // 按键不抢走金额框的光标
    <div class="keys" onMouseDown={(e) => e.preventDefault()}>
      {(
        [
          ['+', '加'],
          ['−', '减'],
          ['×', '乘'],
          ['÷', '除'],
        ] as const
      ).map(([key, name]) => (
        <button type="button" class="sign" key={key} aria-label={name} onClick={() => tap(key)}>
          {key}
        </button>
      ))}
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
