import { cents, maxCents } from './model.ts'

const ops = '+−×÷'
/** 键盘与粘贴里常见的写法统一成界面上的四个符号。 */
const tidy = (text: string) =>
  text
    .replace(/\s/g, '')
    .replace(/[-－]/g, '−')
    .replace(/[*xX＊]/g, '×')
    .replace(/[/／]/g, '÷')
    .replace(/＋/g, '+')
export const isSum = (text: string) => /[+−×÷]/.test(tidy(text).slice(1))

/** 计算金额算式，返回分。先乘除后加减，用整数分数计算，最后四舍五入到分。 */
export function calc(text: string): number {
  // 末尾多按的运算符和小数点不影响结果
  const clean = tidy(text).replace(/[+−×÷.]+$/, '')
  if (!isSum(clean)) return cents(clean)
  const parts = clean.split(/([+−×÷])/)
  type Fraction = [bigint, bigint]
  const terms: Fraction[] = []
  let op = '+'
  for (const [i, part] of parts.entries()) {
    if (i % 2) {
      op = part
      continue
    }
    if (!/^\d{1,9}(\.\d{0,2})?$/.test(part)) throw Error('算式不完整，请检查')
    const [whole, tail = ''] = part.split('.')
    const n = BigInt(whole + tail.padEnd(2, '0'))
    const last = terms.at(-1)!
    if (op === '+' || op === '−') terms.push([op === '+' ? n : -n, 100n])
    else if (op === '×') terms[terms.length - 1] = [last[0] * n, last[1] * 100n]
    else {
      if (!n) throw Error('不能除以零')
      terms[terms.length - 1] = [last[0] * 100n, last[1] * n]
    }
  }
  const [a, b] = terms.reduce(([a, b], [c, d]): Fraction => [a * d + c * b, b * d], [0n, 1n])
  if (a <= 0n) throw Error('金额需大于零')
  const value = Number((a * 200n + b) / (b * 2n))
  if (!value) throw Error('金额需大于零')
  if (value > maxCents) throw Error('得数太大，最多九位整数')
  return value
}

/** 在选区处输入一个键，返回新文本和光标。不合格式时返回 null。 */
export function press(text: string, start: number, end: number, key: string) {
  const back = key === '⌫'
  const sign = !back && ops.includes(key)
  if (sign) {
    // 金额框获得焦点时全选。按运算符是接着算，不是替换掉原来的数
    if (start === 0 && end === text.length) start = end
    // 连按两个运算符，以后一个为准
    if (start === end && start && ops.includes(text[start - 1])) start--
  }
  if (back && start === end) start = Math.max(0, start - 1)
  let next = text.slice(0, start) + (back ? '' : key) + text.slice(end)
  let caret = start + (back ? 0 : key.length)
  // 只整理光标所在的这个数
  const from = Math.max(...[...ops].map((o) => next.lastIndexOf(o, caret - 1))) + 1
  if (!sign && next[from] === '.') {
    next = next.slice(0, from) + '0' + next.slice(from)
    caret++
  }
  const zeros = sign ? 0 : /^0+(?=\d)/.exec(next.slice(from))?.[0].length
  if (zeros) {
    next = next.slice(0, from) + next.slice(from + zeros)
    caret = Math.max(from, caret - zeros)
  }
  if (back) return { text: next, caret }
  const number = '\\d{1,9}(?:\\.\\d{0,2})?'
  return next.length <= 40 && RegExp(`^${number}(?:[+−×÷]${number})*[+−×÷]?$`).test(next)
    ? { text: next, caret }
    : null
}
