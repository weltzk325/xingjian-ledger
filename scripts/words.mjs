// 把 docs/words 里的矢量艺术字转成位图。安卓模拟器的软件显卡会把复杂矢量图与照片叠在一起的地方画错位，
// 应用里只用位图，避开这类问题。
import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
const browser = await chromium.launch()
const page = await browser.newPage()
for (const name of ['gpt', 'claude', 'gemini']) {
  const svg = readFileSync(`docs/words/${name}.svg`, 'utf8')
  const data = await page.evaluate(async (svg) => {
    const [, , w, h] = /viewBox="([^"]+)"/.exec(svg)[1].split(' ').map(Number)
    const image = new Image()
    image.src =
      'data:image/svg+xml,' +
      encodeURIComponent(svg.replace('<svg', `<svg width="${w}" height="${h}"`))
    await image.decode()
    const canvas = new OffscreenCanvas(720, Math.round((720 * h) / w))
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.95 })
    return [...new Uint8Array(await blob.arrayBuffer())]
  }, svg)
  writeFileSync(`public/word-${name}.webp`, Uint8Array.from(data))
}
await browser.close()
