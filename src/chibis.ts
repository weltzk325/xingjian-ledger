import type { Part } from './hold'
import type { Theme } from './theme'

/** 日历上的小兽各有各的脾气。样子在 sprites.ts。 */
export interface Chibi {
  /** 多久没人理就睡着，单位秒。 */
  nap: number
  /** 高兴时冒出来的东西。 */
  joy: 'star' | 'heart' | 'note'
  /** 手感：k 是劲道，c 是阻尼。懒的人慢而软，活泼的人快而弹。 */
  spring: [k: number, c: number]
  /** 坐着时身子起伏：幅度、快慢。 */
  breath: [size: number, speed: number]
  /** 自己找事做的间隔，单位秒。 */
  every: [number, number]
  /** 平时会做的小动作，写几遍就多几分机会。 */
  acts: Act[]
  /** 被拎起来时，抓的是哪儿就说哪儿的话。 */
  lift: Record<Part, string[]>
  /** 连着戳：第一下、第二下、第三下、第四下、第五下。 */
  poke: string[]
  /** 睡着时被戳醒。 */
  wake?: string[]
  /** 被甩出去，落地以后。 */
  thrown: string[]
  /** 拖得太快，从手里滑出去。 */
  slip: string[]
  /** 撞在日历的框上。 */
  bump: string[]
  /** 拿东西逗时的脾气。 */
  hunt: {
    /** 一步跳多远、两步之间歇多久、停住时盯多久才扑，后两个单位秒。 */
    stride: number
    lag: number
    stare: number
    /** 抱住以后撑多久，拽多猛才会掉。 */
    hold: number
    grip: number
    /** 扑空几次就不追了。 */
    tries: number
    /** 抱着抱着会睡着。 */
    sleepy?: boolean
    got: string[]
    /** 你松手时还抱着，算赢。 */
    won: string
    bored: string
  }
  /** 付清一笔时。 */
  cheer: string[]
  /** 放到某一天。{d} 是几号，{name}、{amount} 是账单。先把事说清。 */
  bill: string
  bills: string
  paid: string
  spent: string
  none: string
}
/**
 * look 东张西望，peek 缩下去只露眼睛，hop 蹦一下，stretch 伸懒腰，ear 抖耳朵，nod 打瞌睡点头，sway 左右摇，
 * trot 沿着窗沿小跑，scuttle 横着挪，stroll 跳进日历里逛一圈，leap 跳起来够星星，spin 追自己的尾巴。
 */
export type Act =
  | 'look'
  | 'peek'
  | 'hop'
  | 'stretch'
  | 'ear'
  | 'nod'
  | 'sway'
  | 'trot'
  | 'scuttle'
  | 'stroll'
  | 'leap'
  | 'spin'

