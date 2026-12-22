// 前缀沿用 0.1，便于清理旧版本缓存。
const prefix = 'yuelian:' + self.registration.scope + ':'
const name = prefix + version
const urls = files.map((file) => new URL(file, self.registration.scope).href)
self.addEventListener('install', (event) =>
  event.waitUntil(caches.open(name).then((cache) => cache.addAll(urls))),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== name) await caches.delete(key)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  const index = new URL('index.html', self.registration.scope).href
  const path = url.origin + url.pathname
  const key = path === self.registration.scope || path === index ? index : event.request.url
  if (urls.includes(key))
    event.respondWith(
      caches.open(name).then(async (cache) => (await cache.match(key)) || fetch(event.request)),
    )
})
// 只在用户点击更新后切换，平时等旧窗口全部关闭。
self.addEventListener('message', (event) => {
  if (event.data === 'activate') self.skipWaiting()
})
