import { fresh, record, type Kind } from './model'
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
  book.budget = 400000
  return { book, revision: 0 }
}
