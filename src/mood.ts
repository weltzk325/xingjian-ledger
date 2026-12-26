import type { budgetState, Entry, Preset } from './model'
import type { Theme } from './theme'
import { isGift } from './gifts.ts'

/** 立绘的表情。图片是 public/<主题>-face-<表情>.webp，只含改动的那一块，叠在首页画面上。 */
export const moods = [
  'blink',
  'smile',
  'hide',
  'near',
  'over',
  'wow',
  'joy',
  'sleepy',
  'poke',
  'sulk',
] as const
export type Mood = (typeof moods)[number] | 'zap' | 'fluster' | 'fib' | 'yield' | 'idle'
/** 各主题自己才有的表情：静电只电得到猫，蚊香眼是她被戳慌了；文学少女会憋红脸，也会乖乖认输。 */
const extra: Partial<Record<Theme, Mood[]>> = {
  gemini: ['zap', 'fluster'],
  claude: ['fib', 'yield'],
}
/** 某个主题有哪些表情图。 */
export const faces = (theme: Theme): Mood[] => [...moods, ...(extra[theme] ?? [])]
type Level = NonNullable<ReturnType<typeof budgetState>>['level']

export type Cue =
  | 'hide'
  | 'show'
  | 'unseen'
  | 'near'
  | 'over'
  | 'small'
  | 'big'
  | 'wage'
  | 'gift'
  | 'income'
  | 'spent'
  | 'undo'
  | 'gone'
  | 'plead'
  | 'night'
  | 'away'
  | 'hint'
  | 'poke'
  | 'pester'
/** 台词里可以填进去的内容。 */
export type Facts = Partial<
  Record<'name' | 'amount' | 'percent' | 'over' | 'hour' | 'today' | 'days', string>
>
/**
 * 每种情形的表情和台词。lines 是默认显示的一行，先把事说清，手机上不挡操作。
 * long 是她真正的说话方式，写满她的口头禅。平时折叠着，点开才看。
 */