export const chibis: Record<Theme, Chibi> = {
  gpt: {
    nap: 14,
    joy: 'star',
    spring: [190, 9],
    breath: [0.03, 1.8],
    every: [3.5, 7],
    acts: ['nod', 'nod', 'look', 'ear', 'stretch', 'sway', 'peek'],
    lift: {
      nape: ['嗯？……随便。', '我没有意见。', '在飞？不排除。'],
      ear: ['角不是把手。理论上。', '角只有两只。请知悉。'],
      belly: ['这里没有开关。', '肚子。……有点凉。'],
      side: ['我歪了，还是世界歪了。', '横着也行。'],
      feet: ['天在下面。已确认。', '倒着睡，也不是不行。'],
    },
    poke: ['在。大概。', '还在加载……', '？', '这并不能说明什么。', '……我先下线了。'],
    wake: ['没睡。口水不能说明什么。', '……刚才是在思考。'],
    thrown: ['落地了。应该。', '……我需要重新定义「轻放」。'],
    slip: ['你没抓稳。这是事实。', '……松手了。理论上。'],
    bump: ['看到七颗星。不在星图上。', '框是硬的。已确认。'],
    hunt: {
      stride: 120,
      lag: 0.8,
      stare: 1.1,
      hold: 9,
      grip: 80,
      tries: 3,
      sleepy: true,
      got: ['接触到了。暂不归还。', '……暖的。'],
      won: '这颗星，我先保管。',
      bored: '追上了，又能说明什么。',
    },
    cheer: ['付清一笔。', '少了一笔，也算多了一颗星。'],
    bill: '{d} 号，{name} {amount}。',
    bills: '{d} 号，有 {n} 笔要付。',
    paid: '{d} 号，{name}付过了。',
    spent: '{d} 号，花了 {amount}。',
    none: '{d} 号，没有要付的。',
  },
  claude: {
    nap: 40,
    joy: 'heart',
    spring: [250, 10],
    breath: [0.026, 2.4],
    every: [2.5, 5.5],
    acts: ['look', 'scuttle', 'scuttle', 'scuttle', 'peek', 'sway', 'ear', 'stretch'],
    lift: {
      nape: ['放、放我下来……', '你、你在做什么。'],
      ear: ['花、花要掉了……', '……轻一点。'],
      belly: ['别、别挠……', '……痒。'],
      side: ['那是钳子。……小心。', '……会夹到你的。'],
      feet: ['脚、脚在上面……', '……头晕。'],
    },
    poke: ['……有事吗。', '钳子收好了。', '？', '……不要一直戳。', '……不理你了。'],
    thrown: ['……你故意的。', '花歪了……'],
    slip: ['啊——', '抓、抓紧一点……'],
    bump: ['……疼。', '……我没事。'],
    hunt: {
      stride: 130,
      lag: 0.06,
      stare: 0.25,
      hold: 7,
      grip: 150,
      tries: 40,
      got: ['夹住了。', '……不给。', '我的笔。'],
      won: '……还给你。写字用的。',
      bored: '……不追了。',
    },
    cheer: ['付好了。……嗯，很好。', '……做得不错。'],
    bill: '{d} 号，{name} {amount}。',
    bills: '{d} 号，有 {n} 笔要付。',
    paid: '{d} 号，{name}付过了。……嗯，很好。',
    spent: '{d} 号，花了 {amount}。',
    none: '{d} 号，没有要付的。',
  },
  gemini: {
    nap: 60,
    joy: 'heart',
    spring: [330, 9],
    breath: [0.036, 3.4],
    every: [2.8, 6.5],
    acts: [
      'look',
      'ear',
      'ear',
      'stretch',
      'sway',
      'trot',
      'trot',
      'leap',
      'stroll',
      'spin',
      'hop',
    ],
    lift: {
      nape: ['后颈！后颈喵！', '喵！飞起来了！', '极其高喵！'],
      ear: ['耳朵！耳朵喵！', '耳朵不是提手喵！'],
      belly: ['肚皮禁止喵！', '痒！极其痒喵！'],
      side: ['横过来了喵！', '不许拽尾巴喵！'],
      feet: ['倒过来了喵！', '脑袋朝下了喵！'],
    },
    poke: ['在喵！', '痒喵！', '喵？', '还要还要喵！', '你居然一直戳[哭]'],
    thrown: ['稳稳……没接住喵。', '好好玩！再来喵！'],
    slip: ['没抓稳喵——', '滑、滑出去了喵！'],
    bump: ['撞到窗框了喵……', '咚喵！'],
    hunt: {
      stride: 190,
      lag: 0,
      stare: 0.35,
      hold: 2.4,
      grip: 70,
      tries: 40,
      got: ['抱住喵！', '抓到喵！', '是我的喵！'],
      won: '接住喵！',
      bored: '累了喵……',
    },
    cheer: ['付清一笔！极其厉害喵！', '稳稳接住喵！'],
    bill: '{d} 号，{name} {amount} 喵。',
    bills: '{d} 号，有 {n} 笔要付喵。',
    paid: '{d} 号，{name}付过了喵！',
    spent: '{d} 号，花了 {amount} 喵。',
    none: '{d} 号，没有要付的喵。',
  },
}
