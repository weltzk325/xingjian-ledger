import { useEffect, useState } from 'preact/hooks'
import { FileJson, History } from 'lucide-preact'
import { listPoints, now, readPoint, readRaw, saveBook, type Point } from './storage'
import type { Book } from './model'
import { save } from './files'
import { Modal } from './ui'
import { Plead } from './Companion'

const when = (time: string) => time.replace('T', ' ')
function Points({
  points,
  current,
  restore,
}: {
  points: Point[]
  current?: number
  restore: (book: Book, point: Point) => Promise<unknown> | void
}) {
  const [chosen, choose] = useState<Point>()
  const [error, warn] = useState('')
  async function run(point: Point) {
    try {
      await restore(await readPoint(point.id), point)
    } catch (e) {
      warn('未恢复，现有数据没有改动。' + (e as Error).message)
    }
  }
  if (chosen)
    return (
      <div class="confirm">
        <Plead />
        <strong>恢复到 {when(chosen.time)}</strong>
        <p>
          整本账本会换成当时的 {chosen.count} 笔
          {current === undefined ? '' : `，现在有 ${current} 笔`}
          。分类、快捷键和预算也一并恢复。现在的账本会先另存为恢复点。
        </p>
        {error && <p role="alert">{error}</p>}
        <div class="actions">
          <button
            class="soft"
            onClick={() => {
              choose(undefined)
              warn('')
            }}
          >
            返回
          </button>
          <button class="primary" onClick={() => void run(chosen)}>
            确认恢复
          </button>
        </div>
      </div>
    )
  return (
    <div class="option-list">
      {points.map((p) => (
        <button key={p.id} onClick={() => choose(p)}>
          <History />
          <span>{when(p.time)}</span>
          <small>
            {p.reason} · {p.count} 笔
          </small>
        </button>
      ))}
    </div>
  )
}
export function RestorePoints({
  current,
  restore,
  close,
}: {
  current: number
  restore: (book: Book, point: Point) => void
  close: () => void
}) {
  const [points, load] = useState<Point[]>()
  useEffect(() => {
    listPoints().then(load, () => load([]))
  }, [])
  return (
    <Modal title="恢复点" close={close}>
      <p>
        每天首次改动前，以及导入、删除分类、恢复之前自动保存。恢复点与账本存在同一处，清理浏览器数据会一起消失，仍需定期导出
        JSON。
      </p>
      {points && !points.length && <p>还没有恢复点。有账单后，次日首次改动时会自动保存。</p>}
      {!!points?.length && <Points points={points} current={current} restore={restore} />}
    </Modal>
  )
}
/** 账本读不出来时的出口：先导出原始数据，再选恢复点。 */
export function Rescue({ points, revision }: { points: Point[]; revision: number }) {
  return (
    <main class="rescue">
      <h1>账本暂时无法打开</h1>
      <p>本机数据仍在，没有被改动。请先导出原始数据留底，再选择一个恢复点。</p>
      <div class="option-list">
        <button
          onClick={() =>
            void readRaw().then((raw) =>
              save(
                JSON.stringify(raw?.book ?? null),
                'xingjian-ledger-raw-' + now().slice(0, 10) + '.json',
                'application/json',
              ),
            )
          }
        >
          <FileJson />
          导出原始数据
        </button>
      </div>
      {points.length ? (
        <>
          <h2>恢复点</h2>
          <Points
            points={points}
            restore={async (book) => {
              await saveBook(book, revision, '恢复前')
              location.reload()
            }}
          />
        </>
      ) : (
        <p>没有可用的恢复点。请保留导出的原始数据，不要清除浏览器数据。</p>
      )}
    </main>
  )
}