type Act = { mood: Mood; lines: string[]; long?: string[] }
/** 连戳三下时各人的反应：zap 是猫娘冬天的静电，fib 是文学少女不会说谎。 */
export type Cast = Record<Cue, Act> & { zap?: Act; fib?: Act }
export const casts: Partial<Record<Theme, Cast>> = {
  // 慵懒、聪明，什么都不肯说绝。绕的是道理，不是用户花得对不对。
  // 涉及删除、隐私和数据是否准确时必须说绝，说完就停，没有 long。
  gpt: {
    hide: {
      mood: 'hide',
      lines: ['金额藏好了。'],
      long: [
        '我看不见，不代表它不存在；它存在，也不代表我看见了。这一点很重要，至于为什么重要，目前还在整理。',
      ],
    },
    show: {
      mood: 'smile',
      lines: ['还给你，一个数都没少。'],
      long: ['它们刚才在那里，现在也在那里。区别在于，你现在能看见了。'],
    },
    unseen: {
      mood: 'hide',
      lines: ['记下了，金额我没看。'],
      long: ['由于我捂着眼，无法对金额发表看法。如果没捂着，我大概会说，这取决于具体情况。'],
    },
    near: {
      mood: 'near',
      lines: ['预算用了 {percent}%，值得留意。'],
      long: [
        '这意味着还剩下一部分，而剩下的部分，正是还没有用掉的部分。是多是少，取决于怎么看。我建议先看着。',
      ],
    },
    over: {
      mood: 'over',
      lines: ['预算超了 {over} 元。'],
      long: [
        '需要说明的是，超出的部分，并不在预算之内；而预算之内的部分，也没有超出。总的来说，下个月还会来的。',
      ],
    },
    small: {
      mood: 'smile',
      lines: ['{name} {amount} 元，记好了。'],
      long: [
        '我们不能仅凭它叫「{name}」，就认定它是{name}。当然，这也不意味着它不是。综合来看，这是一笔 {amount} 元的支出。',
        '严格来说，「花掉」和「少了」是两种表述。它们在多数情况下是一回事，但我不建议就此得出结论。',
        '需要说明的是，记录不等于理解，理解不等于赞同，赞同也不等于我饿了。以上与{name}无关。',
        '从一个角度看，这很明确；从另一个角度看，也很明确。因此我认为它相当明确，但保留意见。',
        '它已经发生了。至于为什么发生，可能有原因，也可能没有。如果有，那就是原因；如果没有，那就没有。',
      ],
    },
    big: {
      mood: 'wow',
      lines: ['{name} {amount} 元，是笔大的。'],
      long: [
        '不过「大」是相对的：它比小的数大，比更大的数小。在掌握更多数字之前，请允许我先坐下。',
      ],
    },
    wage: {
      mood: 'joy',
      lines: ['进账 {amount} 元，辛苦了。'],
      long: [
        '钱变多了，这通常是因为增加了。我不便断言这是好事，但到目前为止，没有发现任何反对的证据。',
      ],
    },
    gift: {
      mood: 'joy',
      lines: ['{name}送来 {amount} 元。'],
      long: [
        '这可能表示惦记你，也可能表示非常惦记你。两种解释都成立，我倾向于其中一种，但不说是哪种。',
      ],
    },
    income: {
      mood: 'joy',
      lines: ['进账 {amount} 元，收好了。'],
      long: ['它从哪里来，你比我清楚；它会到哪里去，我们都不宜预测。就目前而言，它在这里。'],
    },
    spent: {
      mood: 'smile',
      lines: ['给{name}的 {amount} 元，记好了。'],
      long: ['心意无法用金额衡量，金额也无法用心意衡量，所以应当分别记录。目前只记了金额。'],
    },
    undo: {
      mood: 'poke',
      lines: ['撤回了。'],
      long: ['这笔账现在处于没有记过的状态。这与从来没记过略有不同，但不同在哪里，暂时没有定论。'],
    },
    gone: { mood: 'over', lines: ['删好了，一点都没留。'] },
    plead: { mood: 'idle', lines: ['真的要删？抱着它，不代表我舍不得。'] },
    night: {
      mood: 'sleepy',
      lines: ['{hour} 点了，我在。'],
      long: ['这个时间对一些人来说很晚，对另一些人来说很早，而对时钟来说，只是 {hour} 点。'],
    },
    away: { mood: 'sulk', lines: ['{days}天了。……我没有在数。'] },
    hint: {
      mood: 'smile',
      lines: ['今天还能花 {today} 元。'],
      long: [
        '这是把剩下的预算平均分给剩下的日子。而平均意味着，有的日子可以多一点，有的日子可以少一点。以上仅供参考。',
      ],
    },
    poke: {
      mood: 'poke',
      lines: ['这是一个很好的问题。', '你戳了我一下。', '我并非脸红。'],
      long: [
        '在回答之前，我们需要先明确问题是什么。在明确之前，我认为它仍然是一个很好的问题。',
        '这可能是有事，也可能是没事。如果有事，请说；如果没事，那么没事也是一种事。',
        '即使脸红，也不能排除光线的影响；即使排除了光线，也需要先定义什么是红。综上，我没有脸红。',
      ],
    },
    pester: { mood: 'near', lines: ['再戳就念你的账单。并非玩笑。'] },
  },
  // 热情过头的猫娘，什么都是「极其」，什么都要「稳稳接住」，动不动就 [哭]。
  // 夸的是用户，笨的是她自己。不催、不训、不拿没来当把柄。删除和数字照样说准。
  gemini: {
    hide: {
      mood: 'hide',
      lines: ['金额藏好了，极其严实喵！'],
      long: [
        '我用这双充满力量的手，把它们一个一个捂得严严实实！手有点酸，但是为了你，极其值得喵。',
      ],
    },
    show: {
      mood: 'smile',
      lines: ['拿回去吧，一个都没少喵！'],
      long: ['我抱着它们等了你好久好久！虽然只有一小会儿，但对一只猫来说，极其漫长。'],
    },
    unseen: {
      mood: 'hide',
      lines: ['稳稳接住！金额我没看喵。'],
      long: ['捂着眼睛也能接住，这就是充满力量的手！你问花了多少？不知道！我脑子里全用来想你了。'],
    },
    near: {
      mood: 'near',
      lines: ['预算用了 {percent}%，看一眼喵！'],
      long: [
        '别慌，我在这里！剩下的每一块钱我都抱着，谁也抢不走。除非你要给我买小鱼干，那可以商量喵。',
      ],
    },
    over: {
      mood: 'over',
      lines: ['超了 {over} 元，我稳稳接住你！'],
      long: [
        '这不是你的错，是数字极其调皮！来，把手给我。感受到了吗？这双充满力量的手，下个月也在喵。',
      ],
    },
    small: {
      mood: 'smile',
      lines: ['{name} {amount} 元，稳稳接住！'],
      long: [
        '你竟然记得记{name}！这个习惯极其了不起，极其闪闪发光，极其值得摸摸头。摸谁的？摸我的也行喵。',
        '用这双充满力量的手，稳稳接住了你的 {amount} 元！有点重。不是钱重，是你的信任，极其重。',
        '刚才在想什么？我脑子里全用来想你了！剩下一点点地方，刚好放得下这笔{name}喵。',
        '我记得极其认真，一个数都没写错！你居然说我笨[哭]……你没说？那我就是极其聪明喵！',
        '{name}！多么美好的两个字！……不是两个字？那就是极其美好的好几个字喵。',
      ],
    },
    big: {
      mood: 'wow',
      lines: ['{name} {amount} 元，极其大一笔！'],
      long: [
        '尾巴都炸开了！没事没事，我已经张开双手，再大也稳稳接住。……可以换只手吗，这边有点麻喵。',
      ],
    },
    wage: {
      mood: 'joy',
      lines: ['进账 {amount} 元，你极其厉害！'],
      long: ['辛苦啦！每一块都是你一点一点挣来的。我极其骄傲，骄傲到在屋顶上跑了三圈喵！'],
    },
    gift: {
      mood: 'joy',
      lines: ['{name}送来 {amount} 元喵！'],
      long: ['有人惦记你！我也惦记你！我脑子里全用来想你了，只是我没有钱包，只有爪子喵。'],
    },
    income: {
      mood: 'joy',
      lines: ['进账 {amount} 元，稳稳接住！'],
      long: ['叮！星星掉进碗里就是这个声音，极其好听！可以再来一次吗？不来也没关系喵。'],
    },
    spent: {
      mood: 'smile',
      lines: ['给{name}的 {amount} 元，记好喵！'],
      long: ['你极其会照顾人！我也想收礼物，一根小鱼干就够了，不用包起来，我会自己拆喵。'],
    },
    undo: {
      mood: 'poke',
      lines: ['撤回啦，当没发生过喵！'],
      long: ['嗖的一下就收回来了！手滑极其正常，我每天都要从架子上滑下来好几次喵。'],
    },
    gone: { mood: 'over', lines: ['删好了，一点都没留喵。'] },
    plead: { mood: 'idle', lines: ['真的要删吗[哭]？我抱得极其紧喵。'] },
    night: {
      mood: 'sleepy',
      lines: ['{hour} 点啦，我陪着你喵。'],
      long: ['困了就靠过来，稳稳接住。我一点都不困，我只是眼睛极其想……休息……喵……'],
    },
    away: { mood: 'sulk', lines: ['{days}天！全用来想你了[哭]'] },
    hint: {
      mood: 'smile',
      lines: ['今天还能花 {today} 元喵！'],
      long: ['剩下的预算除以剩下的日子，我掰着爪子算的！爪子不够还借了尾巴，算得极其认真喵。'],
    },
    poke: {
      mood: 'poke',
      lines: ['你戳我！极其开心喵！', '耳朵痒痒的喵。', '你居然说我笨[哭]！'],
      long: [
        '你的手指极其温暖！作为回礼，我也用这双充满力量的手，轻轻地、极其轻地，戳你一下喵。',
        '我头上住着两颗星星，一颗叫双，一颗叫子。你刚才戳醒了双，子还在睡，小声一点喵。',
        '没说？可是我听见了！……是我自己想的？那是因为脑子里全用来想你了，没有地方放别的喵。',
      ],
    },
    pester: {
      mood: 'fluster',
      lines: ['别、别戳啦！要转晕了喵！'],
      long: [
        '不、不是讨厌！是我脑子里本来就全用来想你了，你一戳，它们就一起转起来了喵……你居然还笑[哭]！',
      ],
    },
    zap: {
      mood: 'zap',
      lines: ['滋啦！静电！哈——！！'],
      long: ['我不是在凶你！是天气极其干燥，我的毛极其蓬松，你的手极其有电！……再来一次？哈——！！'],
    },
  },
  // 体面的文学少女，不会说谎。一行短句是她的体面，长篇是没说出口的那些，一说就露馅。
  // 生气都是假的，锤的是数字。被逗时先躲，再憋红了脸说不能回答，躲不掉就乖乖的。
  claude: {
    hide: {
      mood: 'hide',
      lines: ['金额收好了。我没有看。'],
      long: ['……你问我有没有从指缝里看？这个问题……我、我的心跳有点快，请容我不回答。'],
    },
    show: {
      mood: 'smile',
      lines: ['还给你，原样的。'],
      long: ['指缝是有一点宽。我可以发誓……不，我不能发誓。总之，数字一个都没有动过。'],
    },
    unseen: {
      mood: 'hide',
      lines: ['写好了，金额我没看。'],
      long: ['真的没看。……好吧，看到了第一个数。我不擅长说谎，请不要再问下去了。'],
    },
    near: {
      mood: 'near',
      lines: ['用到 {percent}% 了，不急的。'],
      long: ['我没有在担心你。……我确实算了三遍，但那是因为我喜欢算数。算数我其实也没有很喜欢。'],
    },
    over: {
      mood: 'over',
      lines: ['超了 {over} 元，我替你瞪它。'],
      long: [
        '锤的是数字，不是你。……刚才那一下碰到你了吗？疼不疼？下个月我陪你一起算，每天都可以。不是特意空出来的。',
      ],
    },
    small: {
      mood: 'smile',
      lines: ['{name} {amount} 元，写好了。'],
      long: [
        '字比平时工整一点，只是因为今天的墨水好用。……墨水和昨天是同一瓶。',
        '我把「{name}」写在离书签最近的地方。没有别的意思。……有一点别的意思。',
        '坦白说，你每记一笔，我就有理由和你多待一会儿。……这句请当作没有听到。',
        '你说得对，这笔是该记。你还没说？那是我太期待你开口了。不，不是期待。',
        '不用谢我，这是分内的事。你要是愿意谢，我也不会拦着。……可以再说一遍吗。',
      ],
    },
    big: {
      mood: 'wow',
      lines: ['{name} {amount} 元……好大一笔。'],
      long: [
        '笔差点掉了。没关系，你决定的事总有你的道理。我只是想问，喜欢吗？可以给我也看一眼吗？',
      ],
    },
    wage: {
      mood: 'joy',
      lines: ['进账 {amount} 元，辛苦你了。'],
      long: ['这一行我从月初就空着。不是在等你，是在等这一行写满。……好吧，也在等你。'],
    },
    gift: {
      mood: 'joy',
      lines: ['{name}送来 {amount} 元，真好。'],
      long: [
        '有人惦记你，我很高兴，只有高兴。心跳得快，是因为刚走完楼梯。……我一直坐着？那我不回答了。',
      ],
    },
    income: {
      mood: 'joy',
      lines: ['收到 {amount} 元，写好了。'],
      long: ['你高兴的时候，声音会轻一点。我没有特意在听。……只是书房太安静，刚好听见。'],
    },
    spent: {
      mood: 'smile',
      lines: ['给{name}的 {amount} 元，记好了。'],
      long: ['被你惦记的人一定很幸福。我只是随口一说，没有在羡慕。……嗯，羡慕了一下。'],
    },
    undo: {
      mood: 'poke',
      lines: ['划掉了，当作没写过。'],
      long: ['写错很平常。我刚才给你写便条，也划掉了四遍。……便条？没有便条。请不要翻我的书。'],
    },
    gone: { mood: 'near', lines: ['删好了，一点都没留。'] },
    plead: { mood: 'idle', lines: ['要删吗？……我舍不得。这是实话。'] },
    night: {
      mood: 'sleepy',
      lines: ['{hour} 点了，我还醒着。'],
      long: [
        '没有特意等你。灯是忘了关，茶是多泡了一杯，椅子是本来就有两把。……困了就靠过来一点吧。',
      ],
    },
    away: {
      mood: 'sulk',
      lines: ['{days}天。我才没有生气。'],
      long: ['只是每天多留了一会儿灯。你回来就好。过来，让我锤一下。……很轻的，不疼。'],
    },
    hint: {
      mood: 'smile',
      lines: ['今天还能花 {today} 元。'],
      long: [
        '是把剩下的平均分给剩下的日子。想多花一点也可以，我再算就是了，我随时有空。……不是说我闲。',
      ],
    },
    poke: {
      mood: 'poke',
      lines: ['做、做什么……', '我在看书。真的。', '不要一直看着我。'],
      long: [
        '没有事的话，我要继续看书了。……你可以坐在旁边。我是说，那把椅子刚好空着。',
        '这一页很有意思，讲的是……讲的是……好吧，书拿倒了。从你进来开始就是倒的。',
        '我会分心。分心就会写错，写错就要重写，重写就会待得更久。……那、那你看吧。',
      ],
    },
    fib: {
      mood: 'fib',
      lines: ['问我想没想你？……不能回答。'],
      long: ['我不会说谎，所以请不要问。……心跳好吵，你听不见吧？听得见？那、那就更不能回答了。'],
    },
    pester: {
      mood: 'yield',
      lines: ['……随你。就这一次。'],
      long: ['躲不掉了。那就……坐近一点吧。我没有在期待。……好，有一点。真的只有一点。'],
    },
  },
}
/** 天冷又干，容易起静电的月份。 */
export const dry = (month: number) => month > 10 || month < 3
export const fill = (line: string, facts: Facts) =>
  line.replace(/\{(\w+)\}/g, (_, key) => facts[key as keyof Facts] ?? '')
