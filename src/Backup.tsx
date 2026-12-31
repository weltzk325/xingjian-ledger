import { useState } from 'preact/hooks'
import { Download, FileJson, Upload, ChevronRight, CloudOff, History } from 'lucide-preact'
import { merge, restore, upgrade, type Book } from './model'
import { Modal } from './ui'
import { csv, save } from './files'
import { now } from './storage'
import { adopt } from './plans'
import { native } from './native'
import type { Commit } from './Editor'

export function Backup({
  book,
  close,
  commit,
  demo,
  pristine,
  children,
  points,
}: {
  points?: () => void
  children?: import('preact').ComponentChildren
  pristine: boolean
  book: Book
  close: () => void
  commit: Commit
  demo: boolean
}) {
  const [pending, prepare] = useState<ReturnType<typeof merge>>()
  const [error, report] = useState('')
  const [exported, stamp] = useState(() => {
    try {
      return localStorage.getItem('yl-exported')
    } catch {
      return null
    }
  })
  async function download(json: boolean) {
    const saved = await save(
      json ? JSON.stringify(book) : csv(book),
      (demo ? 'demo-' : '') + 'xingjian-ledger-' + now().slice(0, 10) + (json ? '.json' : '.csv'),
      json ? 'application/json' : 'text/csv;charset=utf-8',
    )
    if (saved && json && !demo) {
      const today = now().slice(0, 10)
      stamp(today)
      try {
        localStorage.setItem('yl-exported', today)
      } catch {}
    }
  }
  async function read(file: File) {
    try {
      report('')
      prepare(undefined)
      if (file.size > 64 * 1024 * 1024) throw Error('文件过大')
      const incoming = restore(await file.text())
      const next = pristine ? { book: upgrade(incoming), conflicts: 0 } : merge(book, incoming)
      prepare({ ...next, book: adopt(next.book, now().slice(0, 10)) })
    } catch {
      report('无法读取。请选择本应用导出的有效 JSON 备份，大小不超过 64 MB。')
    }
  }
  const extra = pending ? pending.book.entries.slice(book.entries.length) : []
  const latest = extra.reduce((s, e) => (e.date > s ? e.date : s), '')
  return (
    <Modal title="数据与设置" close={close}>
      {children}
      <p class="hint">
        <CloudOff size={18} />
        {demo
          ? '示例模式，仅供体验，刷新后重置。'
          : (native
              ? '仅存本机，卸载应用或换手机前请备份。'
              : '仅存本机，清理浏览器数据前请备份。') +
            (exported
              ? '上次导出 ' + exported + '。'
              : book.entries.length
                ? '还没有导出过。'
                : '')}
      </p>
      <div class="option-list">
        <button onClick={() => void download(true)}>
          <FileJson />
          导出 JSON 备份<small>{book.entries.length} 笔</small>
        </button>
        <button onClick={() => void download(false)}>
          <Download />
          导出 CSV 明细<small>全部月份</small>
        </button>
        <label class="import">
          <Upload />
          导入 JSON 备份
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const f = e.currentTarget.files?.[0]
              if (f) void read(f)
              e.currentTarget.value = ''
            }}
          />
          <ChevronRight />
        </label>
        {!demo && points && (
          <button onClick={points}>
            <History />
            恢复点<small>自动保存</small>
            <ChevronRight />
          </button>
        )}
      </div>
      <p>
        导出文件为明文，请妥善保管。CSV 用于分析，JSON 包含账单、分类、快捷键与预算，可用于恢复。
      </p>
      {error && <p role="alert">{error}</p>}
      {pending && (
        <div class="confirm">
          <strong>将新增 {extra.length} 笔账单</strong>
          <p>
            {pristine
              ? '首次导入将使用备份中的分类和快捷键。'
              : '补充缺少的分类与快捷键，同 ID 保留本机版本。发现 ' +
                pending.conflicts +
                ' 处差异。'}
          </p>
          <button
            class="primary"
            onClick={() => void commit(pending.book, '备份已合并', latest, '导入前')}
          >
            确认合并
          </button>
        </div>
      )}
      <p class="credit">
        角色形象出自 ZipZipPipe 的 AI 娘系列，本应用重新作画，仅供个人非商业使用，与
        OpenAI、Anthropic、Google 无关。
      </p>
      {window.self === window.top && (
        <a class="soft" href={demo ? './' : '?demo=1'}>
          {demo ? '返回个人账本' : '体验示例账本'}
          <ChevronRight size={18} />
        </a>
      )}
    </Modal>
  )
}
