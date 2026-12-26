// 前缀沿用 0.1，便于清理旧版本缓存。文件按内容指纹存放，更新时没变的不重新下载。
const prefix = 'yuelian:' + self.registration.scope + ':'
const name = prefix + 'files'
const at = (file) => new URL(file, self.registration.scope).href
const keys = new Map(
  Object.entries({ ...core, ...later }).map(([f, hash]) => [at(f), at(f) + '?v=' + hash]),
)
/** 缺的才下载。strict 时有一个失败就算失败，安装必须齐全。 */
async function fill(files, strict) {
  const cache = await caches.open(name)
  const list = Object.keys(files).map(at)
  const one = async () => {
    for (let url; (url = list.shift());) {
      const key = keys.get(url)
      if (await cache.match(key)) continue
      try {
        const response = await fetch(url, { cache: 'no-cache' })
        if (!response.ok) throw new Error(url)
        await cache.put(key, response)
      } catch (error) {
        if (strict) throw error
        return
      }
    }
  }
  await Promise.all(strict ? [one(), one(), one(), one(), one(), one()] : [one(), one()])
}
self.addEventListener('install', (event) => event.waitUntil(fill(core, true)))
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== name) await caches.delete(key)
      const cache = await caches.open(name)
      const used = new Set(keys.values())
      for (const request of await cache.keys())
        if (!used.has(request.url)) await cache.delete(request)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  const index = at('index.html')
  const path = url.origin + url.pathname
  const key = keys.get(path === self.registration.scope || path === index ? index : request.url)
  if (!key) return
  event.respondWith(
    caches.open(name).then(async (cache) => {
      const saved = await cache.match(key)
      if (saved) return saved
      const response = await fetch(request)
      if (response.ok && request.mode !== 'navigate')
        event.waitUntil(cache.put(key, response.clone()).catch(() => {}))
      return response
    }),
  )
})
self.addEventListener('message', (event) => {
  // 只在用户点击更新后切换，平时等旧窗口全部关闭。
  if (event.data === 'activate') self.skipWaiting()
  // 页面空下来后补齐其余图片，补完就能完全离线
  if (event.data === 'fill') event.waitUntil(fill(later))
})