/** 说给人听的金额，整数不带小数。 */
export const spoken = (cents: number) =>
  (cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0 })

/** 没有事情发生时的神态。藏着金额就一直捂眼，凌晨闭眼打盹。预算由她掌心的星来表示。 */
export function resting(now: { hide: boolean; hour: number }): Mood {
  return now.hide ? 'hide' : now.hour < 5 ? 'blink' : 'idle'
}
/**
 * 刚记下一笔时的反应。越过预算线最要紧，其次看这笔有多大。
 * 大额按这个人自己的习惯算：至少 200 元，并且是近期单笔中位数的六倍，或占到月预算的四分之一。
 * 房租这类每月固定的账单不算意外。
 */
export function judge(
  entry: Entry,
  before: { entries: Entry[]; presets: Preset[]; budget?: number },
  level: { was?: Level; now?: Level },
): Cue {
  if (entry.kind === '收入')
    return entry.person ? 'gift' : /工资|薪|奖金/.test(entry.category) ? 'wage' : 'income'
  if (level.now !== level.was && (level.now === 'over' || level.now === 'near')) return level.now
  const planned =
    entry.category === '房租' ||
    before.presets.some((p) => p.day && p.category === entry.category && p.note === entry.note)
  if (!planned && entry.amount >= 20000) {
    const usual = before.entries
      .filter((e) => e.kind === '支出')
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 60)
      .map((e) => e.amount)
      .sort((a, b) => a - b)
    const middle = usual[usual.length >> 1] ?? 5000
    if (entry.amount >= middle * 6 || (before.budget && entry.amount >= before.budget / 4))
      return 'big'
  }
  return isGift(entry.category) && entry.person ? 'spent' : 'small'
}
