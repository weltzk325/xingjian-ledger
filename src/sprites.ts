import type { Theme } from './theme'

/**
 * 像素小兽，一个字母一格。body 只写左半边，右半边镜像；其余图层写全，at 是左上角的位置。
 * 造型是自己画的：小龙、小螃蟹、小猫，颜色取自各主题。
 */
export type Face = 'idle' | 'blink' | 'held' | 'doze' | 'happy'
export interface Layer {
  at: [x: number, y: number]
  rows: string[]
}
export interface Sprite {
  /** 字母对应的颜色。 */
  ink: Record<string, string>
  body: string[]
  /** 不对称的部分，画在身后或身前。每个有两帧，来回摆。 */
  back: Layer[][]
  front: Layer[]
  /** 会抖的耳朵，画在头上：平时一帧，抖一下一帧，左右各自动。 */
  ears: { left: Layer[]; right: Layer[] }
  faces: Record<Face, Layer[]>
  /** 压扁时依次抽掉的行，拉长时依次加倍的行。 */
  squash: number[]
  stretch: number[]
  /** 压扁时依次加倍的列（左半边），拉长时依次抽掉的列。 */
  widen: number[]
  narrow: number[]
  /** 趴着探头时露出多少行。 */
  peek: number
}
export const sprites: Record<Theme, Sprite> = {
  gpt: {
    ink: {
      W: '#f4f8ff',
      S: '#d3e1f5',
      B: '#a3bbdd',
      D: '#6d88b3',
      H: '#8ea8cf',
      I: '#c4d6ee',
      L: '#fff1d2',
      N: '#24344f',
      V: '#8d9ff0',
      G: '#ffdf9a',
      P: '#f5b9c9',
      C: '#6fc6ff',
      Q: '#c8ecff',
      M: '#c0607c',
    },
    body: [
      '............',
      '............',
      '............',
      '.......SSSSS',
      '.....SSWWWWW',
      '....SWWWWWWW',
      '...SWWWWWWWW',
      '...SWWWWWWWW',
      '...SWWWWWWWW',
      '...SWWWWWWWW',
      '...SWWWWWWWW',
      '...SSWWWWWWW',
      '....SSWWWWWW',
      '.....BSSSSSS',
      '....SSWLLLLL',
      '...SSWWLLLLL',
      '...SSSWWLLLL',
      '...SSWWWLLLL',
      '...SSWWWWLLL',
      '...BSSSWWWWW',
      '..BSSSSBBBBB',
      '..BSWSWB....',
    ],
    back: [
      [
        { at: [0, 13], rows: ['D..', 'DD.', 'HDD', '.HD', '..H'] },
        {
          at: [20, 11],
          rows: ['..G.', '.GGG', '..G.', '..S.', '.SS.', 'SSB.', 'SSB.', 'SB..', 'B...'],
        },
      ],
      [
        { at: [0, 12], rows: ['DD.', 'HDD', '.HD', '..D', '..H'] },
        {
          at: [20, 11],
          rows: ['....', '..G.', '.GGG', '..GS', '..SS', '.SSB', 'SSB.', 'SB..', 'B...'],
        },
      ],
    ],
    front: [
      { at: [5, 0], rows: ['H.....', 'HI....', 'HII...', '.HII..', '..H...'] },
      { at: [13, 0], rows: ['.....H', '....IH', '...IIH', '..IIH.', '...H..'] },
      { at: [8, 16], rows: ['SS....SS', 'BS....SB'] },
    ],
    ears: {
      left: [
        { at: [0, 6], rows: ['B...', 'BPS.', '.BPS', '..BS'] },
        { at: [0, 5], rows: ['.B..', '.BPS', '.BPS', '..BS'] },
      ],
      right: [
        { at: [20, 6], rows: ['...B', '.SPB', 'SPB.', 'SB..'] },
        { at: [20, 5], rows: ['..B.', 'SPB.', 'SPB.', 'SB..'] },
      ],
    },
    faces: {
      idle: [
        { at: [6, 7], rows: ['NNNN....NNNN', '.VWN....NWV.', '.VVN....NVV.'] },
        { at: [5, 10], rows: ['PP..........PP'] },
        { at: [11, 11], rows: ['MMM', '..C', '..Q'] },
      ],
      blink: [
        { at: [6, 8], rows: ['NNNN....NNNN'] },
        { at: [5, 10], rows: ['PP..........PP'] },
        { at: [11, 11], rows: ['MMM', '..C', '..Q'] },
      ],
      held: [
        { at: [6, 6], rows: ['NNNN....NNNN', '.VWN....NWV.', '.VVN....NVV.', '.NN......NN.'] },
        { at: [5, 10], rows: ['PP..........PP'] },
        { at: [11, 10], rows: ['NN', 'NN', '.C'] },
      ],
      doze: [
        { at: [6, 8], rows: ['N..N....N..N', '.NN......NN.'] },
        { at: [5, 10], rows: ['PP..........PP'] },
        { at: [11, 11], rows: ['NN.', '.C.', '.C.', '.CC', '.QC'] },
      ],
      happy: [
        { at: [6, 7], rows: ['.NN......NN.', 'N..N....N..N'] },
        { at: [5, 10], rows: ['PPP........PPP'] },
        { at: [10, 10], rows: ['M..M', '.MM.'] },
      ],
    },
    squash: [17, 15, 5, 18, 12, 16],
    stretch: [16, 15, 17, 5, 18],
    widen: [6, 9, 4, 10],
    narrow: [10, 5, 4],
    peek: 12,
  },
  claude: {
    ink: {
      O: '#f0874a',
      R: '#c95f2e',
      L: '#ffb27a',
      E: '#fbe6cc',
      N: '#4a2413',
      A: '#ffc34d',
      P: '#ff7a5c',
      F: '#ffb02e',
      Y: '#fff0b8',
      K: '#4a3428',
      W: '#fffaf0',
      M: '#8f3a1c',
    },
    body: [
      '............',
      '............',
      '............',
      '............',
      '............',
      '.......LLLLL',
      '.....LLOOOOO',
      '....LOOOOOOO',
      '...LOOOOOOOO',
      '...OOOOOOOOO',
      '...OOOOOOOOO',
      '...OOOOOOOOO',
      '...OOOOOOOOO',
      '...OOOOOOOOO',
      '...ROOOEEEEE',
      '....ROEEEEEE',
      '....RROEEEEE',
      '.....RRREEEE',
      '...R..RRRRRR',
      '..RR.RR.....',
      '..R..R......',
    ],
    back: [
      [
        { at: [1, 15], rows: ['.RR', 'RR.', 'R..'] },
        { at: [20, 15], rows: ['RR.', '.RR', '..R'] },
      ],
      [
        { at: [1, 14], rows: ['.RR', 'RR.', 'R..'] },
        { at: [20, 16], rows: ['RR.', '.RR', '..R'] },
      ],
    ],
    front: [
      { at: [4, 2], rows: ['FF.FF', 'FFFFF', '.FYF.', 'FFFFF', 'FF.FF'] },
      { at: [3, 7], rows: ['KK'] },
    ],
    ears: {
      left: [
        {
          at: [-1, 8],
          rows: ['.LL.LL', '.LO.OL', '.OOOOO', '.ROOOO', '..ROOR', '...RR.', '....R.'],
        },
        {
          at: [-1, 3],
          rows: [
            '.L...L',
            '.LO.OL',
            '.OO.OO',
            '.ROOOO',
            '..ROR.',
            '...RR.',
            '....R.',
            '....R.',
            '....R.',
            '....RR',
          ],
        },
      ],
      right: [
        { at: [19, 8], rows: ['LL.LL', 'LO.OL', 'OOOOO', 'OOOOR', 'ROOR.', '.RR..', '.R...'] },
        {
          at: [19, 3],
          rows: [
            'L...L',
            'LO.OL',
            'OO.OO',
            'OOOOR',
            '.ROR.',
            '.RR..',
            '.R...',
            '.R...',
            '.R...',
            'RR...',
          ],
        },
      ],
    },
    faces: {
      idle: [
        { at: [7, 8], rows: ['NNN....NNN', 'NWN....NWN', 'NNA....ANN', 'NAA....AAN'] },
        { at: [5, 12], rows: ['PP..........PP'] },
        { at: [11, 12], rows: ['MM'] },
      ],
      blink: [
        { at: [7, 10], rows: ['NNN....NNN'] },
        { at: [5, 12], rows: ['PP..........PP'] },
        { at: [11, 12], rows: ['MM'] },
      ],
      held: [
        {
          at: [7, 7],
          rows: ['NNN....NNN', 'NWN....NWN', 'NWN....NWN', 'NNN....NNN', '.N......N.'],
        },
        { at: [5, 11], rows: ['PP..........PP', 'PPP........PPP'] },
        { at: [10, 12], rows: ['M.M.', '.M.M'] },
      ],
      doze: [
        { at: [7, 10], rows: ['N.N....N.N', '.N......N.'] },
        { at: [5, 12], rows: ['PP..........PP'] },
        { at: [11, 13], rows: ['MM'] },
      ],
      happy: [
        { at: [7, 9], rows: ['.N......N.', 'N.N....N.N'] },
        { at: [5, 11], rows: ['PPP........PPP', 'PPP........PPP'] },
        { at: [10, 12], rows: ['M..M', '.MM.'] },
      ],
    },
    squash: [15, 13, 16, 6, 12, 9],
    stretch: [15, 13, 16, 6, 12],
    widen: [6, 10, 5, 9],
    narrow: [10, 5, 6],
    peek: 11,
  },
  gemini: {
    ink: {
      U: '#a592f4',
      T: '#8270dc',
      Z: '#c9bbff',
      W: '#f6f0ff',
      P: '#ff9ecb',
      K: '#ffb8d8',
      N: '#2b1d56',
      X: '#ec4fa8',
      A: '#ffb52e',
      C: '#8fe6ff',
      G: '#fff3c4',
      M: '#7a2f6b',
      R: '#ff7ca3',
    },
    body: [
      '............',
      '............',
      '............',
      '............',
      '.......ZZZZZ',
      '.....ZZUUUUU',
      '....ZUUUUUUU',
      '...ZUUUUUUUU',
      '...UUUUUUUUU',
      '...UUUUUUUUU',
      '...UUUUUUUUU',
      '...UUUUUUUUU',
      '...TUUUUUUUU',
      '....TTUUUUUU',
      '.....TTUUUUU',
      '....UUUUWWWW',
      '...UUUUWWWWW',
      '...UUUUWWWWW',
      '...TUUUWWWWW',
      '...TTUUUWWWW',
      '..WWWUTWWWTT',
      '..WWWT.WWWT.',
    ],
    back: [
      [
        {
          at: [20, 10],
          rows: [
            '.PP.',
            'PKKP',
            'PKP.',
            'ZU..',
            'UU..',
            'UT..',
            'UUT.',
            '.UUT',
            '.UUT',
            '.UT.',
            'UT..',
          ],
        },
      ],
      [
        {
          at: [20, 11],
          rows: ['..PP', '.PKK', '.PKP', '.ZU.', '.UT.', 'UU..', 'UT..', 'UUT.', '.UT.', 'UT..'],
        },
      ],
    ],
    front: [{ at: [16, 3], rows: ['..C..', '.CGC.', 'CGGGC', '.CGC.', '..C..'] }],
    ears: {
      left: [
        {
          at: [3, 0],
          rows: ['Z......', 'ZZ.....', 'ZPZ....', 'ZPPZ...', 'UPPPUZ.', 'UUPUUU.', 'UUUU...'],
        },
        {
          at: [1, 1],
          rows: ['Z.......', 'ZZZ.....', '.ZPPZ...', '.UPPPU..', '..UPPUUZ', '..UUUUUU'],
        },
      ],
      right: [
        {
          at: [14, 0],
          rows: ['......Z', '.....ZZ', '....ZPZ', '...ZPPZ', '.ZUPPPU', '.UUUPUU', '...UUUU'],
        },
        {
          at: [15, 1],
          rows: ['.......Z', '.....ZZZ', '...ZPPZ.', '..UPPPU.', 'ZUUPPU..', 'UUUUUU..'],
        },
      ],
    },
    // 只点一个鼻子，不画嘴：这么小的格子里，嘴会糊成一排牙
    faces: {
      idle: [
        { at: [6, 7], rows: ['.NNN....NNN.', 'NWXX....WAAN', 'NXXX....AAAN', '.XXX....AAA.'] },
        { at: [4, 12], rows: ['PP............PP'] },
        { at: [11, 11], rows: ['RR'] },
      ],
      blink: [
        { at: [6, 9], rows: ['NNNN....NNNN'] },
        { at: [4, 12], rows: ['PP............PP'] },
        { at: [11, 11], rows: ['RR'] },
      ],
      held: [
        {
          at: [6, 6],
          rows: ['.NNN....NNN.', 'NWWX....WWAN', 'NWXX....WAAN', 'NXXX....AAAN', '.NNN....NNN.'],
        },
        { at: [4, 12], rows: ['PP............PP'] },
        { at: [11, 12], rows: ['MM', 'MM'] },
      ],
      doze: [
        { at: [6, 9], rows: ['N..N....N..N', '.NN......NN.'] },
        { at: [4, 12], rows: ['PP............PP'] },
        { at: [11, 11], rows: ['RR'] },
      ],
      happy: [
        { at: [6, 8], rows: ['.NN......NN.', 'N..N....N..N'] },
        { at: [4, 11], rows: ['PP............PP', 'PPP..........PPP'] },
        { at: [11, 11], rows: ['RR'] },
      ],
    },
    squash: [17, 16, 6, 18, 13, 15],
    stretch: [17, 16, 18, 6, 15],
    widen: [6, 9, 4, 10],
    narrow: [10, 5, 4],
    peek: 12,
  },
}
