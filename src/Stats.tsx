import type { ComponentChildren } from 'preact'
import { useMemo, useState } from 'preact/hooks'
import { ChevronLeft, ChevronRight, Eye, EyeOff, Share2 } from 'lucide-preact'
import { summary, type Entry, type Kind } from './model'
import { period, shift, trend, type Period, type Unit } from './period'
import { now } from './storage'
import { Modal, money, Badge } from './ui'
import { Donut } from './Donut'
import { hues, slices } from './slices'
import { people } from './gifts'

type Point = ReturnType<typeof trend>[number]
export function Plot({
  points,
  kind,
  hide,
  select,
  compact = false,
}: {
  points: Point[]
  kind: Kind
  hide: boolean
  select: (p: Point) => void
  compact?: boolean
}) {
  const [hover, hoverAt] = useState<number>()
  const max = Math.max(...points.map((p) => p.amount), 0)
  const unit = 10 ** Math.floor(Math.log10(Math.max(max, 10)))
  const peak = Math.max(100, (Math.ceil((max / unit) * 2) * unit) / 2)
  const tick = (n: number) =>
    n >= 10000000000 ? n / 10000000000 + '亿' : n >= 1000000 ? n / 1000000 + '万' : String(n / 100)
  const last = points.length - 1
  // 当前周期尚未到来的日期不表示零支出。若已有预记账，显示至最后一笔。
  const today = now().slice(0, 10)
  const through = points.reduce((end, p, i) => (p.amount || p.key <= today ? i : end), -1)
  const path = points.map((p, i) => [(i / last) * 600, 140 - (128 * p.amount) / peak])
  const curve = path
    .slice(0, through + 1)
    .map(([x, y], i) => (i ? 'L' : 'M') + x + ',' + y)
    .join(' ')
  const labels = points
    .map((_, i) => i)
    .filter(
      (i) =>
        (!compact && last === 6) ||
        i === last ||
        (i % (last === 11 ? 2 : last === 6 ? 3 : Math.ceil(last / 5)) === 0 && last - i > 2),
    )
  const pointAt = (el: HTMLElement, x: number) =>
    Math.max(
      0,
      Math.min(last, Math.round(((x - el.getBoundingClientRect().left) / el.clientWidth) * last)),
    )
  const active = points[hover ?? -1] ? hover : undefined
  return (
    <div class={'graph' + (compact ? ' compact' : '') + (!compact && !hide ? ' with-scale' : '')}>
      <button
        class="plot"
        aria-label={kind + '折线图'}
        onPointerMove={(e) => hoverAt(pointAt(e.currentTarget, e.clientX))}
        onPointerLeave={() => hoverAt(undefined)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault()
            hoverAt(Math.max(0, Math.min(last, (active ?? 0) + (e.key === 'ArrowLeft' ? -1 : 1))))
          }
        }}
        onClick={(e) =>
          select(points[e.detail ? pointAt(e.currentTarget, e.clientX) : (active ?? 0)])
        }
      >
        {!compact &&
          !hide &&
          [peak, peak / 2, 0].map((n, i) => (
            <span class="scale" style={{ top: (12 + 64 * i) / 1.5 + '%' }}>
              {tick(n)}
            </span>
          ))}
        <svg viewBox="0 0 600 150" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="tint" x1="0" y1="0" x2="0" y2="1">
              <stop stop-color="currentColor" stop-opacity=".18" />
              <stop offset="1" stop-color="currentColor" stop-opacity=".005" />
            </linearGradient>
          </defs>
          {[12, 76, 140].map((y) => (
            <path
              d={'M0 ' + y + ' H600'}
              stroke="var(--grid)"
              stroke-dasharray="3 6"
              vector-effect="non-scaling-stroke"
            />
          ))}
          {through >= 0 && (
            <>
              <path d={curve + ' L' + path[through][0] + ' 140 H0 Z'} fill="url(#tint)" />
              <path
                d={curve}
                stroke="currentColor"
                stroke-linejoin="round"
                stroke-linecap="round"
                vector-effect="non-scaling-stroke"
                fill="none"
              />
            </>
          )}
        </svg>
        {points.map(
          (p, i) =>
            i <= through &&
            (last <= 12 || i === active || i === through || (p.amount === max && max > 0)) && (
              <span
                class={'dot' + (i === active ? ' active' : '')}
                style={{ left: (i / last) * 100 + '%', top: path[i][1] / 1.5 + '%' }}
              />
            ),
        )}
        {active !== undefined && (
          <span
            class="graph-hint"
            style={{ left: Math.min(78, Math.max(22, (active / last) * 100)) + '%' }}
          >
            {points[active].label} ·{' '}
            {active > through ? '未到期' : hide ? '••••' : '¥' + money(points[active].amount)}
          </span>
        )}
      </button>
      <div class="ticks">
        {labels.map((i) => (
          <span style={{ left: (i / last) * 100 + '%' }}>{points[i].label}</span>
        ))}
      </div>
    </div>
  )
}

