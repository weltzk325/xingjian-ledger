import { useState } from 'preact/hooks'
import { Search, X, SlidersHorizontal, ChevronRight } from 'lucide-preact'
import type { Entry } from './model'
import { Badge, money } from './ui'
import { now } from './storage'
import { themes, type Theme } from './theme'
type Rows = { rows: Entry[]; hide: boolean }
function dayLabel(day: string) {
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  const prefix =
    day === now().slice(0, 10) ? '今天' : day === now(yesterday).slice(0, 10) ? '昨天' : ''
  const d = new Date(day + 'T12:00')
  return (
    <>
      {prefix || d.getMonth() + 1 + '月' + d.getDate() + '日'}{' '}
      <span>{prefix ? day.slice(5).replace('-', '/') : '周' + '日一二三四五六'[d.getDay()]}</span>
    </>
  )
}
export function Journal({
  rows,
  hide,
  edit,
  demo,
  theme,
}: { edit: (e: Entry) => void; demo: boolean; theme: Theme } & Rows) {
  const [query, search] = useState<string>()
  const [kind, filter] = useState('全部')
  const [options, open] = useState(false)
  const [count, more] = useState(40)
  const match = rows.filter(
    (e) =>
      (kind === '全部' || kind === e.kind) &&
      [e.category, e.note, e.person, e.occasion, e.source.startsWith('自动') && e.source]
        .join(' ')
        .toLowerCase()
        .includes(query?.trim().toLowerCase() ?? ''),
  )
  const days = new Map<string, { income: number; expense: number; list: Entry[] }>()
  match.forEach((e, i) => {
    const day = e.date.slice(0, 10)
    if (!days.has(day) && i < count) days.set(day, { income: 0, expense: 0, list: [] })
    const group = days.get(day)
    if (!group) return
    if (i < count) group.list.push(e)
    if (e.kind === '收入') group.income += e.amount
    else group.expense += e.amount
  })
  return (
    <section class="panel journal">
      <div class="heading">
        <h2>收支明细</h2>
        <div class="tools">
          <button
            class="tool"
            aria-label="搜索账单"
            aria-pressed={query !== undefined}
            onClick={() => search(query === undefined ? '' : undefined)}
          >
            {query === undefined ? (
              <>
                <Search />
                搜索
              </>
            ) : (
              <>
                <X />
                关闭
              </>
            )}
          </button>
          <button
            class="tool"
            aria-label="筛选收支"
            aria-pressed={options || kind !== '全部'}
            onClick={() => open(!options)}
          >
            <SlidersHorizontal />
            筛选
          </button>
        </div>
      </div>
      {query !== undefined && (
        <input
          type="search"
          autoFocus
          placeholder="搜索分类、备注、对象或场合"
          value={query}
          onInput={(e) => search(e.currentTarget.value)}
        />
      )}
      {(options || kind !== '全部') && (
        <div class="segment">
          {['全部', '支出', '收入'].map((k) => (
            <button
              aria-pressed={kind === k}
              onClick={() => {
                filter(k)
                open(false)
              }}
            >
              {k}
            </button>
          ))}
        </div>
      )}
      {Array.from(days).map(([day, group]) => (
        <div key={day}>
          <div class="day">
            <b>{dayLabel(day)}</b>
            <small>
              {!hide && (
                <>
                  {group.income > 0 && '收 ' + money(group.income) + '　'}
                  {group.expense > 0 && '支 ' + money(group.expense)}
                </>
              )}
            </small>
          </div>
          {group.list.map((e) => (
            <button key={e.id} class="row" onClick={() => edit(e)}>
              <Badge item={e} />
              <div>
                <strong>{e.note || e.category}</strong>
                <small>
                  {[
                    e.note && e.note !== e.category && e.category,
                    e.person,
                    e.occasion,
                    e.source.startsWith('自动·') &&
                      (e.note === e.source.slice(3) ? '自动' : e.source),
                    e.date.slice(11),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </div>
              <b class={e.kind === '收入' ? 'positive' : ''}>
                {hide ? '••••' : (e.kind === '支出' ? '−' : '+') + money(e.amount)}
              </b>
            </button>
          ))}
        </div>
      ))}
      {match.length > count && (
        <button class="soft" onClick={() => more(count + 40)}>
          查看更多
        </button>
      )}
      {!match.length && (
        <div class="empty">
          {!rows.length && <div class="vista" aria-hidden="true" />}
          <h3>{rows.length ? '没有符合条件的账单' : '还没有账单'}</h3>
          {rows.length ? (
            <button
              class="soft"
              onClick={() => {
                search(undefined)
                filter('全部')
              }}
            >
              清除筛选
            </button>
          ) : (
            <>
              <p>{themes[theme].empty}</p>
              {!demo && window.self === window.top && (
                <a href="?demo=1">
                  预览示例账本 <ChevronRight size={16} />
                </a>
              )}
            </>
          )}
        </div>
      )}
    </section>
  )
}
