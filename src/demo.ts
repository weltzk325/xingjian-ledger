import { fresh, record, type Cycle, type Kind, type Plan } from './model'
import { occurrences } from './plans'
import { now } from './storage'
export function example() {
  const book = fresh()
  const data: [number, string, string, string, number, Kind?][] = [
    [0, '12:24', '午餐', '餐饮', 2800],
    [0, '09:15', '拿铁咖啡', '零食', 1800],
    [0, '08:36', '地铁通勤', '交通', 400],
    [0, '08:05', '早餐', '餐饮', 1250],
    [1, '19:46', '超市采购', '购物', 12650],
    [1, '16:10', '项目稿费', '其他', 240000, '收入'],
    [1, '14:30', '书店', '学习', 8620],
    [2, '18:43', '朋友聚餐', '餐饮', 34200],
    [3, '19:17', '周末出行', '交通', 16600],
    [4, '10:00', '日用品', '购物', 15900],
    [5, '12:00', '聚餐', '餐饮', 42600],
    [5, '09:00', '工资', '工资', 600000, '收入'],
  ]
  book.entries = data.map(([days, time, note, category, amount, kind = '支出']) => {
    const d = new Date()
    d.setDate(d.getDate() - days)
    return record({ id: '', category, kind, note, amount }, now(d).slice(0, 11) + time)
  })
  // 保留今天的四条教学记录，向前补足一年的演示数据。
  const labels = [
    ['餐饮', '工作午餐'],
    ['居家', '水电费'],
    ['交通', '通勤'],
    ['购物', '生活用品'],
    ['学习', '课程资料'],
    ['娱乐', '电影票'],
  ]
  for (let i = 6; i <= 370; i++) {
    const day = new Date()
    day.setDate(day.getDate() - i)
    const [category, note] = labels[(i * 7 + Math.floor(i / 5)) % labels.length]
    const amount = (((i * i * 11 + 3 * i) % 164) + 12) * 100 + 50
    book.entries.push(
      record({ category, note, id: '', kind: '支出', amount }, now(day).slice(0, 11) + '12:10'),
    )
    if (day.getDate() === 8 && i >= 28)
      book.entries.push(
        record(
          {
            category: '工资',
            note: '月薪',
            id: '',
            kind: '收入',
            amount: 720000,
          },
          now(day).slice(0, 11) + '09:00',
        ),
      )
  }
  // 往来跨年份，且同一个人有来有往，净额才看得出意义
  const gifts: [number, string, string, number, Kind?][] = [
    [33, '表姐', '婚礼', 88800],
    [47, '大学室友', '满月', 60000],
    [96, '外婆', '生日', 120000],
    [141, '小林', '乔迁', 30000],
    [203, '小林', '生日', 20000, '收入'],
    [318, '外婆', '过年', 160000, '收入'],
    [318, '姑姑', '过年', 80000, '收入'],
    [402, '表姐', '生日', 52000, '收入'],
  ]
  for (const [days, person, occasion, amount, kind = '支出'] of gifts) {
    const d = new Date()
    d.setDate(d.getDate() - days)
    const item = { id: '', category: '人情', note: '', kind, amount, person, occasion }
    book.entries.push(record(item, now(d).slice(0, 11) + '20:00'))
  }
  // 定期账单：以前的都付过，昨天那笔忘了，今天和往后几天各有几笔
  const plans: [number, Cycle, number, string, string, number, Kind?][] = [
    [-7, '月', 1, '宽带', '居家', 9900],
    [-12, '月', 1, '健身', '娱乐', 9900],
    [-19, '月', 1, '视频会员', '娱乐', 2500],
    [-1, '周', 1, '鲜花', '居家', 3990],
    [0, '月', 1, '水费', '居家', 0],
    [2, '月', 1, '房租', '房租', 230000],
    [3, '周', 2, '猫粮', '其他', 12800],
  ]
  const today = now().slice(0, 10)
  book.plans = plans.map(([days, cycle, every, note, category, amount, kind = '支出'], i): Plan => {
    const d = new Date()
    d.setDate(d.getDate() + days)
    if (cycle === '周') d.setDate(d.getDate() - 7 * every * 20)
    else d.setFullYear(d.getFullYear() - 1)
    return {
      id: 'demo-plan' + i,
      category,
      note,
      kind,
      amount,
      cycle,
      every,
      start: now(d).slice(0, 10),
    }
  })
  book.plans.push({
    id: 'demo-bill',
    category: '居家',
    note: '话费',
    kind: '支出',
    amount: 5900,
    cycle: '月',
    every: 1,
    start: today.slice(0, 8) + '01',
  })
  for (const p of book.plans)
    for (const due of occurrences(p, p.start, today))
      if (
        due !== today &&
        p.id !== 'demo-bill' &&
        !(p.note === '鲜花' && occurrences(p, due, today).length === 1)
      )
        book.entries.push(
          record(
            {
              id: '',
              category: p.category,
              note: p.note,
              kind: p.kind,
              amount: p.amount || 4260,
              plan: p.id,
              due,
            },
            due + 'T10:00',
          ),
        )
  book.budget = 400000
  return { book, revision: 0 }
}
