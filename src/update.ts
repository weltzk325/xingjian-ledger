import { native } from './native'
import { useEffect, useState } from 'preact/hooks'

const registration =
  // 安卓应用的文件都在安装包里，更新靠安装新版
  import.meta.env.PROD && !native && 'serviceWorker' in navigator
    ? navigator.serviceWorker.register('./sw.js').catch(() => undefined)
    : Promise.resolve(undefined)

/** 新版本下载完成后返回切换函数。只在用户点击时重载，避免丢失正在填写的账单。 */
export function useUpdate() {
  const [waiting, found] = useState<ServiceWorker>()
  useEffect(() => {
    let reg: ServiceWorkerRegistration | undefined
    const check = () => {
      if (document.visibilityState === 'visible') reg?.update().catch(() => {})
    }
    void registration.then((r) => {
      if (!r) return
      reg = r
      const watch = (worker: ServiceWorker | null) => {
        const ready = () => {
          if (worker?.state === 'installed' && navigator.serviceWorker.controller) found(worker)
        }
        worker?.addEventListener('statechange', ready)
        ready()
      }
      watch(r.waiting)
      watch(r.installing)
      r.addEventListener('updatefound', () => watch(r.installing))
    })
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [])
  return (
    waiting &&
    (() => {
      navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
        once: true,
      })
      waiting.postMessage('activate')
    })
  )
}
