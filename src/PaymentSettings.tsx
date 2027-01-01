import { useEffect, useState } from 'preact/hooks'
import type { PaymentBridge } from './native'
import { Modal } from './ui'

type Status = {
  enabled: boolean
  sources: string[]
  granted: boolean
  connected: boolean
  pending: number
  problem: boolean
  last?: string
}

const choices = ['微信支付', '支付宝', '云闪付', '招商银行', '农业银行']

export function paymentLabel(s: Status) {
  if (!s.enabled) return s.sources.length ? '已暂停' : '未开启'
  if (!s.granted) return '等待授权'
  return s.connected ? '正在自动记账' : '等待系统连接'
}

export function usePaymentStatus(bridge?: PaymentBridge) {
  const read = () => bridge && (JSON.parse(bridge.paymentStatus()) as Status)
  const [status, set] = useState(read)
  useEffect(() => {
    if (!bridge) return
    const sync = () => set(read())
    window.addEventListener('xj-payments', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.removeEventListener('xj-payments', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [bridge])
  return status
}

export function PaymentSettings({
  bridge,
  status: s,
  close,
}: {
  bridge: PaymentBridge
  status: Status
  close: () => void
}) {
  const [selected, select] = useState(s.sources)
  const [failed, fail] = useState(false)
  const changed = choices.some((name) => s.sources.includes(name) !== selected.includes(name))
  function save(enabled: boolean) {
    const ok = bridge.configurePayments(enabled, JSON.stringify(enabled ? selected : s.sources))
    fail(!ok)
    if (!ok) return
    if (!enabled) select(s.sources)
    window.dispatchEvent(new Event('xj-payments'))
    if (enabled && !s.granted) bridge.paymentAccess()
  }
  return (
    <Modal title="消费自动记账" close={close}>
      <div class="pay-settings">
        <strong role="status">{paymentLabel(s)}</strong>
        <p>识别到人民币付款通知后，星笺在后台记一笔支出。没有通知或金额被隐藏时会漏记。</p>
        <fieldset>
          <legend>选择通知来源</legend>
          {choices.map((name) => (
            <label class="toggle" key={name}>
              <input
                type="checkbox"
                checked={selected.includes(name)}
                onChange={(e) =>
                  select(
                    e.currentTarget.checked
                      ? [...selected, name]
                      : selected.filter((x) => x !== name),
                  )
                }
              />
              {name}
            </label>
          ))}
        </fieldset>
        <p>系统授权范围包括其他应用的通知。星笺只处理所选来源，不保存通知原文，不联网。</p>
        {s.enabled && !s.granted && (
          <p>
            在系统「通知使用权」中允许星笺记账，然后返回。开关点不动或提示「受限制的设置」时，先到系统的星笺「应用信息」页，在右上角菜单里允许受限制的设置。
          </p>
        )}
        {s.enabled && s.granted && !s.connected && (
          <p>系统还没有连接，请检查通知使用权和后台运行限制。</p>
        )}
        {s.last && <p>最近识别 {s.last.replace('T', ' ')}</p>}
        {s.pending > 0 && <p>有 {s.pending} 笔已在本机保存，关闭设置后自动并入账本。</p>}
        {s.problem && <p role="alert">有消费没能保存，请检查手机空间并核对流水。</p>}
        {failed && <p role="alert">设置保存失败，请检查手机空间。</p>}
        {(!s.enabled || changed || !s.granted) && (
          <button class="primary" disabled={!selected.length} onClick={() => save(true)}>
            {!s.granted ? '开启并去授权' : s.enabled ? '保存来源' : '开启自动记账'}
          </button>
        )}
        {s.enabled && (
          <button class="soft" onClick={() => save(false)}>
            暂停自动记账
          </button>
        )}
        {s.granted && (
          <button class="text" onClick={() => bridge.paymentAccess()}>
            管理系统通知使用权
          </button>
        )}
        <details>
          <summary>漏记或记错了怎么办？</summary>
          <p>
            请检查支付应用有没有在系统通知栏显示金额。应用内的成功页面、聊天气泡和隐藏的内容都无法识别。也可以选用绑定银行卡的消费提醒。
          </p>
          <p>
            仅支持部分通知格式。转账和退款不自动处理。钱包与银行卡在一分钟内发出的同额通知可能合并，建议先选一个来源。请以支付方流水为准。
          </p>
          <p>
            在账单页搜索「自动」或支付应用的名称，点开流水即可修改或删除。暂停后停止识别新通知，已保存的消费仍会并入账本。要撤销权限，请到系统设置关闭通知使用权。
          </p>
        </details>
      </div>
    </Modal>
  )
}
