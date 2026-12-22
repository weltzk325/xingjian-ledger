import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== 'sw.js')
  .map((f) => (f.parentPath + '/' + f.name).replace(/^dist\//, ''))
  .sort()
const hash = createHash('sha256')
for (const name of files) hash.update(name).update(readFileSync('dist/' + name))
const worker = readFileSync('scripts/sw.js', 'utf8')
const version = hash.update(worker).digest('hex').slice(0, 16)
writeFileSync(
  'dist/sw.js',
  'const version=' + JSON.stringify(version) + ',files=' + JSON.stringify(files) + ';\n' + worker,
)
