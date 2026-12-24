"""生成三个主题的矢量艺术字。用法：uv run --no-project --with fonttools python scripts/words.py 字体.ttf docs/words
Claude 的字形取自 IM FELL DW Pica Italic（Igino Marini，SIL OFL），转成轮廓后不再需要字体文件。之后用 node scripts/words.mjs 转成位图。"""
import sys
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

font, out = TTFont(sys.argv[1]), sys.argv[2]


def star(x, y, r, c):
    k = r * .13
    return (f'<path fill="{c}" d="M{x} {y-r}Q{x+k:.1f} {y-k:.1f} {x+r} {y} {x+k:.1f} {y+k:.1f} {x} {y+r} '
            f'{x-k:.1f} {y+k:.1f} {x-r} {y} {x-k:.1f} {y-k:.1f} {x} {y-r}Z"/>')


def leaf(x, y, r, a, o=1):
    return f'<path transform="translate({x} {y}) rotate({a}) scale({r})" opacity="{o}" d="M0 0C6-9 20-11 30 0 20 11 6 9 0 0Z"/>'


def write(name, box, body):
    open(f'{out}/{name}.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box}">{body}</svg>\n')


# GPT：细线字、行星环，G 的横笔起点是一颗星
ink, gold = '#e8edf7', '#e0bd78'
write('gpt', '-52 26 580 204',
      f'<g fill="none" stroke="{ink}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">'
      '<path d="M128 78C112 52 92 40 66 40 24 40 0 78 0 125S24 210 66 210C106 210 130 184 130 146V132H92"/>'
      '<path d="M186 210V40H240C312 40 312 134 240 134H186"/><path d="M322 40H462M392 40V210"/></g>'
      f'<g fill="none" stroke="{gold}" transform="rotate(-7 230 130)"><path d="M-40 128C-34 66 494 66 500 128" opacity=".34" stroke-width="2.4"/>'
      '<path d="M500 128C494 196-34 196-40 128" stroke-width="3"/></g>'
      + star(74, 132, 26, gold) + f'<circle cx="351" cy="160" r="8" fill="{gold}"/>')

# Claude：旧书墨迹斜体，下面托着一枝橙花叶
glyphs, cmap, x, d = font.getGlyphSet(), font.getBestCmap(), 0, []
scale = 238 / font['head'].unitsPerEm
for ch in 'Claude':
    pen = SVGPathPen(glyphs, ntos=lambda v: f'{v:.0f}')
    glyphs[cmap[ord(ch)]].draw(TransformPen(pen, (scale, 0, 0, -scale, x, 205)))
    d.append(pen.getCommands())
    x += glyphs[cmap[ord(ch)]].width * scale - 3
print('Claude 宽', round(x))
write('claude', f'-6 14 {x+74:.0f} 252',
      f'<path fill="#3a2a1f" d="{"".join(d)}"/><g fill="#b5531f">'
      f'<path d="M30 238C170 264 {x*.5:.0f} 218 {x*.7:.0f} 238S{x-20:.0f} 238 {x+34:.0f} 192" fill="none" stroke="#b5531f" stroke-width="4" stroke-linecap="round"/>'
      + leaf(round(x + 18), 208, 1.3, -52) + leaf(round(x - 48), 237, 1.1, -28, .85) + leaf(round(x - 20), 229, 1, 48, .7)
      + leaf(128, 249, .85, 18, .7) + leaf(176, 247, .85, -34, .85) + '</g>')

# Gemini：星座连线，两个 i 的点是双子星
ink = '#e9e4f6'
parts = [(0, [[(70, 18), (40, 0), (8, 22), (0, 60), (24, 96), (62, 92), (72, 56), (44, 56)]]),
         (168, [[(52, 0), (4, 6), (0, 50), (6, 98), (56, 94)], [(0, 50), (42, 47)]]),
         (306, [[(0, 100), (8, 2), (42, 60), (74, 0), (82, 100)]]), (494, [[(4, 6), (0, 100)]]),
         (542, [[(0, 100), (6, 0), (60, 98), (66, 2)]]), (704, [[(4, 6), (0, 100)]])]
lines, dots = '', ''
for left, strokes in parts:
    for stroke in strokes:
        at = [(left + a * 1.75, 40 + b * 1.75) for a, b in stroke]
        lines += 'M' + 'L'.join(f'{a:g} {b:g}' for a, b in at)
        dots += ''.join(f'<circle cx="{a:g}" cy="{b:g}" r="5"/>' for a, b in at)
write('gemini', '-8 14 754 210', f'<path d="{lines}" fill="none" stroke="{ink}" stroke-width="2.600" stroke-linejoin="round" opacity=".8"/>'
      f'<g fill="{ink}">{dots}</g>' + star(501, 48, 31, '#e6c07f') + star(711, 48, 31, '#b9a8ee'))
