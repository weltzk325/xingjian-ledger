import { native } from './native'
import { useEffect, useState } from 'preact/hooks'

/** 首页画面到齐以后再下载离线文件，不抢网速。 */
const loaded = new Promise<void>((done) => {
  if (document.readyState === 'complete') done()
  else window.addEventListener('load', () => done(), { once: true })
})
const registration =
  // 安卓应用的文件都在安装包里，更新靠安装新版
  import.meta.env.PROD && !native && 'serviceWorker' in navigator
    ? loaded.then(() => navigator.serviceWorker.register('./sw.js')).catch(() => undefined)
    : Promise.resolve(undefined)

// 其余图片等空下来再补。省流量模式下不补，看到哪张存哪张
void registration.then(async (r) => {
  if (!r || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return
  const { active } = await navigator.serviceWorker.ready
  setTimeout(() => active?.postMessage('fill'), 3000)
})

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
          // 第一次安装也会经过 installed。Safari 上状态有时来得晚，要确认正在用的是另一个旧版本
          const old = r.active
          if (worker?.state === 'installed' && old && old !== worker) found(worker)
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
