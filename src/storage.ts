import { openDB } from 'idb'
import { applyPayments, type Payment } from './payments'
import { fresh, upgrade, validate, type Book } from './model'
import { adopt } from './plans'
export interface Snapshot {
  revision: number
  book: Book
}
/** 恢复点只列概要，账本正文另存，打开应用时无需读取。 */
export interface Point {
  id: string
  time: string
  reason: string
  count: number
}
const daily = '每日自动'
const keep = { daily: 7, other: 5 }
function database() {
  // 库名沿用 0.1，改名会让已有账本变成空白。恢复点放在同一个 store，旧版本仍能打开。
  return openDB('yuelian-v1', 1, {
    upgrade(db) {
      db.createObjectStore('local')
    },
  })
}
async function using<T>(work: (db: Awaited<ReturnType<typeof database>>) => Promise<T>) {
  const db = await database()
  try {
    return await work(db)
  } finally {
    db.close()
  }
}
export function loadBook(): Promise<Snapshot> {
  return using(async (db) => {
    const value: Snapshot | undefined = await db.get('local', 'ledger')
    return value
      ? { ...value, book: upgrade(validate(value.book)) }
      : { revision: 0, book: fresh() }
  }).then(async (old) => {
    const book = adopt(old.book, now().slice(0, 10))
    if (book === old.book) return old
    // 改动了数据的样子，先留一份原来的。存不下就只在这次打开时生效，下次再试
    return write(book, old.revision, '改为定期账单').catch(() => ({ ...old, book }))
  })
}
class Conflict extends Error {}
/**
 * 保存整本账本。恢复点与新账本在同一事务写入，要么都成功，要么都不变。
 * reason 表示高风险操作，必须留下恢复点；缺省时每天首次保存自动留一份，空间不足则跳过。
 */
export async function saveBook(
  book: Book,
  revision: number,
  reason?: string,
  paymentIds?: string[],
) {
  validate(book)
  try {
    return await write(book, revision, reason ?? daily, paymentIds)
  } catch (e) {
    if (reason || e instanceof Conflict) throw e
    return write(book, revision, undefined, paymentIds)
  }
}
/** 安卓保留原生流水直到确认。确认前若中断，连同账本提交的一批 ID 还能防止撤销后重放。 */
export async function savePayments(current: Snapshot, rows: Payment[]) {
  const last = await using(
    async (db) => ((await db.get('local', 'paymentBatch')) ?? []) as string[],
  )
  const { book, added } = applyPayments(
    current.book,
    rows.filter((row) => !last.includes(row.id)),
  )
  const saved = added.length
    ? await saveBook(
        book,
        current.revision,
        undefined,
        rows.map((r) => r.id),
      )
    : current
  return { saved, added }
}

function write(book: Book, revision: number, reason?: string, paymentIds?: string[]) {
  return using(async (db) => {
    const tx = db.transaction('local', 'readwrite')
    const done = tx.done
    done.catch(() => {})
    try {
      const old: Snapshot | undefined = await tx.store.get('ledger')
      if ((old?.revision ?? 0) !== revision)
        throw new Conflict('其他窗口已更改账本。请刷新后重试。')
      const entries = old?.book?.entries
      if (old && reason && !(Array.isArray(entries) && !entries.length)) {
        const points: Point[] = (await tx.store.get('points')) ?? []
        const time = now()
        const today = (p: Point) => p.reason === daily && p.time.slice(0, 10) === time.slice(0, 10)
        if (reason !== daily || !points.some(today)) {
          const point = { id: crypto.randomUUID(), time, reason, count: entries?.length ?? 0 }
          const room = { ...keep }
          const next = [point, ...points].filter(
            (p) => room[p.reason === daily ? 'daily' : 'other']-- > 0,
          )
          for (const p of points) if (!next.includes(p)) await tx.store.delete('point:' + p.id)
          await tx.store.put(old.book, 'point:' + point.id)
          await tx.store.put(next, 'points')
        }
      }
      const result = { book, revision: revision + 1 }
      await tx.store.put(result, 'ledger')
      if (paymentIds) await tx.store.put(paymentIds, 'paymentBatch')
      await done
      return result
    } catch (e) {
      try {
        tx.abort()
      } catch {}
      throw e
    }
  })
}
export function listPoints(): Promise<Point[]> {
  return using(async (db) => (await db.get('local', 'points')) ?? [])
}
export function readPoint(id: string): Promise<Book> {
  return using(async (db) =>
    adopt(upgrade(validate(await db.get('local', 'point:' + id))), now().slice(0, 10)),
  )
}
/** 账本无法通过校验时，取出原始内容供导出，不做任何改写。 */
export function readRaw(): Promise<Snapshot | undefined> {
  return using((db) => db.get('local', 'ledger'))
}
export function now(d = new Date()) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
