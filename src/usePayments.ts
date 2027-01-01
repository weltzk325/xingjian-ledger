import { useEffect, useRef, useState } from 'preact/hooks'
import type { Entry } from './model'
import type { PaymentBridge } from './native'
import type { Payment } from './payments'
import { savePayments, type Snapshot } from './storage'

export function usePayments(
  native: PaymentBridge | undefined,
  state: Snapshot,
  busy: { current: boolean },
  blocked: boolean,
  applied: (saved: Snapshot, added: Entry[]) => void,
  failed: () => void,
) {
  // 原生已在通知到达时落盘。页面只接收结构化流水，在编辑、恢复或撤销期间推迟合并。
  const [signal, wake] = useState(0)
  const waiting = useRef(true)
  useEffect(() => {
    if (!native?.payments) return
    function request() {
      waiting.current = true
      wake((n) => n + 1)
    }
    window.addEventListener('xj-payments', request)
    document.addEventListener('visibilitychange', request)
    return () => {
      window.removeEventListener('xj-payments', request)
      document.removeEventListener('visibilitychange', request)
    }
  }, [native])
  useEffect(() => {
    if (
      !native?.payments ||
      blocked ||
      busy.current ||
      !waiting.current ||
      document.visibilityState !== 'visible'
    )
      return
    const bridge = native
    waiting.current = false
    async function receive() {
      const rows = JSON.parse(bridge.payments()) as (Payment & { seq: number })[]
      if (!rows.length) return
      const { saved, added } = await savePayments(state, rows)
      if (added.length) {
        applied(saved, added)
      }
      if (!bridge.acknowledgePayments(rows.at(-1)!.seq)) return
      if (rows.length === 100) waiting.current = true
    }
    busy.current = true
    void receive()
      .catch(() => failed())
      .finally(() => {
        busy.current = false
        if (waiting.current) wake((n) => n + 1)
      })
  }, [native, signal, blocked, state])
}
