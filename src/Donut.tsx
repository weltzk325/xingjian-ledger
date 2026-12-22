import { useState } from 'preact/hooks'
import { ChevronRight } from 'lucide-preact'
import type { Kind } from './model'
import type { Slice } from './slices'
import { money } from './ui'

const length = 2 * Math.PI * 76
export function Donut({
  parts,
  sum,
  kind,
  hide,
  open,
}: {
  parts: Slice[]
  sum: number
  kind: Kind
  hide: boolean
  open: (s: Slice) => void
}) {
  const [chosen, choose] = useState<string>()
  const [hover, over] = useState<string>()
  const active = parts.find((p) => p.name === (hover ?? chosen))
  const share = (n: number) => ((n / sum) * 100).toFixed(1) + '%'
  let start = 0
  return (
    <div class="donut">
      <svg
        viewBox="0 0 200 200"
        role="img"
        aria-label={kind + '构成：' + parts.map((p) => p.name + ' ' + share(p.value)).join('，')}
      >
        <circle class="orbit" cx="100" cy="100" r="96" />
        {parts.map((p) => {
          const size = (p.value / sum) * length
          const offset = -start
          start += size
          return (
            <circle
              key={p.name}
              class={'slice' + (active && active !== p ? ' dim' : '')}
              cx="100"
              cy="100"
              r="76"
              stroke={p.color}
              stroke-dasharray={`${Math.max(1, size - (parts.length > 1 ? 2.5 : 0))} ${length}`}
              stroke-dashoffset={offset}
              transform="rotate(-90 100 100)"
              onPointerEnter={(e) => e.pointerType === 'mouse' && over(p.name)}
              onPointerLeave={() => over(undefined)}
              onClick={() => choose(chosen === p.name ? undefined : p.name)}
            />
          )
        })}
      </svg>
      <div class="core">
        <small>{active ? active.name : kind + '合计'}</small>
        <b>{active ? share(active.value) : hide ? '••••' : money(sum)}</b>
        {active ? (
          <button class="text" onClick={() => open(active)}>
            {hide ? '看明细' : '¥' + money(active.value)}
            <ChevronRight size={13} />
          </button>
        ) : (
          <small>点圆环看分类</small>
        )}
      </div>
    </div>
  )
}
