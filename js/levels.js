/*
 * 坦克大战 · 关卡数据
 * 地图为 15 × 15 的字符网格：
 *   .  空地      B  砖墙（可被击毁）    S  钢板（满级火力可击穿）
 *   W  河流      T  树林（可穿行、可隐蔽） I  冰面（会滑行）
 * 基地固定在底部中央（第 7 列、第 14 行），四周的砖墙由游戏代码自动生成。
 */
(function (global) {
  'use strict';

  const LEVELS = [
    {
      name: '初次交锋',
      count: 16,
      maxActive: 4,
      speedMul: 1.0,
      spawnInterval: 2.1,
      calm: 2,
      weights: { normal: 75, fast: 15, power: 10, armor: 0 },
      map: [
        '...............',
        '..BBB.....BBB..',
        '..B.B.....B.B..',
        '..B.B.....B.B..',
        '...............',
        '.BBBB.SSS.BBBB.',
        '...............',
        '..BBB.....BBB..',
        '..B.B.....B.B..',
        '..B.B.....B.B..',
        '...............',
        '....BB...BB....',
        '...............',
        '...............',
        '...............'
      ]
    },
    {
      name: '湖畔防线',
      count: 18,
      maxActive: 4,
      speedMul: 1.03,
      spawnInterval: 2.0,
      calm: 1,
      weights: { normal: 55, fast: 20, power: 15, armor: 10 },
      map: [
        '...............',
        '..BBB.....BBB..',
        '..B.B.....B.B..',
        '..B.B..W..B.B..',
        '....B..W..B....',
        '.BBBB..W..BBBB.',
        '.......W.......',
        '.BBBB..W..BBBB.',
        '....B..W..B....',
        '..B.B..W..B.B..',
        '..B.B.....B.B..',
        '..BBB.....BBB..',
        '...............',
        '...............',
        '...............'
      ]
    },
    {
      name: '林间伏击',
      count: 18,
      maxActive: 5,
      speedMul: 1.06,
      spawnInterval: 1.9,
      calm: 0,
      weights: { normal: 42, fast: 23, power: 20, armor: 15 },
      map: [
        '...............',
        '.TTT.TTTTT.TTT.',
        '.TBT.T...T.TBT.',
        '.TTT.T.S.T.TTT.',
        '.....T...T.....',
        '.BBBBB...BBBBB.',
        '.....T.T.T.....',
        '.TTT.T...T.TTT.',
        '.TBT.T.S.T.TBT.',
        '.TTT.TTTTT.TTT.',
        '...............',
        '..BB.......BB..',
        '...............',
        '...............',
        '...............'
      ]
    },
    {
      name: '冰原钢阵',
      count: 20,
      maxActive: 5,
      speedMul: 1.09,
      spawnInterval: 1.8,
      calm: 0,
      weights: { normal: 30, fast: 25, power: 22, armor: 23 },
      map: [
        '...............',
        '..SS.......SS..',
        '..S.BBBBBBB.S..',
        '....B.....B....',
        '.III.BBBBB.III.',
        '.I..I.....I..I.',
        '.III.SSSSS.III.',
        '.I..I.....I..I.',
        '.III.BBBBB.III.',
        '....B.....B....',
        '..S.BBBBBBB.S..',
        '..SS.......SS..',
        '...............',
        '...............',
        '...............'
      ]
    },
    {
      name: '最终堡垒',
      count: 24,
      maxActive: 6,
      speedMul: 1.12,
      spawnInterval: 1.65,
      calm: 0,
      weights: { normal: 20, fast: 25, power: 25, armor: 30 },
      map: [
        '...............',
        '.SB.BBBBBBB.BS.',
        '.SB.B.....B.BS.',
        '....B.WWW.B....',
        '.TT...W.W...TT.',
        '.TT.B.W.W.B.TT.',
        '....B.W.W.B....',
        '.SS.B.WWW.B.SS.',
        '....B.....B....',
        '.SB.BBBBBBB.BS.',
        '.SB.........BS.',
        '....BB...BB....',
        '...............',
        '...............',
        '...............'
      ]
    }
  ];

  global.TANK_LEVELS = LEVELS;
})(window);
