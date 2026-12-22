import { Resvg } from '@resvg/resvg-js'
import fs from 'node:fs'
// 主屏幕图标铺满方形，圆角由系统裁切
const svg = fs.readFileSync('public/mark.svg', 'utf8').replace(' rx="115"', '')
for (const size of [180, 192, 512])
  fs.writeFileSync(
    'public/icon-' + size + '.png',
    new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng(),
  )
