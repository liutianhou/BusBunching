import { BusColor, LevelConfig } from './types';

function repeat(color: BusColor, count: number): BusColor[] {
  return Array.from({ length: count }, () => color);
}

function buildQueue(groups: Array<[BusColor, number]>): BusColor[] {
  const out: BusColor[] = [];
  for (const [color, count] of groups) {
    out.push(...repeat(color, count));
  }
  return out;
}

export const LEVELS: LevelConfig[] = [
  // =========================================================================
  // LEVEL 1: Morning Dispatch (4x4, 3 colors, teaches directional blocking)
  // =========================================================================
  {
    id: 1,
    name: '晨间首发站',
    subtitle: '理顺出口顺序，让匹配线路的公交进站接驳',
    difficulty: '入门',
    cols: 4,
    rows: 4,
    baseBays: 4,
    maxBays: 5,
    parMoves: 5,
    trafficDensity: 'low',
    obstacles: [],
    tunnels: [],
    buses: [
      { id: 'b1', color: 'red', length: 2, capacity: 4, col: 0, row: 0, dir: 'RIGHT' },
      { id: 'b2', color: 'blue', length: 2, capacity: 4, col: 2, row: 0, dir: 'DOWN' },
      { id: 'b3', color: 'green', length: 2, capacity: 4, col: 0, row: 1, dir: 'DOWN' },
      { id: 'b4', color: 'red', length: 2, capacity: 4, col: 1, row: 2, dir: 'RIGHT' },
      { id: 'b5', color: 'blue', length: 2, capacity: 4, col: 0, row: 3, dir: 'LEFT' },
    ],
    // Capacities: red=8, blue=8, green=4
    passengers: buildQueue([
      ['blue', 4],
      ['red', 4],
      ['green', 4],
      ['red', 4],
      ['blue', 4],
    ]),
  },

  // =========================================================================
  // LEVEL 2: Crossroads Jam (5x5, 4 colors, interlocked crossing buses)
  // =========================================================================
  {
    id: 2,
    name: '十字交错口',
    subtitle: '先释放外围车辆，打通被锁死的主干道公交',
    difficulty: '入门',
    cols: 5,
    rows: 5,
    baseBays: 4,
    maxBays: 5,
    parMoves: 7,
    trafficDensity: 'low',
    obstacles: [],
    tunnels: [],
    buses: [
      { id: 'b1', color: 'blue', length: 2, capacity: 4, col: 0, row: 0, dir: 'RIGHT' },
      { id: 'b2', color: 'red', length: 3, capacity: 6, col: 2, row: 0, dir: 'DOWN' },
      { id: 'b3', color: 'green', length: 2, capacity: 4, col: 3, row: 0, dir: 'RIGHT' },
      { id: 'b4', color: 'amber', length: 2, capacity: 4, col: 0, row: 1, dir: 'DOWN' },
      { id: 'b5', color: 'green', length: 2, capacity: 4, col: 3, row: 2, dir: 'DOWN' },
      { id: 'b6', color: 'blue', length: 3, capacity: 6, col: 0, row: 3, dir: 'RIGHT' },
      { id: 'b7', color: 'amber', length: 2, capacity: 4, col: 1, row: 4, dir: 'LEFT' },
    ],
    // Capacities: red=6, blue=10, green=8, amber=8
    passengers: buildQueue([
      ['green', 4],
      ['blue', 4],
      ['red', 6],
      ['amber', 4],
      ['green', 4],
      ['blue', 6],
      ['amber', 4],
    ]),
  },

  // =========================================================================
  // LEVEL 3: Central Rotary (5x5, 4 colors, central construction roadworks)
  // =========================================================================
  {
    id: 3,
    name: '中心施工环岛',
    subtitle: '中央隔离桩阻挡直线，规划顺时针剥离路径',
    difficulty: '入门',
    cols: 5,
    rows: 5,
    baseBays: 4,
    maxBays: 5,
    parMoves: 8,
    trafficDensity: 'medium',
    obstacles: [{ col: 2, row: 2 }],
    tunnels: [],
    buses: [
      { id: 'b1', color: 'red', length: 2, capacity: 4, col: 0, row: 0, dir: 'RIGHT' },
      { id: 'b2', color: 'amber', length: 2, capacity: 4, col: 3, row: 0, dir: 'DOWN' },
      { id: 'b3', color: 'blue', length: 2, capacity: 4, col: 0, row: 1, dir: 'DOWN' },
      { id: 'b4', color: 'green', length: 2, capacity: 4, col: 1, row: 1, dir: 'UP' },
      { id: 'b5', color: 'blue', length: 2, capacity: 4, col: 4, row: 1, dir: 'UP' },
      { id: 'b6', color: 'red', length: 2, capacity: 4, col: 3, row: 3, dir: 'RIGHT' },
      { id: 'b7', color: 'green', length: 2, capacity: 4, col: 0, row: 4, dir: 'LEFT' },
      { id: 'b8', color: 'amber', length: 2, capacity: 4, col: 2, row: 4, dir: 'RIGHT' },
    ],
    // Capacities: red=8, blue=8, green=8, amber=8
    passengers: buildQueue([
      ['blue', 4],
      ['red', 4],
      ['green', 4],
      ['amber', 4],
      ['red', 4],
      ['blue', 4],
      ['green', 4],
      ['amber', 4],
    ]),
  },

  // =========================================================================
  // LEVEL 4: Tight Bays (5x5, 4 colors, tight ordering around 4 bays)
  // =========================================================================
  {
    id: 4,
    name: '泊位紧缩考验',
    subtitle: '站台仅有4个泊位，避免提前放行无关颜色造成瘫痪',
    difficulty: '进阶',
    cols: 5,
    rows: 5,
    baseBays: 4,
    maxBays: 5,
    parMoves: 9,
    trafficDensity: 'medium',
    obstacles: [
      { col: 0, row: 2 },
      { col: 4, row: 2 },
    ],
    tunnels: [],
    buses: [
      { id: 'b1', color: 'green', length: 2, capacity: 4, col: 0, row: 0, dir: 'RIGHT' },
      { id: 'b2', color: 'red', length: 2, capacity: 4, col: 2, row: 0, dir: 'RIGHT' },
      { id: 'b3', color: 'blue', length: 2, capacity: 4, col: 4, row: 0, dir: 'UP' },
      { id: 'b4', color: 'amber', length: 3, capacity: 6, col: 1, row: 1, dir: 'RIGHT' },
      { id: 'b5', color: 'red', length: 2, capacity: 4, col: 1, row: 2, dir: 'DOWN' },
      { id: 'b6', color: 'blue', length: 2, capacity: 4, col: 2, row: 2, dir: 'DOWN' },
      { id: 'b7', color: 'green', length: 2, capacity: 4, col: 3, row: 2, dir: 'DOWN' },
      { id: 'b8', color: 'amber', length: 2, capacity: 4, col: 0, row: 4, dir: 'LEFT' },
      { id: 'b9', color: 'red', length: 2, capacity: 4, col: 3, row: 4, dir: 'RIGHT' },
    ],
    // Capacities: red=12, blue=8, green=8, amber=10
    passengers: buildQueue([
      ['blue', 4],
      ['red', 4],
      ['green', 4],
      ['amber', 6],
      ['red', 4],
      ['blue', 4],
      ['amber', 4],
      ['green', 4],
      ['red', 4],
    ]),
  },

  // =========================================================================
  // LEVEL 5: Two-Way Squeeze (6x6, 4 colors, mixed 4-seat & 6-seat buses)
  // =========================================================================
  {
    id: 5,
    name: '双向错车调度',
    subtitle: '长短车型交错停放，预判两步后的通道释放',
    difficulty: '进阶',
    cols: 6,
    rows: 6,
    baseBays: 4,
    maxBays: 5,
    parMoves: 10,
    trafficDensity: 'medium',
    obstacles: [
      { col: 2, row: 2 },
      { col: 3, row: 3 },
    ],
    tunnels: [],
    buses: [
      { id: 'b1', color: 'red', length: 3, capacity: 6, col: 0, row: 0, dir: 'RIGHT' },
      { id: 'b2', color: 'blue', length: 2, capacity: 4, col: 3, row: 0, dir: 'RIGHT' },
      { id: 'b3', color: 'green', length: 2, capacity: 4, col: 5, row: 0, dir: 'UP' },
      { id: 'b4', color: 'amber', length: 2, capacity: 4, col: 0, row: 1, dir: 'LEFT' },
      { id: 'b5', color: 'green', length: 2, capacity: 4, col: 3, row: 1, dir: 'RIGHT' },
      { id: 'b6', color: 'blue', length: 3, capacity: 6, col: 0, row: 2, dir: 'DOWN' },
      { id: 'b7', color: 'red', length: 2, capacity: 4, col: 4, row: 2, dir: 'DOWN' },
      { id: 'b8', color: 'amber', length: 3, capacity: 6, col: 5, row: 2, dir: 'DOWN' },
      { id: 'b9', color: 'green', length: 3, capacity: 6, col: 1, row: 4, dir: 'RIGHT' },
      { id: 'b10', color: 'red', length: 2, capacity: 4, col: 1, row: 5, dir: 'LEFT' },
    ],
    // Capacities: red=14, blue=10, green=14, amber=10
    passengers: buildQueue([
      ['green', 4],
      ['blue', 4],
      ['red', 6],
      ['amber', 4],
      ['green', 4],
      ['amber', 6],
      ['red', 4],
      ['green', 6],
      ['blue', 6],
      ['red', 4],
    ]),
  },

  // =========================================================================
  // LEVEL 6: Depot Tunnel (6x6, 4 colors, introduces underground tunnel spawner)
  // =========================================================================
  {
    id: 6,
    name: '地下车库通道',
    subtitle: '隧道出口会持续补充新车辆，腾出前方车道触发出库',
    difficulty: '进阶',
    cols: 6,
    rows: 6,
    baseBays: 4,
    maxBays: 5,
    parMoves: 11,
    trafficDensity: 'medium',
    obstacles: [{ col: 5, row: 3 }],
    tunnels: [
      {
        id: 't1',
        col: 0,
        row: 2,
        dir: 'RIGHT',
        queue: [
          { id: 'tb1', color: 'amber', length: 2, capacity: 4 },
          { id: 'tb2', color: 'red', length: 2, capacity: 4 },
        ],
      },
    ],
    buses: [
      { id: 'b1', color: 'blue', length: 2, capacity: 4, col: 0, row: 0, dir: 'RIGHT' },
      { id: 'b2', color: 'red', length: 2, capacity: 4, col: 2, row: 0, dir: 'RIGHT' },
      { id: 'b3', color: 'green', length: 2, capacity: 4, col: 4, row: 0, dir: 'RIGHT' },
      { id: 'b4', color: 'red', length: 2, capacity: 4, col: 0, row: 1, dir: 'LEFT' },
      { id: 'b5', color: 'blue', length: 2, capacity: 4, col: 3, row: 1, dir: 'DOWN' },
      { id: 'b6', color: 'green', length: 2, capacity: 4, col: 1, row: 2, dir: 'RIGHT' },
      { id: 'b7', color: 'amber', length: 2, capacity: 4, col: 4, row: 2, dir: 'DOWN' },
      { id: 'b8', color: 'blue', length: 3, capacity: 6, col: 0, row: 4, dir: 'RIGHT' },
      { id: 'b9', color: 'green', length: 2, capacity: 4, col: 1, row: 5, dir: 'LEFT' },
    ],
    passengers: buildQueue([
      ['green', 4],
      ['red', 4],
      ['blue', 4],
      ['amber', 4],
      ['blue', 4],
      ['green', 4],
      ['amber', 4],
      ['red', 4],
      ['red', 4],
      ['blue', 6],
      ['green', 4],
    ]),
  },

  // =========================================================================
  // LEVEL 7: Rush Hour Tidal (6x6, 5 colors, Violet line joins!)
  // =========================================================================
  {
    id: 7,
    name: '早高峰潮汐线',
    subtitle: '5条城市线路并发，精准分配泊位消化紫色快线',
    difficulty: '困难',
    cols: 6,
    rows: 6,
    baseBays: 4,
    maxBays: 5,
    parMoves: 12,
    trafficDensity: 'high',
    obstacles: [
      { col: 2, row: 1 },
      { col: 3, row: 4 },
    ],
    tunnels: [],
    buses: [
      { id: 'b1', color: 'violet', length: 2, capacity: 4, col: 0, row: 0, dir: 'RIGHT' },
      { id: 'b2', color: 'red', length: 2, capacity: 4, col: 2, row: 0, dir: 'RIGHT' },
      { id: 'b3', color: 'blue', length: 2, capacity: 4, col: 4, row: 0, dir: 'RIGHT' },
      { id: 'b4', color: 'green', length: 2, capacity: 4, col: 0, row: 1, dir: 'DOWN' },
      { id: 'b5', color: 'amber', length: 2, capacity: 4, col: 3, row: 1, dir: 'RIGHT' },
      { id: 'b6', color: 'violet', length: 2, capacity: 4, col: 5, row: 1, dir: 'DOWN' },
      { id: 'b7', color: 'blue', length: 2, capacity: 4, col: 1, row: 2, dir: 'RIGHT' },
      { id: 'b8', color: 'red', length: 2, capacity: 4, col: 3, row: 2, dir: 'UP' },
      { id: 'b9', color: 'green', length: 2, capacity: 4, col: 0, row: 3, dir: 'LEFT' },
      { id: 'b10', color: 'amber', length: 2, capacity: 4, col: 2, row: 3, dir: 'DOWN' },
      { id: 'b11', color: 'violet', length: 3, capacity: 6, col: 4, row: 3, dir: 'DOWN' },
      { id: 'b12', color: 'red', length: 3, capacity: 6, col: 0, row: 5, dir: 'LEFT' },
    ],
    // Capacities: red=14, blue=8, green=8, amber=8, violet=14
    passengers: buildQueue([
      ['blue', 4],
      ['red', 4],
      ['violet', 4],
      ['amber', 4],
      ['violet', 4],
      ['green', 4],
      ['blue', 4],
      ['red', 4],
      ['green', 4],
      ['violet', 6],
      ['amber', 4],
      ['red', 6],
    ]),
  },

  // =========================================================================
  // LEVEL 8: Hub Labyrinth (6x6, 5 colors, 8-seat Articulated Buses!)
  // =========================================================================
  {
    id: 8,
    name: '双节铰接枢纽',
    subtitle: '超长8座铰接公交锁住中轴，需先清扫周边支线',
    difficulty: '困难',
    cols: 6,
    rows: 6,
    baseBays: 4,
    maxBays: 5,
    parMoves: 11,
    trafficDensity: 'high',
    obstacles: [
      { col: 0, row: 3 },
      { col: 5, row: 2 },
    ],
    tunnels: [],
    buses: [
      { id: 'b1', color: 'blue', length: 4, capacity: 8, col: 0, row: 0, dir: 'RIGHT' },
      { id: 'b2', color: 'red', length: 2, capacity: 4, col: 4, row: 0, dir: 'RIGHT' },
      { id: 'b3', color: 'green', length: 2, capacity: 4, col: 0, row: 1, dir: 'LEFT' },
      { id: 'b4', color: 'amber', length: 2, capacity: 4, col: 2, row: 1, dir: 'RIGHT' },
      { id: 'b5', color: 'violet', length: 2, capacity: 4, col: 4, row: 1, dir: 'RIGHT' },
      { id: 'b6', color: 'red', length: 4, capacity: 8, col: 1, row: 2, dir: 'LEFT' },
      { id: 'b7', color: 'green', length: 2, capacity: 4, col: 1, row: 3, dir: 'DOWN' },
      { id: 'b8', color: 'violet', length: 2, capacity: 4, col: 2, row: 3, dir: 'RIGHT' },
      { id: 'b9', color: 'amber', length: 2, capacity: 4, col: 4, row: 3, dir: 'DOWN' },
      { id: 'b10', color: 'blue', length: 2, capacity: 4, col: 2, row: 4, dir: 'DOWN' },
      { id: 'b11', color: 'green', length: 2, capacity: 4, col: 4, row: 5, dir: 'RIGHT' },
    ],
    // Capacities: red=12, blue=12, green=12, amber=8, violet=8
    passengers: buildQueue([
      ['red', 4],
      ['blue', 8],
      ['violet', 4],
      ['amber', 4],
      ['green', 4],
      ['red', 8],
      ['green', 4],
      ['violet', 4],
      ['blue', 4],
      ['green', 4],
      ['amber', 4],
    ]),
  },

  // =========================================================================
  // LEVEL 9: Multi-Tier Dispatch (7x6, 5 colors, dual tunnels + barriers)
  // =========================================================================
  {
    id: 9,
    name: '双隧道立体枢纽',
    subtitle: '东西双隧道接力发车，精准控制进站节奏',
    difficulty: '大师',
    cols: 7,
    rows: 6,
    baseBays: 4,
    maxBays: 5,
    parMoves: 14,
    trafficDensity: 'high',
    obstacles: [
      { col: 3, row: 2 },
      { col: 3, row: 3 },
    ],
    tunnels: [
      {
        id: 't1',
        col: 0,
        row: 1,
        dir: 'RIGHT',
        queue: [
          { id: 't1b1', color: 'violet', length: 2, capacity: 4 },
          { id: 't1b2', color: 'blue', length: 2, capacity: 4 },
        ],
      },
      {
        id: 't2',
        col: 6,
        row: 4,
        dir: 'LEFT',
        queue: [
          { id: 't2b1', color: 'amber', length: 2, capacity: 4 },
        ],
      },
    ],
    buses: [
      { id: 'b1', color: 'red', length: 3, capacity: 6, col: 0, row: 0, dir: 'RIGHT' },
      { id: 'b2', color: 'green', length: 2, capacity: 4, col: 3, row: 0, dir: 'RIGHT' },
      { id: 'b3', color: 'blue', length: 2, capacity: 4, col: 5, row: 0, dir: 'RIGHT' },
      { id: 'b4', color: 'amber', length: 2, capacity: 4, col: 1, row: 1, dir: 'RIGHT' },
      { id: 'b5', color: 'violet', length: 2, capacity: 4, col: 4, row: 1, dir: 'RIGHT' },
      { id: 'b6', color: 'blue', length: 2, capacity: 4, col: 0, row: 2, dir: 'DOWN' },
      { id: 'b7', color: 'red', length: 2, capacity: 4, col: 1, row: 2, dir: 'DOWN' },
      { id: 'b8', color: 'green', length: 2, capacity: 4, col: 5, row: 2, dir: 'RIGHT' },
      { id: 'b9', color: 'amber', length: 2, capacity: 4, col: 4, row: 4, dir: 'LEFT' },
      { id: 'b10', color: 'red', length: 3, capacity: 6, col: 0, row: 5, dir: 'LEFT' },
      { id: 'b11', color: 'green', length: 3, capacity: 6, col: 3, row: 5, dir: 'RIGHT' },
    ],
    // Capacities: red=16, blue=12, green=14, amber=12, violet=8
    passengers: buildQueue([
      ['blue', 4],
      ['green', 4],
      ['red', 6],
      ['violet', 4],
      ['amber', 4],
      ['green', 4],
      ['violet', 4],
      ['amber', 4],
      ['blue', 4],
      ['red', 6],
      ['amber', 4],
      ['green', 6],
      ['blue', 4],
      ['red', 4],
    ]),
  },

  // =========================================================================
  // LEVEL 10: Grand Gridlock Finale (7x7, 5 colors, articulated + dual tunnels)
  // =========================================================================
  {
    id: 10,
    name: '终极早高峰',
    subtitle: '全城核心枢纽高负荷运行，综合运用逻辑调度突围',
    difficulty: '大师',
    cols: 7,
    rows: 7,
    baseBays: 4,
    maxBays: 5,
    parMoves: 15,
    trafficDensity: 'high',
    obstacles: [
      { col: 3, row: 3 },
      { col: 0, row: 6 },
    ],
    tunnels: [
      {
        id: 't1',
        col: 0,
        row: 2,
        dir: 'RIGHT',
        queue: [{ id: 't10a', color: 'green', length: 2, capacity: 4 }],
      },
      {
        id: 't2',
        col: 6,
        row: 4,
        dir: 'LEFT',
        queue: [{ id: 't10b', color: 'violet', length: 2, capacity: 4 }],
      },
    ],
    buses: [
      { id: 'b1', color: 'red', length: 3, capacity: 6, col: 0, row: 0, dir: 'RIGHT' },
      { id: 'b2', color: 'blue', length: 3, capacity: 6, col: 3, row: 0, dir: 'RIGHT' },
      { id: 'b3', color: 'amber', length: 2, capacity: 4, col: 0, row: 1, dir: 'LEFT' },
      { id: 'b4', color: 'violet', length: 4, capacity: 8, col: 2, row: 1, dir: 'RIGHT' },
      { id: 'b5', color: 'green', length: 2, capacity: 4, col: 1, row: 2, dir: 'RIGHT' },
      { id: 'b6', color: 'red', length: 2, capacity: 4, col: 4, row: 2, dir: 'RIGHT' },
      { id: 'b7', color: 'blue', length: 2, capacity: 4, col: 0, row: 3, dir: 'LEFT' },
      { id: 'b8', color: 'amber', length: 2, capacity: 4, col: 2, row: 3, dir: 'UP' },
      { id: 'b9', color: 'red', length: 2, capacity: 4, col: 6, row: 2, dir: 'UP' },
      { id: 'b10', color: 'blue', length: 2, capacity: 4, col: 0, row: 4, dir: 'LEFT' },
      { id: 'b11', color: 'amber', length: 2, capacity: 4, col: 4, row: 4, dir: 'LEFT' },
      { id: 'b12', color: 'green', length: 3, capacity: 6, col: 1, row: 5, dir: 'RIGHT' },
      { id: 'b13', color: 'violet', length: 4, capacity: 8, col: 1, row: 6, dir: 'RIGHT' },
    ],
    passengers: buildQueue([
      ['amber', 4],
      ['violet', 8],
      ['blue', 6],
      ['red', 6],
      ['red', 4],
      ['green', 4],
      ['green', 4],
      ['blue', 4],
      ['amber', 4],
      ['amber', 4],
      ['violet', 4],
      ['red', 4],
      ['blue', 4],
      ['green', 6],
      ['violet', 8],
    ]),
  },
];
