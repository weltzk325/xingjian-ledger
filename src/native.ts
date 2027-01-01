/** 安卓应用提供的能力。网页版没有这个对象，全部走浏览器自己的方式。 */
export type PaymentBridge = {
  paymentStatus(): string
  configurePayments(enabled: boolean, sources: string): boolean
  paymentAccess(): void
  payments(): string
  acknowledgePayments(sequence: number): boolean
}
type Shell = PaymentBridge & {
  /** 打开系统的保存界面，结果由 xjSaved 返回。 */
  save(name: string, type: string, content: string): void
  /** 弹出系统分享菜单，图片只放在应用自己的缓存里，由被选中的应用读走。 */
  share(name: string, type: string, content: string): void
  /** at 为下次提醒的毫秒时间，0 表示关闭；之后每天按 time 重复。 */
  remind(at: number, time: string): void
  askNotify(): void
  paint(color: string, light: boolean): void
  /** 状态栏与底部横条的高度，「上,下」，单位 CSS 像素。 */
  insets(): string
}
type Bridge = Window & {
  XingjianApp?: Shell
  xjSaved?: (ok: boolean) => void
  xjInsets?: (top: number, bottom: number) => void
  xjBack?: () => boolean
}
const host = globalThis as unknown as Bridge
export const native = host.XingjianApp

let settle: ((ok: boolean) => void) | undefined
export function saveNative(shell: Shell, name: string, type: string, content: string) {
  settle?.(false)
  return new Promise<boolean>((done) => {
    settle = done
    shell.save(name, type, content)
  })
}
export const shareNative = (shell: Shell, name: string, type: string, content: string) =>
  shell.share(name, type, content)
export function connectNative() {
  if (!native) return
  host.xjSaved = (ok) => {
    settle?.(ok)
    settle = undefined
  }
  host.xjInsets = (top, bottom) => {
    const style = document.documentElement.style
    style.setProperty('--safe-top', top + 'px')
    style.setProperty('--safe-bottom', bottom + 'px')
  }
  const [top, bottom] = native.insets().split(',').map(Number)
  host.xjInsets(top, bottom)
  // 返回键：先关最上层弹窗，再交给页面，都不需要时才离开应用
  host.xjBack = () => {
    const dialog = [...document.querySelectorAll('dialog[open]')].at(-1)
    if (dialog) return dialog.dispatchEvent(new Event('cancel', { cancelable: true })) || true
    return !window.dispatchEvent(new Event('xj-back', { cancelable: true }))
  }
}
