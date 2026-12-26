import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
/** 打开应用用不上的图片：月份图、表情、抱账本和解锁图。装好以后再慢慢下载。 */
const extra = /-(month|face|plead|unlock)\b/
const core = {}
const later = {}
for (const f of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  if (!f.isFile() || f.name === 'sw.js') continue
  const name = (f.parentPath + '/' + f.name).replace(/^dist\//, '')
  const hash = createHash('sha256')
    .update(readFileSync('dist/' + name))
    .digest('hex')
    .slice(0, 12)
  ;(extra.test(name) ? later : core)[name] = hash
}
const sorted = (o) => JSON.stringify(Object.fromEntries(Object.entries(o).sort()))
writeFileSync(
  'dist/sw.js',
  `const core=${sorted(core)},later=${sorted(later)};\n` + readFileSync('scripts/sw.js', 'utf8'),
)
