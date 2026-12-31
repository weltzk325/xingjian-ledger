/** 备注或自建分类里认得出的东西，顺序就是 gpt-labels.svg（4 列 × 7 行）的格子。只换图标，不改账单。 */
const words = [
  /手机|iphone|ipad|平板/i,
  /电脑|笔记本|macbook|显示器|键盘|显卡/i,
  /衣|裤|裙|外套|羽绒|T恤/i,
  /鞋|靴/,
  /包包|背包|双肩包|手提包|钱包|手袋/,
  /口红|化妆|护肤|面霜|香水|美妆|彩妆/,
  /火锅|麻辣|串串|冒菜|砂锅|烧烤/,
  /奶茶|果茶|茶饮|喜茶|奈雪|蜜雪/,
  /蛋糕|甜品|烘焙/,
  /水果|苹果|草莓|西瓜|橙子|葡萄/,
  /红酒|白酒|啤酒|酒吧|喝酒|买酒/,
  /猫/,
  /(^|[^热])狗|犬|宠物/,
  /鲜花|花束|买花|绿植|盆栽/,
  /单车|自行车|骑行|电动车/,
  /打车|出租|网约车|滴滴|汽车|加油|停车|洗车|车险|过路费/,
  /酒店|民宿|住宿|旅馆|床垫|床单/,
  /电影|影院|话剧|剧院|视频会员/,
  /演唱会|音乐|KTV|唱歌|livehouse/i,
  /健身|瑜伽|游泳|私教|羽毛球|篮球|网球/,
  /相机|镜头|摄影|写真|拍照/,
  /电费|水费|水电|燃气|物业|暖气/,
  /话费|宽带|网费|流量/,
  /理发|剪发|烫发|染发|美发/,
  /药|体检|挂号|疫苗/,
  /牙|口腔/,
  /沙发|家具|椅子|桌子|书桌|柜子|宜家/,
  /玩具|宝宝|孩子|奶粉|尿布|手办|盲盒|玩偶/,
]
/** 认得出就返回格子，认不出返回 undefined。 */
export function labelOf(text: string) {
  const at = words.findIndex((word) => word.test(text))
  return at < 0 ? undefined : at
}

/** 名字对应手绘图集里的第几格，14 是认不出时的标签。 */
const cells: Record<string, number> = {
  早餐: 0,
  咖啡: 1,
  拿铁咖啡: 1,
  午餐: 2,
  餐饮: 3,
  零食: 4,
  交通: 5,
  购物: 6,
  办公: 7,
  学习: 8,
  娱乐: 9,
  居家: 10,
  医疗: 11,
  旅行: 12,
  工资: 13,
  兼职: 15,
  房租: 16,
  投资: 17,
  人情: 18,
  奖金: 19,
}
export const unknown = 14
export type Glyph = { cell: number; thing?: number }
/** 先认备注里的东西，再看分类，自建分类按名字认。 */
export function glyph(item: { category: string; note: string }): Glyph {
  const own = (name: string) => (Object.hasOwn(cells, name) ? cells[name] : undefined)
  const named = own(item.note)
  const known = own(item.category)
  const thing =
    named === undefined
      ? (labelOf(item.note) ?? (known === undefined ? labelOf(item.category) : undefined))
      : undefined
  return { cell: named ?? known ?? unknown, ...(thing !== undefined && { thing }) }
}