type Drill = { name: string; entries: Entry[] }
export function Details({
  detail,
  close,
  edit,
  hide,
}: {
  detail: Drill
  close: () => void
  edit: (e: Entry) => void
  hide: boolean
}) {
  const [limit, more] = useState(40)
  const year = now().slice(0, 5)
  const total = summary(detail.entries)
  return (
    <Modal title={detail.name} close={close}>
      <p>
        {detail.entries.length} 笔 ·{' '}
        {hide
          ? '••••'
          : total.expense && total.income
            ? `收 ¥ ${money(total.income)} · 支 ¥ ${money(total.expense)}`
            : '¥ ' + money(total.expense + total.income)}
      </p>
      {detail.entries.length === 0 && <p>该时段没有记录。</p>}
      {detail.entries.slice(0, limit).map((r) => (
        <button
          key={r.id}
          class="row"
          onClick={() => {
            close()
            edit(r)
          }}
        >
          <Badge item={r} />
          <div>
            <strong>{r.note || r.category}</strong>
            <small>
              {[r.person, r.occasion, r.date.slice(r.date.startsWith(year) ? 5 : 0, 10)]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </div>
          <b>{hide ? '••••' : (r.kind === '支出' ? '−' : '+') + money(r.amount)}</b>
          <ChevronRight size={14} />
        </button>
      ))}
      {limit < detail.entries.length && (
        <button class="text" onClick={() => more(limit + 40)}>
          更多记录
        </button>
      )}
    </Modal>
  )
}
/** 人情往来要跨年看，所以按全部记录汇总，不随上方的时间段变化。 */
function Gifts({
  entries,
  hide,
  show,
}: {
  entries: Entry[]
  hide: boolean
  show: (d: Drill) => void
}) {
  const [all, expand] = useState(false)
  const list = useMemo(() => people(entries), [entries])
  if (!list.length) return null
  const amount = (n: number) => (hide ? '••••' : money(n))
  const signed = (n: number) => (hide ? '••••' : (n > 0 ? '+' : '') + money(n))
  const sum = (key: 'given' | 'received' | 'net') => list.reduce((s, p) => s + p[key], 0)
  return (
    <section class="gifts">
      <div class="heading">
        <h2>人情净额</h2>
        <small>全部时间</small>
      </div>
      <p>
        收礼 {amount(sum('received'))} − 随礼 {amount(sum('given'))} ={' '}
        <b class={sum('net') > 0 ? 'positive' : ''}>{signed(sum('net'))}</b>
      </p>
      {list.slice(0, all ? undefined : 5).map((p) => (
        <button
          key={p.name}
          class="row"
          onClick={() =>
            show({
              name: (p.name || '未写对象') + ' · 人情往来',
              entries: [...p.entries].sort((a, b) => b.date.localeCompare(a.date)),
            })
          }
        >
          <div>
            <strong>{p.name || '未写对象'}</strong>
            <small>
              {[
                p.received > 0 && '收 ' + amount(p.received),
                p.given > 0 && '随 ' + amount(p.given),
              ]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </div>
          <b class={p.net > 0 ? 'positive' : ''}>{signed(p.net)}</b>
          <ChevronRight size={15} />
        </button>
      ))}
      {list.length > 5 && (
        <button class="text" onClick={() => expand(!all)}>
          {all ? '收起' : `查看全部 ${list.length} 人`}
        </button>
      )}
    </section>
  )
}
export function Statistics({
  entries,
  hide,
  toggle,
  edit,
  month,
  report,
  share,
  shelf,
}: {
  entries: Entry[]
  hide: boolean
  toggle: () => void
  edit: (e: Entry) => void
  month: string
  report: (month: string) => void
  share: (p: Period) => void
  /** 每月星图那一排。 */
  shelf: ComponentChildren
}) {
  const today = now().slice(0, 10)
  const [anchor, change] = useState(today.startsWith(month) ? today : month + '-01')
  const [unit, choose] = useState<Unit>('月')
  const [kind, pick] = useState<Kind>('支出')
  const [detail, show] = useState<Drill>()
  const p = period(anchor, unit)
  const rows = useMemo(
    () =>
      entries
        .filter((e) => e.date.slice(0, 10) >= p.start && e.date.slice(0, 10) <= p.end)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [entries, p.start, p.end],
  )
  const total = summary(rows)
  const points = trend(rows, p, kind)
  const selected = rows.filter((r) => r.kind === kind)
  const sum = kind === '收入' ? total.income : total.expense
  const groups = new Map<string, number>()
  for (const r of selected) groups.set(r.category, (groups.get(r.category) ?? 0) + r.amount)
  const list = [...groups].sort((a, b) => b[1] - a[1])
  const color = useMemo(() => hues(entries, kind), [entries, kind])
  const amount = (n: number) => (hide ? '••••' : '¥ ' + money(n))
  return (
    <div class="stats">
      <div class="period-bar">
        <div class="segment">
          {(['周', '月', '年'] as const).map((u) => (
            <button aria-pressed={unit === u} onClick={() => choose(u)}>
              {u}
            </button>
          ))}
        </div>
        <div class="period-nav">
          <button
            class="icon"
            aria-label={'上一' + unit}
            onClick={() => change(shift(anchor, unit, -1))}
          >
            <ChevronLeft />
          </button>
          <strong>{p.caption}</strong>
          <button
            class="icon"
            aria-label={'下一' + unit}
            onClick={() => change(shift(anchor, unit, 1))}
          >
            <ChevronRight />
          </button>
          {!(today >= p.start && today <= p.end) && (
            <button class="text" onClick={() => change(today)}>
              本{unit}
            </button>
          )}
          {!!rows.length && (
            <button class="icon share-it" aria-label="分享" onClick={() => share(p)}>
              <Share2 size={19} />
            </button>
          )}
        </div>
      </div>
      <div class="report-top">
        <div>
          <button class="expense" aria-label={hide ? '显示金额' : '隐藏金额'} onClick={toggle}>
            {kind}合计{hide ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
          <div class="amount">{amount(sum)}</div>
        </div>
        <div class="report-side">
          <small>{kind === '收入' ? '支出' : '收入'}</small>
          <b>{amount(kind === '收入' ? total.expense : total.income)}</b>
        </div>
        <div class="report-side">
          <small>结余</small>
          <b>{amount(total.balance)}</b>
        </div>
      </div>
      {shelf}
      <div class="stats-grid">
        <section class="trends">
          <div class="heading">
            <h2>收支趋势</h2>
            <div class="switch">
              {(['支出', '收入'] as const).map((k) => (
                <button aria-pressed={k === kind} onClick={() => pick(k)}>
                  {k}
                </button>
              ))}
            </div>
          </div>
          <p>{unit === '年' ? '按月' : '按日'}合计 · 点折线查看账单</p>
          <Plot
            points={points}
            hide={hide}
            kind={kind}
            select={(point) =>
              show({
                name: point.key + ' · ' + kind,
                entries: selected.filter((e) => e.date.startsWith(point.key)),
              })
            }
          />
          <button
            class="all-items text"
            onClick={() => show({ name: p.caption + kind, entries: selected })}
          >
            查看全部 {selected.length} 笔{kind}
            <ChevronRight size={16} />
          </button>
          {unit === '月' && p.end < today && !!rows.length && (
            <button class="all-items text" onClick={() => report(p.start.slice(0, 7))}>
              这个月的星图
              <ChevronRight size={16} />
            </button>
          )}
        </section>
        <section class="parts">
          <div class="heading">
            <h2>{kind}构成</h2>
            <small>按分类</small>
          </div>
          {!list.length && <p class="no-data">这个时间段没有{kind}记录</p>}
          {!!sum && (
            <Donut
              key={p.start + unit + kind}
              parts={slices(list, color)}
              sum={sum}
              kind={kind}
              hide={hide}
              open={(s) =>
                show({
                  name: s.name + ' · ' + kind,
                  entries: selected.filter((r) => s.categories.includes(r.category)),
                })
              }
            />
          )}
          {list.map(([category, value]) => (
            <button
              class="ranking"
              onClick={() =>
                show({
                  name: category + ' · ' + kind,
                  entries: selected.filter((r) => r.category === category),
                })
              }
            >
              <span class="swatch" style={{ background: color.get(category) }} />
              <span>{category}</span>
              <small>{((value / sum) * 100).toFixed(1)}%</small>
              <b>{amount(value)}</b>
              <ChevronRight size={15} />
              <i>
                <em style={{ width: (100 * value) / sum + '%', background: color.get(category) }} />
              </i>
            </button>
          ))}
        </section>
        <Gifts entries={entries} hide={hide} show={show} />
      </div>
      {detail && <Details detail={detail} close={() => show(undefined)} edit={edit} hide={hide} />}
    </div>
  )
}
