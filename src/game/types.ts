export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export type BusColor = 'red' | 'blue' | 'green' | 'amber' | 'violet';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type GameOutcome = 'none' | 'victory' | 'gridlock';

export interface GridCoord {
  col: number;
  row: number;
}

export interface BusSpec {
  id: string;
  color: BusColor;
  /** Length in grid cells: 2 (Mini 4-seat), 3 (City 6-seat), 4 (Articulated 8-seat) */
  length: 2 | 3 | 4;
  /** Passenger capacity */
  capacity: 4 | 6 | 8;
  /** Top-left cell of the bus on the depot grid */
  col: number;
  row: number;
  /** Heading direction the bus drives when dispatched */
  dir: Direction;
}

export interface TunnelSpec {
  id: string;
  /** Cell where the tunnel portal sits (fixed obstacle) */
  col: number;
  row: number;
  /** Direction buses emerge from the tunnel */
  dir: Direction;
  /** Queued buses waiting inside the tunnel (first element emerges next) */
  queue: Array<{
    id: string;
    color: BusColor;
    length: 2 | 3 | 4;
    capacity: 4 | 6 | 8;
  }>;
}

export interface LevelConfig {
  id: number;
  name: string;
  subtitle: string;
  difficulty: '入门' | '进阶' | '困难' | '大师';
  cols: number;
  rows: number;
  baseBays: number;
  maxBays: number;
  parMoves: number;
  obstacles: GridCoord[];
  buses: BusSpec[];
  tunnels: TunnelSpec[];
  /** Ordered passenger queue (index 0 is at the front turnstile) */
  passengers: BusColor[];
  /** Whether intersection traffic light priority control is highlighted */
  trafficDensity: 'low' | 'medium' | 'high';
}

export interface ParkedBus {
  bayIndex: number;
  busId: string;
  color: BusColor;
  capacity: number;
  boarded: number;
  length: 2 | 3 | 4;
}

export interface PuzzleState {
  levelId: number;
  cols: number;
  rows: number;
  bayCount: number;
  maxBays: number;
  obstacles: GridCoord[];
  /** Active buses still parked inside the depot grid */
  gridBuses: BusSpec[];
  /** Active tunnels with remaining queued buses */
  tunnels: TunnelSpec[];
  /** Buses currently parked at the boarding bays (indexed by bayIndex) */
  bays: Array<ParkedBus | null>;
  /** Remaining waiting passengers (index 0 is front of line) */
  passengers: BusColor[];
  /** Total passengers initially in the level */
  totalPassengers: number;
  /** Number of passengers boarded so far */
  boardedPassengers: number;
  /** Number of bus dispatches performed */
  moves: number;
  /** Buses fully loaded and departed */
  departedBuses: number;
  /** Emergency +1 bay unlocked */
  extraBayUsed: boolean;
  /** Queue reorder helper used */
  shuffleUsed: boolean;
  /** Logical outcome */
  status: 'playing' | 'victory' | 'gridlock';
}

export interface ExitCheckResult {
  canExit: boolean;
  blockerCell?: GridCoord;
  blockerBusId?: string;
  blockerType?: 'bus' | 'obstacle' | 'tunnel';
  pathCells: GridCoord[];
}

export interface DispatchOutcome {
  success: boolean;
  reason?: 'not_found' | 'blocked' | 'no_bay' | 'game_ended';
  exitCheck?: ExitCheckResult;
  dispatchedBus?: BusSpec;
  assignedBay?: number;
  spawnedFromTunnel?: Array<{ tunnelId: string; bus: BusSpec }>;
  boardedCount?: number;
  departedBusIds?: string[];
  nextState: PuzzleState;
}

export interface LevelProgressRecord {
  completed: boolean;
  bestMoves: number;
  stars: number; // 1..3
}

export interface SavedProgress {
  highestUnlockedLevel: number;
  levels: Record<number, LevelProgressRecord>;
  muted: boolean;
  tutorialCompleted: boolean;
  colorblindMode: boolean;
}

export interface ColorTheme {
  id: BusColor;
  label: string;
  routeCode: string;
  symbol: 'circle' | 'triangle' | 'square' | 'diamond' | 'star';
  fill: string;
  roof: string;
  dark: string;
  light: string;
  text: string;
}

export const BUS_THEMES: Record<BusColor, ColorTheme> = {
  red: {
    id: 'red',
    label: '粉线',
    routeCode: '1路',
    symbol: 'circle',
    fill: '#EC3A9F',
    roof: '#FF70C8',
    dark: '#A41767',
    light: '#FCE7F3',
    text: '#FFFFFF',
  },
  blue: {
    id: 'blue',
    label: '蓝线',
    routeCode: '2路',
    symbol: 'triangle',
    fill: '#1E82FA',
    roof: '#52A8FF',
    dark: '#104DA8',
    light: '#DBEAFE',
    text: '#FFFFFF',
  },
  green: {
    id: 'green',
    label: '黄线',
    routeCode: '3路',
    symbol: 'square',
    fill: '#F5BD16',
    roof: '#FFE252',
    dark: '#B67B05',
    light: '#FEF9C3',
    text: '#1E293B',
  },
  amber: {
    id: 'amber',
    label: '橙线',
    routeCode: '4路',
    symbol: 'diamond',
    fill: '#F97316',
    roof: '#FFA548',
    dark: '#B84208',
    light: '#FFEDD5',
    text: '#FFFFFF',
  },
  violet: {
    id: 'violet',
    label: '紫线',
    routeCode: '5路',
    symbol: 'star',
    fill: '#8B3DFF',
    roof: '#B074FF',
    dark: '#5719B8',
    light: '#EDE9FE',
    text: '#FFFFFF',
  },
};
