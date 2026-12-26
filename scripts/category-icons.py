"""把一张或几张图标大图拼成 4 列 × 5 行的透明图集，每格 144 像素，顺序同 src/ui.tsx 的序号。
用法：python scripts/category-icons.py 输出.webp 预览.png 原图@列x行[@起始序号[@取几个]] ...
透明底直接用，绿底先抠掉。例：分类图标_原图.jpg@4x4 补五个.png@3x2@15@5"""
import sys

import numpy as np
from PIL import Image, ImageFilter

C, COLS, ROWS = 144, 4, 5


def cut(im):
    if im.mode == 'RGBA' and im.getchannel('A').getextrema()[0] < 10:
        a = np.asarray(im).copy()
        a[a[..., 3] < 6] = 0
        return Image.fromarray(a)
    im = np.asarray(im.convert('RGB')).astype(float) / 255
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    a = np.clip(1 - np.clip(g - np.maximum(r, b), 0, 1) / .9, 0, 1)
    a = np.clip((a - .3) / .62, 0, 1)
    edge = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(7))) / 255. < .99
    k = np.maximum(a, 1e-3)[..., None]
    fg = np.clip((im - (1 - a[..., None]) * np.array([0, 1, 0.])) / k, 0, 1)
    fg[..., 1] = np.minimum(fg[..., 1], np.maximum(fg[..., 0], fg[..., 2]) * 1.02)
    mix = np.where(a[..., None] < 1, fg, im)
    # 边缘去绿，暖色保留多一点绿分量，避免发红
    lim = np.maximum((mix[..., 0] + mix[..., 2]) / 2 * 1.03 + .01, mix[..., 0] * .86 * (mix[..., 0] > .45))
    mix[..., 1] = np.where(edge, np.minimum(mix[..., 1], lim), mix[..., 1])
    return Image.fromarray((np.dstack([mix, a]) * 255 + .5).astype(np.uint8))


out, preview, *sheets = sys.argv[1:]
atlas = Image.new('RGBA', (C * COLS, C * ROWS))
for spec in sheets:
    path, grid, *rest = spec.split('@')
    cols, rows = map(int, grid.split('x'))
    start, count = (int(rest[0]) if rest else 0), (int(rest[1]) if len(rest) > 1 else cols * rows)
    im = cut(Image.open(path))
    for i in range(count):
        x, y = i % cols, i // cols
        c = im.crop((im.width * x // cols, im.height * y // rows, im.width * (x + 1) // cols, im.height * (y + 1) // rows))
        box = c.getchannel('A').point(lambda v: 255 * (v > 20)).getbbox()
        assert min(box[:2]) > 0 and box[2] < c.width and box[3] < c.height, ('图标碰到格子边缘', path, i, box)
        c = c.crop(box)
        s = (C - 8) / max(c.size)
        c = c.convert('RGBa').resize((round(c.width * s), round(c.height * s)), Image.LANCZOS).convert('RGBA')
        n = start + i
        atlas.paste((0, 0, 0, 0), (n % COLS * C, n // COLS * C, (n % COLS + 1) * C, (n // COLS + 1) * C))
        atlas.paste(c, (n % COLS * C + (C - c.width) // 2, n // COLS * C + (C - c.height) // 2))
atlas.save(out, quality=90, alpha_quality=95, method=6)
shown = Image.new('RGBA', atlas.size, (16, 29, 51, 255))
shown.alpha_composite(atlas)
shown.convert('RGB').save(preview)
