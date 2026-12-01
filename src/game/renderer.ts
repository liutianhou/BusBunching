import { canBusExit } from './logic';
import {
  BUS_THEMES,
  BusColor,
  BusSpec,
  Direction,
  GamePhase,
  ParkedBus,
  PuzzleState,
} from './types';

export interface BoardLayout {
  width: number;
  height: number;
  cellSize: number;
  gridX: number;
  gridY: number;
  gridW: number;
  gridH: number;
  roadWidth: number;
  /** Centerline coordinates of the inner BRT transit loop surrounding the depot */
  brtLeft: number;
  brtRight: number;
  brtTop: number;
  brtBottom: number;
  /** Centerline coordinates of the outer civilian boulevard loop */
  civLeft: number;
  civRight: number;
  civTop: number;
  civBottom: number;
  /** Boarding terminal geometry above the top road */
  terminalX: number;
  terminalY: number;
  terminalW: number;
  terminalH: number;
  bayPositions: Array<{ x: number; y: number; w: number; h: number }>;
  queueStartX: number;
  queueY: number;
}

interface Point {
  x: number;
  y: number;
}

interface TransitBusAnim {
  busId: string;
  color: BusColor;
  length: 2 | 3 | 4;
  capacity: number;
  boarded: number;
  bayIndex: number;
  kind: 'to_bay' | 'departing';
  waypoints: Point[];
  segIdx: number;
  x: number;
  y: number;
  angle: number;
  speed: number;
  maxSpeed: number;
  turnSignal: -1 | 0 | 1;
}

interface HoppingPassenger {
  color: BusColor;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
}

interface BumpEffect {
  busId: string;
  dir: Direction;
  timer: number;
  duration: number;
  blockerBusId?: string;
}

interface SpawnAnim {
  busId: string;
  timer: number;
  duration: number;
  dir: Direction;
}

interface TrafficCar {
  id: number;
  color: string;
  roofColor: string;
  type: 'sedan' | 'taxi' | 'van';
  length: number;
  width: number;
  /** Progress along the clockwise outer boulevard loop (0..perimeter) */
  dist: number;
  speed: number;
  maxSpeed: number;
  braking: boolean;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface TreeProp {
  rx: number; // relative offset
  ry: number;
  radius: number;
  tone: string;
  phase: number;
}

export interface RendererCallbacks {
  onBusClick: (busId: string) => void;
  onSignalLabelChange?: (label: string) => void;
}

export interface VisualBayState {
  bayIndex: number;
  busId: string;
  color: BusColor;
  capacity: number;
  boarded: number;
  length: 2 | 3 | 4;
  arrived: boolean;
}

const MAX_PARTICLES = 180;

const CIVILIAN_STYLES: Array<{ color: string; roofColor: string; type: 'sedan' | 'taxi' | 'van' }> = [
  { color: '#EAB308', roofColor: '#FEF08A', type: 'taxi' },
  { color: '#F8FAFC', roofColor: '#E2E8F0', type: 'sedan' },
  { color: '#475569', roofColor: '#64748B', type: 'sedan' },
  { color: '#0F766E', roofColor: '#14B8A6', type: 'sedan' },
  { color: '#E2E8F0', roofColor: '#FFFFFF', type: 'van' },
  { color: '#B45309', roofColor: '#D97706', type: 'van' },
  { color: '#334155', roofColor: '#475569', type: 'sedan' },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + diff * t;
}

function dirToAngle(dir: Direction): number {
  switch (dir) {
    case 'RIGHT':
      return 0;
    case 'DOWN':
      return Math.PI / 2;
    case 'LEFT':
      return Math.PI;
    case 'UP':
      return -Math.PI / 2;
  }
}

export class BusJamRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: RendererCallbacks;

  private phase: GamePhase = 'title';
  private puzzleState: PuzzleState | null = null;
  private hintBusId: string | null = null;
  private hoveredBusId: string | null = null;
  private speedMultiplier = 1;
  private trafficDensity: 'low' | 'medium' | 'high' = 'medium';

  private layout: BoardLayout | null = null;
  private bgCache: HTMLCanvasElement | null = null;
  private dpr = 1;
  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;

  // Hitstop & camera shake
  private hitstopTimer = 0;
  private trauma = 0;

  // Real-time traffic lights
  private lightPhase: 'NS_GREEN' | 'NS_YELLOW' | 'EW_GREEN' | 'EW_YELLOW' = 'NS_GREEN';
  private lightTimer = 0;
  private priorityWaveTimer = 0;

  // Visual entities
  private transitBuses: TransitBusAnim[] = [];
  private visualBays: Array<VisualBayState | null> = [];
  private visualQueue: BusColor[] = [];
  private hoppingPassengers: HoppingPassenger[] = [];
  private bumpEffects: BumpEffect[] = [];
  private spawnAnims: SpawnAnim[] = [];
  private trafficCars: TrafficCar[] = [];
  private titleDemoBuses: Array<{ dist: number; color: BusColor; speed: number; length: number }> = [];

  // Zero-GC pooled particle ring buffer
  private particles: Particle[] = [];
  private particleCursor = 0;

  private trees: TreeProp[] = [];
  private resizeObserver: ResizeObserver | null = null;

  constructor(canvas: HTMLCanvasElement, callbacks: RendererCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable');
    this.ctx = ctx;
    this.callbacks = callbacks;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        color: '#FFFFFF',
        alpha: 1,
        life: 0,
        maxLife: 0.5,
        gravity: 0,
      });
    }

    this.initTrees();
    this.initTrafficCars('medium');
    this.initTitleDemoBuses();
    this.bindEvents();
    this.handleResize();
    this.startLoop();
  }

  private initTrees(): void {
    // Deterministic urban boulevard tree scatter around outer margins
    const placements: Array<[number, number, number, string]> = [
      [0.05, 0.16, 20, '#6B8E6E'],
      [0.08, 0.28, 15, '#7EA07C'],
      [0.04, 0.52, 22, '#5F8263'],
      [0.07, 0.72, 18, '#759774'],
      [0.05, 0.86, 16, '#6B8E6E'],
      [0.95, 0.18, 19, '#6B8E6E'],
      [0.92, 0.34, 15, '#7EA07C'],
      [0.96, 0.55, 22, '#5F8263'],
      [0.93, 0.74, 17, '#759774'],
      [0.95, 0.87, 15, '#6B8E6E'],
      [0.18, 0.12, 14, '#7EA07C'],
      [0.82, 0.12, 15, '#6B8E6E'],
      [0.2, 0.91, 15, '#6B8E6E'],
      [0.8, 0.91, 16, '#5F8263'],
    ];
    this.trees = placements.map(([rx, ry, radius, tone], idx) => ({
      rx,
      ry,
      radius,
      tone,
      phase: idx * 1.17,
    }));
  }

  private initTitleDemoBuses(): void {
    const colors: BusColor[] = ['red', 'blue', 'green', 'amber', 'violet'];
    this.titleDemoBuses = colors.map((color, idx) => ({
      dist: idx * 320,
      color,
      speed: 88 + (idx % 2) * 14,
      length: idx % 3 === 0 ? 74 : 56,
    }));
  }

  private initTrafficCars(density: 'low' | 'medium' | 'high'): void {
    const count = density === 'low' ? 8 : density === 'medium' ? 12 : 16;
    this.trafficCars = [];
    for (let i = 0; i < count; i++) {
      const style = CIVILIAN_STYLES[i % CIVILIAN_STYLES.length];
      this.trafficCars.push({
        id: i,
        color: style.color,
        roofColor: style.roofColor,
        type: style.type,
        length: style.type === 'van' ? 32 : 26,
        width: style.type === 'van' ? 16 : 14,
        dist: i * 165,
        speed: 72,
        maxSpeed: style.type === 'van' ? 76 : 96 + (i % 3) * 8,
        braking: false,
      });
    }
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    if (phase !== 'playing') {
      this.hoveredBusId = null;
      this.canvas.style.cursor = 'default';
    }
  }

  public setSpeedMultiplier(mult: 1 | 2): void {
    this.speedMultiplier = mult;
  }

  public setHintBusId(busId: string | null): void {
    this.hintBusId = busId;
  }

  public setTrafficDensity(density: 'low' | 'medium' | 'high'): void {
    if (this.trafficDensity !== density) {
      this.trafficDensity = density;
      this.initTrafficCars(density);
    }
  }

  private lastEmittedSignalLabel = '';

  private emitSignalLabelIfChanged(): void {
    const label = this.getTrafficLightLabel();
    if (label !== this.lastEmittedSignalLabel) {
      this.lastEmittedSignalLabel = label;
      this.callbacks.onSignalLabelChange?.(label);
    }
  }

  public triggerSignalPriority(): void {
    this.priorityWaveTimer = 6.0;
    this.lightPhase = this.lightPhase === 'NS_GREEN' || this.lightPhase === 'NS_YELLOW' ? 'EW_GREEN' : 'NS_GREEN';
    this.lightTimer = 0;
    this.emitSignalLabelIfChanged();
  }

  public getTrafficLightLabel(): string {
    if (this.priorityWaveTimer > 0) return '绿波优先';
    return this.lightPhase === 'NS_GREEN' || this.lightPhase === 'NS_YELLOW' ? '南北放行' : '东西放行';
  }

  /**
   * Hard-syncs visual state to a puzzle snapshot (used on level load, undo, restart, reorder).
   */
  public syncPuzzleState(state: PuzzleState, resetAnimations = true): void {
    this.puzzleState = state;
    this.computeLayout();

    if (resetAnimations) {
      this.transitBuses = [];
      this.hoppingPassengers = [];
      this.bumpEffects = [];
      this.spawnAnims = [];
      this.visualBays = state.bays.map((b) =>
        b ? { ...b, arrived: true } : null
      );
      this.visualQueue = [...state.passengers];
    } else {
      // Ensure visualBays array length matches bayCount (e.g. emergency bay unlocked)
      while (this.visualBays.length < state.bayCount) {
        this.visualBays.push(null);
      }
      this.visualQueue = [...state.passengers];
      // Sync parked bays that are not mid-transit
      for (let i = 0; i < state.bays.length; i++) {
        const logicalBay = state.bays[i];
        const inTransitForBay = this.transitBuses.some(
          (tb) => tb.kind === 'to_bay' && tb.bayIndex === i
        );
        if (!inTransitForBay) {
          this.visualBays[i] = logicalBay ? { ...logicalBay, arrived: true } : null;
        }
      }
    }
  }

  public triggerBlockedFeedback(bus: BusSpec, blockerBusId?: string): void {
    this.hitstopTimer = 0.045;
    this.trauma = Math.min(1, this.trauma + 0.45);
    this.bumpEffects = this.bumpEffects.filter((e) => e.busId !== bus.id);
    this.bumpEffects.push({
      busId: bus.id,
      dir: bus.dir,
      timer: 0,
      duration: 0.28,
      blockerBusId,
    });

    if (this.layout) {
      const front = this.getBusFrontPoint(bus, this.layout);
      this.spawnParticles(front.x, front.y, 10, '#F87171', 75, 0.35);
      this.spawnParticles(front.x, front.y, 6, '#FDE68A', 55, 0.28);
    }
  }

  public triggerBusDispatchAnimation(
    bus: BusSpec,
    bayIndex: number,
    prevState: PuzzleState,
    nextState: PuzzleState,
    spawnedBuses: BusSpec[],
    departedBusIds: string[]
  ): void {
    this.puzzleState = nextState;
    this.computeLayout();
    const lay = this.layout;
    if (!lay) return;

    // Register tunnel spawn pop-in animations
    for (const sb of spawnedBuses) {
      this.spawnAnims.push({
        busId: sb.id,
        timer: 0,
        duration: 0.32,
        dir: sb.dir,
      });
      const pt = this.getBusCenter(sb, lay);
      this.spawnParticles(pt.x, pt.y, 8, '#CBD5E1', 45, 0.35);
    }

    // Build real-time driving waypoints from depot cell -> BRT ring road -> target bay
    const startPt = this.getBusCenter(bus, lay);
    const waypoints = this.buildDispatchWaypoints(bus, bayIndex, lay);
    const baySlot = lay.bayPositions[bayIndex];

    // Reserve visual bay as arriving
    while (this.visualBays.length < nextState.bayCount) {
      this.visualBays.push(null);
    }
    const targetLogicalBay: ParkedBus | null = nextState.bays[bayIndex];
    const willDepartImmediately = departedBusIds.includes(bus.id);

    this.visualBays[bayIndex] = {
      bayIndex,
      busId: bus.id,
      color: bus.color,
      capacity: bus.capacity,
      boarded: targetLogicalBay ? targetLogicalBay.boarded : willDepartImmediately ? bus.capacity : 0,
      length: bus.length,
      arrived: false,
    };

    this.transitBuses.push({
      busId: bus.id,
      color: bus.color,
      length: bus.length,
      capacity: bus.capacity,
      boarded: 0,
      bayIndex,
      kind: 'to_bay',
      waypoints,
      segIdx: 0,
      x: startPt.x,
      y: startPt.y,
      angle: dirToAngle(bus.dir),
      speed: 95,
      maxSpeed: 390,
      turnSignal: 0,
    });

    // Emit exhaust puff on takeoff
    const tail = this.getBusRearPoint(bus, lay);
    this.spawnParticles(tail.x, tail.y, 7, '#E2E8F0', 38, 0.35);

    // Trigger passenger boarding hop particles toward bay & handle other departed bays
    const boardedDiff = nextState.boardedPassengers - prevState.boardedPassengers;
    if (boardedDiff > 0 && baySlot) {
      const hopCount = Math.min(boardedDiff, 8);
      for (let i = 0; i < hopCount; i++) {
        const pColor = prevState.passengers[i] ?? bus.color;
        this.hoppingPassengers.push({
          color: pColor,
          startX: lay.queueStartX + Math.min(i, 4) * 14,
          startY: lay.queueY,
          targetX: baySlot.x + baySlot.w / 2,
          targetY: baySlot.y + baySlot.h / 2,
          progress: -i * 0.14,
        });
      }
    }

    // Update other bays that were already parked and may have boarded or departed
    for (let i = 0; i < nextState.bays.length; i++) {
      if (i === bayIndex) continue;
      const prevBay = prevState.bays[i];
      const nextBay = nextState.bays[i];
      if (prevBay && !nextBay && departedBusIds.includes(prevBay.busId)) {
        // Trigger departure animation for this bay!
        this.launchDepartingBus(prevBay, i, lay);
        this.visualBays[i] = null;
      } else if (nextBay) {
        const existing = this.visualBays[i];
        this.visualBays[i] = {
          ...nextBay,
          arrived: existing ? existing.arrived : true,
        };
      }
    }

    // Sync queue visually
    this.visualQueue = [...nextState.passengers];
  }

  private launchDepartingBus(bus: Pick<ParkedBus, 'busId' | 'color' | 'length' | 'capacity'>, bayIndex: number, lay: BoardLayout): void {
    const slot = lay.bayPositions[bayIndex];
    if (!slot) return;
    const cx = slot.x + slot.w / 2;
    const cy = slot.y + slot.h / 2;
    const waypoints: Point[] = [
      { x: cx, y: lay.brtTop },
      { x: lay.width + 110, y: lay.brtTop },
    ];
    this.transitBuses.push({
      busId: `${bus.busId}_dep_${Date.now()}`,
      color: bus.color,
      length: bus.length,
      capacity: bus.capacity,
      boarded: bus.capacity,
      bayIndex,
      kind: 'departing',
      waypoints,
      segIdx: 0,
      x: cx,
      y: cy,
      angle: Math.PI / 2,
      speed: 85,
      maxSpeed: 460,
      turnSignal: -1,
    });
    const theme = BUS_THEMES[bus.color];
    this.spawnParticles(cx, cy, 16, theme.roof, 110, 0.55);
    this.spawnParticles(cx, cy, 10, '#FDE047', 90, 0.5);
  }

  private buildDispatchWaypoints(bus: BusSpec, bayIndex: number, lay: BoardLayout): Point[] {
    const start = this.getBusCenter(bus, lay);
    const slot = lay.bayPositions[bayIndex];
    const targetX = slot ? slot.x + slot.w / 2 : lay.terminalX + lay.terminalW / 2;
    const targetY = slot ? slot.y + slot.h / 2 : lay.terminalY + lay.terminalH / 2;
    const pts: Point[] = [];

    if (bus.dir === 'UP') {
      pts.push({ x: start.x, y: lay.brtTop });
      pts.push({ x: targetX, y: lay.brtTop });
      pts.push({ x: targetX, y: targetY });
    } else if (bus.dir === 'LEFT') {
      pts.push({ x: lay.brtLeft, y: start.y });
      pts.push({ x: lay.brtLeft, y: lay.brtTop });
      pts.push({ x: targetX, y: lay.brtTop });
      pts.push({ x: targetX, y: targetY });
    } else if (bus.dir === 'RIGHT') {
      pts.push({ x: lay.brtRight, y: start.y });
      pts.push({ x: lay.brtRight, y: lay.brtTop });
      pts.push({ x: targetX, y: lay.brtTop });
      pts.push({ x: targetX, y: targetY });
    } else {
      // DOWN -> choose shorter side around depot
      const goLeft = start.x <= lay.gridX + lay.gridW / 2;
      pts.push({ x: start.x, y: lay.brtBottom });
      if (goLeft) {
        pts.push({ x: lay.brtLeft, y: lay.brtBottom });
        pts.push({ x: lay.brtLeft, y: lay.brtTop });
      } else {
        pts.push({ x: lay.brtRight, y: lay.brtBottom });
        pts.push({ x: lay.brtRight, y: lay.brtTop });
      }
      pts.push({ x: targetX, y: lay.brtTop });
      pts.push({ x: targetX, y: targetY });
    }

    return pts;
  }

  private getBusCenter(bus: BusSpec, lay: BoardLayout): Point {
    const horiz = bus.dir === 'LEFT' || bus.dir === 'RIGHT';
    const w = (horiz ? bus.length : 1) * lay.cellSize;
    const h = (horiz ? 1 : bus.length) * lay.cellSize;
    return {
      x: lay.gridX + bus.col * lay.cellSize + w / 2,
      y: lay.gridY + bus.row * lay.cellSize + h / 2,
    };
  }

  private getBusFrontPoint(bus: BusSpec, lay: BoardLayout): Point {
    const c = this.getBusCenter(bus, lay);
    const halfSpan = (bus.length * lay.cellSize) / 2;
    if (bus.dir === 'RIGHT') return { x: c.x + halfSpan, y: c.y };
    if (bus.dir === 'LEFT') return { x: c.x - halfSpan, y: c.y };
    if (bus.dir === 'DOWN') return { x: c.x, y: c.y + halfSpan };
    return { x: c.x, y: c.y - halfSpan };
  }

  private getBusRearPoint(bus: BusSpec, lay: BoardLayout): Point {
    const c = this.getBusCenter(bus, lay);
    const halfSpan = (bus.length * lay.cellSize) / 2;
    if (bus.dir === 'RIGHT') return { x: c.x - halfSpan, y: c.y };
    if (bus.dir === 'LEFT') return { x: c.x + halfSpan, y: c.y };
    if (bus.dir === 'DOWN') return { x: c.x, y: c.y - halfSpan };
    return { x: c.x, y: c.y + halfSpan };
  }

  private spawnParticles(
    x: number,
    y: number,
    count: number,
    color: string,
    speed: number,
    maxLife: number
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.75);
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 8;
      p.y = y + (Math.random() - 0.5) * 8;
      p.vx = Math.cos(a) * spd;
      p.vy = Math.sin(a) * spd;
      p.size = 2.5 + Math.random() * 4;
      p.color = color;
      p.alpha = 1;
      p.life = 0;
      p.maxLife = maxLife * (0.7 + Math.random() * 0.5);
      p.gravity = 25;
    }
  }

  public computeLayout(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(320, rect.width);
    const height = Math.max(480, rect.height);

    const cols = this.puzzleState?.cols ?? 5;
    const rows = this.puzzleState?.rows ?? 5;
    const bayCount = this.puzzleState?.bayCount ?? 4;

    const isMobile = width < 640;
    const topHudMargin = isMobile ? 64 : 68;
    const bottomHudMargin = isMobile ? 76 : 74;
    const sideMargin = isMobile ? 16 : 36;

    const availW = width - sideMargin * 2;
    const availH = height - topHudMargin - bottomHudMargin;

    // Terminal area at top of playfield + dual-lane ring road around depot
    const terminalH = isMobile ? 96 : 114;
    const roadWidth = isMobile ? 34 : 52;

    const maxGridW = availW - roadWidth * 2.2 - 16;
    const maxGridH = availH - terminalH - roadWidth * 2.3 - 14;

    const cellSize = Math.max(
      34,
      Math.min(72, Math.floor(Math.min(maxGridW / cols, maxGridH / rows)))
    );

    const gridW = cellSize * cols;
    const gridH = cellSize * rows;

    const totalClusterH = terminalH + roadWidth * 2.1 + gridH;
    const clusterTop = topHudMargin + Math.max(4, (availH - totalClusterH) / 2);

    const terminalY = clusterTop;
    const gridY = terminalY + terminalH + roadWidth * 1.1;
    const gridX = Math.floor((width - gridW) / 2);

    const brtGap = roadWidth * 0.34;
    const civGap = roadWidth * 0.8;

    const brtLeft = gridX - brtGap;
    const brtRight = gridX + gridW + brtGap;
    const brtTop = gridY - brtGap;
    const brtBottom = gridY + gridH + brtGap;

    const civLeft = gridX - civGap;
    const civRight = gridX + gridW + civGap;
    const civTop = gridY - civGap;
    const civBottom = gridY + gridH + civGap;

    const terminalW = Math.min(availW, Math.max(gridW + roadWidth * 1.3, isMobile ? 330 : 480));
    const terminalX = Math.floor((width - terminalW) / 2);

    // Compute boarding bays inside lower half of terminal
    const bayGap = isMobile ? 8 : 12;
    const bayAreaPad = isMobile ? 12 : 20;
    const bayW = Math.min(78, Math.floor((terminalW - bayAreaPad * 2 - bayGap * (bayCount - 1)) / bayCount));
    const bayH = isMobile ? 44 : 50;
    const totalBaysW = bayW * bayCount + bayGap * (bayCount - 1);
    const bayStartX = terminalX + (terminalW - totalBaysW) / 2;
    const bayY = terminalY + terminalH - bayH - 6;

    const bayPositions = Array.from({ length: bayCount }, (_, idx) => ({
      x: bayStartX + idx * (bayW + bayGap),
      y: bayY,
      w: bayW,
      h: bayH,
    }));

    this.layout = {
      width,
      height,
      cellSize,
      gridX,
      gridY,
      gridW,
      gridH,
      roadWidth,
      brtLeft,
      brtRight,
      brtTop,
      brtBottom,
      civLeft,
      civRight,
      civTop,
      civBottom,
      terminalX,
      terminalY,
      terminalW,
      terminalH,
      bayPositions,
      queueStartX: terminalX + 34,
      queueY: terminalY + (isMobile ? 24 : 28),
    };
    this.rebuildBackgroundCache();
  }

  private rebuildBackgroundCache(): void {
    const lay = this.layout;
    if (!lay || typeof document === 'undefined') return;
    if (!this.bgCache) {
      this.bgCache = document.createElement('canvas');
    }
    this.bgCache.width = Math.max(1, Math.floor(lay.width * this.dpr));
    this.bgCache.height = Math.max(1, Math.floor(lay.height * this.dpr));
    const bctx = this.bgCache.getContext('2d');
    if (!bctx) return;
    bctx.save();
    bctx.scale(this.dpr, this.dpr);
    this.drawCityGround(bctx, lay);
    this.drawRoadNetwork(bctx, lay);
    bctx.restore();
  }

  private handleResize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(rect.width * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(rect.height * this.dpr));
    this.computeLayout();
  };

  private screenToWorld(clientX: number, clientY: number): Point {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  }

  private hitTestBus(pt: Point): BusSpec | null {
    if (!this.puzzleState || !this.layout) return null;
    const lay = this.layout;
    for (const bus of this.puzzleState.gridBuses) {
      const horiz = bus.dir === 'LEFT' || bus.dir === 'RIGHT';
      const x = lay.gridX + bus.col * lay.cellSize;
      const y = lay.gridY + bus.row * lay.cellSize;
      const w = (horiz ? bus.length : 1) * lay.cellSize;
      const h = (horiz ? 1 : bus.length) * lay.cellSize;
      if (pt.x >= x && pt.x <= x + w && pt.y >= y && pt.y <= y + h) {
        return bus;
      }
    }
    return null;
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return;
    const pt = this.screenToWorld(e.clientX, e.clientY);
    const hit = this.hitTestBus(pt);
    this.hoveredBusId = hit ? hit.id : null;
    this.canvas.style.cursor = hit ? 'pointer' : 'default';
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing' || e.button !== 0) return;
    const pt = this.screenToWorld(e.clientX, e.clientY);
    const hit = this.hitTestBus(pt);
    if (hit) {
      this.callbacks.onBusClick(hit.id);
    }
  };

  private onPointerLeave = (): void => {
    this.hoveredBusId = null;
    this.canvas.style.cursor = 'default';
  };

  private bindEvents(): void {
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointerleave', this.onPointerLeave);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.canvas);
    }
    window.addEventListener('resize', this.handleResize);
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
  }

  private startLoop(): void {
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      this.update(dt);
      this.render();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    this.elapsed += dt;

    // Trauma decay ticks in real dt even during hitstop
    this.trauma = Math.max(0, this.trauma - dt * 2.2);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    const paused = this.phase === 'paused';
    const simDt = paused ? 0 : dt * this.speedMultiplier;

    if (simDt > 0) {
      this.updateTrafficLights(simDt);
      this.updateTrafficCars(simDt);
      if (this.phase === 'title') {
        this.updateTitleDemoBuses(simDt);
      }
      this.updateTransitBuses(simDt);
      this.updateHoppingPassengers(simDt);
      this.updateBumpEffects(simDt);
      this.updateSpawnAnims(simDt);
      this.updateParticles(simDt);
    }
  }

  private updateTrafficLights(dt: number): void {
    if (this.priorityWaveTimer > 0) {
      this.priorityWaveTimer = Math.max(0, this.priorityWaveTimer - dt);
      if (this.priorityWaveTimer === 0) {
        this.emitSignalLabelIfChanged();
      }
      return;
    }
    this.lightTimer += dt;
    let changed = false;
    if (this.lightPhase === 'NS_GREEN' && this.lightTimer >= 5.2) {
      this.lightPhase = 'NS_YELLOW';
      this.lightTimer = 0;
      changed = true;
    } else if (this.lightPhase === 'NS_YELLOW' && this.lightTimer >= 1.2) {
      this.lightPhase = 'EW_GREEN';
      this.lightTimer = 0;
      changed = true;
    } else if (this.lightPhase === 'EW_GREEN' && this.lightTimer >= 5.2) {
      this.lightPhase = 'EW_YELLOW';
      this.lightTimer = 0;
      changed = true;
    } else if (this.lightPhase === 'EW_YELLOW' && this.lightTimer >= 1.2) {
      this.lightPhase = 'NS_GREEN';
      this.lightTimer = 0;
      changed = true;
    }
    if (changed) {
      this.emitSignalLabelIfChanged();
    }
  }

  private getCivLoopPerimeter(lay: BoardLayout): {
    topLen: number;
    rightLen: number;
    bottomLen: number;
    leftLen: number;
    total: number;
  } {
    const topLen = Math.max(80, lay.civRight - lay.civLeft);
    const rightLen = Math.max(80, lay.civBottom - lay.civTop);
    const bottomLen = topLen;
    const leftLen = rightLen;
    return { topLen, rightLen, bottomLen, leftLen, total: topLen + rightLen + bottomLen + leftLen };
  }

  private sampleRectLoop(
    dist: number,
    left: number,
    right: number,
    top: number,
    bottom: number
  ): { x: number; y: number; angle: number; edge: 'TOP' | 'RIGHT' | 'BOTTOM' | 'LEFT'; edgePos: number; edgeLen: number } {
    const w = Math.max(40, right - left);
    const h = Math.max(40, bottom - top);
    const total = (w + h) * 2;
    let d = ((dist % total) + total) % total;

    if (d < w) {
      return { x: left + d, y: top, angle: 0, edge: 'TOP', edgePos: d, edgeLen: w };
    }
    d -= w;
    if (d < h) {
      return { x: right, y: top + d, angle: Math.PI / 2, edge: 'RIGHT', edgePos: d, edgeLen: h };
    }
    d -= h;
    if (d < w) {
      return { x: right - d, y: bottom, angle: Math.PI, edge: 'BOTTOM', edgePos: d, edgeLen: w };
    }
    d -= w;
    return { x: left, y: bottom - d, angle: -Math.PI / 2, edge: 'LEFT', edgePos: d, edgeLen: h };
  }

  private updateTrafficCars(dt: number): void {
    const lay = this.layout;
    if (!lay) return;
    const perim = this.getCivLoopPerimeter(lay);
    const total = perim.total;

    // Sort indices by distance for O(n) car-following spacing
    const sorted = [...this.trafficCars].sort((a, b) => a.dist - b.dist);

    for (let i = 0; i < sorted.length; i++) {
      const car = sorted[i];
      const ahead = sorted[(i + 1) % sorted.length];
      let gap = ahead.dist - car.dist;
      if (gap <= 0) gap += total;
      const minGap = (car.length + ahead.length) * 0.5 + 22;

      const sample = this.sampleRectLoop(
        car.dist,
        lay.civLeft,
        lay.civRight,
        lay.civTop,
        lay.civBottom
      );

      // Check stop line at upcoming intersection
      let redAhead = false;
      const distToCorner = sample.edgeLen - sample.edgePos;
      if (distToCorner > 14 && distToCorner < 44) {
        const isEW = sample.edge === 'TOP' || sample.edge === 'BOTTOM';
        if (isEW && (this.lightPhase === 'NS_GREEN' || this.lightPhase === 'NS_YELLOW')) {
          redAhead = true;
        } else if (!isEW && (this.lightPhase === 'EW_GREEN' || this.lightPhase === 'EW_YELLOW')) {
          redAhead = true;
        }
      }

      const mustBrake = gap < minGap || redAhead;
      car.braking = mustBrake && car.speed > 4;

      if (mustBrake) {
        car.speed = Math.max(0, car.speed - 210 * dt);
      } else {
        car.speed = Math.min(car.maxSpeed, car.speed + 115 * dt);
      }

      car.dist = (car.dist + car.speed * dt) % total;
    }
  }

  private updateTitleDemoBuses(dt: number): void {
    const lay = this.layout;
    if (!lay) return;
    const w = Math.max(40, lay.brtRight - lay.brtLeft);
    const h = Math.max(40, lay.brtBottom - lay.brtTop);
    const total = (w + h) * 2;
    for (const db of this.titleDemoBuses) {
      db.dist = (db.dist + db.speed * dt) % total;
    }
  }

  private updateTransitBuses(dt: number): void {
    const lay = this.layout;
    if (!lay) return;

    for (let i = this.transitBuses.length - 1; i >= 0; i--) {
      const tb = this.transitBuses[i];
      const target = tb.waypoints[tb.segIdx];
      if (!target) {
        this.transitBuses.splice(i, 1);
        continue;
      }

      const dx = target.x - tb.x;
      const dy = target.y - tb.y;
      const dist = Math.hypot(dx, dy);

      // Accelerate cleanly and brake gently into final bay slot
      const isFinalSeg = tb.segIdx === tb.waypoints.length - 1 && tb.kind === 'to_bay';
      const targetSpeed = isFinalSeg && dist < 55 ? Math.max(95, dist * 4.5) : tb.maxSpeed;
      tb.speed = lerp(tb.speed, targetSpeed, Math.min(1, dt * 8));

      const step = tb.speed * dt;
      if (dist <= step || dist < 2) {
        tb.x = target.x;
        tb.y = target.y;
        tb.segIdx += 1;

        if (tb.segIdx >= tb.waypoints.length) {
          // Arrived!
          if (tb.kind === 'to_bay') {
            const logicalBay = this.puzzleState?.bays[tb.bayIndex] ?? null;
            if (!logicalBay) {
              // Bus was filled immediately upon arrival -> launch celebratory departure!
              this.visualBays[tb.bayIndex] = null;
              this.launchDepartingBus(tb, tb.bayIndex, lay);
            } else {
              this.visualBays[tb.bayIndex] = {
                ...logicalBay,
                arrived: true,
              };
            }
          }
          this.transitBuses.splice(i, 1);
          continue;
        }
      } else {
        const desiredAngle = Math.atan2(dy, dx);
        tb.angle = lerpAngle(tb.angle, desiredAngle, Math.min(1, dt * 16));
        tb.x += (dx / dist) * step;
        tb.y += (dy / dist) * step;
      }
    }
  }

  private updateHoppingPassengers(dt: number): void {
    for (let i = this.hoppingPassengers.length - 1; i >= 0; i--) {
      const hp = this.hoppingPassengers[i];
      hp.progress += dt * 3.1;
      if (hp.progress >= 1) {
        const theme = BUS_THEMES[hp.color];
        this.spawnParticles(hp.targetX, hp.targetY, 5, theme.light, 45, 0.25);
        this.hoppingPassengers.splice(i, 1);
      }
    }
  }

  private updateBumpEffects(dt: number): void {
    for (let i = this.bumpEffects.length - 1; i >= 0; i--) {
      const b = this.bumpEffects[i];
      b.timer += dt;
      if (b.timer >= b.duration) {
        this.bumpEffects.splice(i, 1);
      }
    }
  }

  private updateSpawnAnims(dt: number): void {
    for (let i = this.spawnAnims.length - 1; i >= 0; i--) {
      const s = this.spawnAnims[i];
      s.timer += dt;
      if (s.timer >= s.duration) {
        this.spawnAnims.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 3.2;
      p.vy *= 1 - dt * 3.2;
      p.alpha = 1 - p.life / p.maxLife;
    }
  }

  private render(): void {
    const lay = this.layout;
    if (!lay) return;
    const ctx = this.ctx;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Apply decaying trauma camera shake
    if (this.trauma > 0.005) {
      const shake = this.trauma * this.trauma * 8;
      const ox = (Math.sin(this.elapsed * 58) + Math.cos(this.elapsed * 41)) * shake * 0.5;
      const oy = (Math.cos(this.elapsed * 53) - Math.sin(this.elapsed * 37)) * shake * 0.5;
      ctx.translate(ox, oy);
    }

    if (this.bgCache) {
      ctx.drawImage(this.bgCache, 0, 0, lay.width, lay.height);
    } else {
      this.drawCityGround(ctx, lay);
      this.drawRoadNetwork(ctx, lay);
    }
    this.drawTrafficLights(ctx, lay);
    this.drawCivilianTraffic(ctx, lay);

    if (this.phase === 'title') {
      this.drawTitleShowcaseDepot(ctx, lay);
    } else if (this.puzzleState) {
      this.drawTerminal(ctx, lay, this.puzzleState);
      this.drawDepotGrid(ctx, lay, this.puzzleState);
      this.drawTransitBuses(ctx, lay);
      this.drawHoppingPassengers(ctx);
    }

    this.drawParticles(ctx);
    this.drawBoulevardTrees(ctx, lay);

    ctx.restore();
  }

  private drawCityGround(ctx: CanvasRenderingContext2D, lay: BoardLayout): void {
    // Sunlit architectural urban sage-green park ground
    ctx.fillStyle = '#DCE4DA';
    ctx.fillRect(0, 0, lay.width, lay.height);

    // Subtle geometric architectural pavement tiles
    ctx.strokeStyle = 'rgba(100, 116, 104, 0.08)';
    ctx.lineWidth = 1;
    const tile = 48;
    ctx.beginPath();
    for (let x = 0; x < lay.width; x += tile) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, lay.height);
    }
    for (let y = 0; y < lay.height; y += tile) {
      ctx.moveTo(0, y);
      ctx.lineTo(lay.width, y);
    }
    ctx.stroke();

    // Architectural sunlit city blocks on wide viewports (left & right wings)
    const rw = lay.roadWidth;
    const outerLeft = lay.gridX - rw;
    const outerRight = lay.gridX + lay.gridW + rw;
    const outerTop = lay.gridY - rw;
    const outerBottom = lay.gridY + lay.gridH + rw;

    if (outerLeft > 150) {
      // Top-left & bottom-left architectural rooftop blocks
      this.drawCityBlock(ctx, 28, Math.max(82, outerTop - 135), outerLeft - 68, 104);
      this.drawCityBlock(ctx, 28, outerBottom + 24, outerLeft - 68, Math.min(118, lay.height - outerBottom - 54));
    }
    if (lay.width - outerRight > 150) {
      // Top-right & bottom-right architectural rooftop blocks
      this.drawCityBlock(ctx, outerRight + 40, Math.max(82, outerTop - 135), lay.width - outerRight - 68, 104);
      this.drawCityBlock(
        ctx,
        outerRight + 40,
        outerBottom + 24,
        lay.width - outerRight - 68,
        Math.min(118, lay.height - outerBottom - 54)
      );
    }

    // Grand concrete plaza surrounding the central terminal & ring road
    const apronPad = rw * 0.52;
    const ax = lay.civLeft - apronPad;
    const ay = Math.min(lay.terminalY - 14, lay.civTop - apronPad);
    const aw = lay.civRight - lay.civLeft + apronPad * 2;
    const ah = lay.civBottom + apronPad - ay;

    ctx.fillStyle = '#EFECE3';
    this.roundRect(ctx, ax, ay, aw, ah, 24);
    ctx.fill();
    ctx.strokeStyle = '#CFCBC0';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  private drawCityBlock(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    if (w < 60 || h < 54) return;
    ctx.save();
    // Sidewalk base
    ctx.fillStyle = '#E6E4DA';
    this.roundRect(ctx, x, y, w, h, 14);
    ctx.fill();

    // Two clean architectural roofs inside block
    const gap = 12;
    const b1W = Math.floor((w - 28 - gap) * 0.56);
    const b2W = w - 28 - gap - b1W;
    const bh = h - 24;

    // Building 1 shadow & roof
    ctx.fillStyle = 'rgba(28, 35, 43, 0.10)';
    this.roundRect(ctx, x + 17, y + 16, b1W, bh, 8);
    ctx.fill();
    ctx.fillStyle = '#F6F4EE';
    this.roundRect(ctx, x + 14, y + 12, b1W, bh, 8);
    ctx.fill();
    ctx.strokeStyle = '#D3CEC2';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Skylight detail
    ctx.fillStyle = '#CBD5E1';
    this.roundRect(ctx, x + 24, y + 22, Math.max(18, b1W - 20), Math.max(12, bh * 0.32), 4);
    ctx.fill();

    // Building 2 shadow & roof
    if (b2W > 36) {
      const bx2 = x + 14 + b1W + gap;
      ctx.fillStyle = 'rgba(28, 35, 43, 0.10)';
      this.roundRect(ctx, bx2 + 3, y + 16, b2W, bh, 8);
      ctx.fill();
      ctx.fillStyle = '#ECEAE2';
      this.roundRect(ctx, bx2, y + 12, b2W, bh, 8);
      ctx.fill();
      ctx.strokeStyle = '#D3CEC2';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawRoadNetwork(ctx: CanvasRenderingContext2D, lay: BoardLayout): void {
    const rw = lay.roadWidth;
    const outerLeft = lay.gridX - rw;
    const outerTop = lay.gridY - rw;
    const outerW = lay.gridW + rw * 2;
    const outerH = lay.gridH + rw * 2;

    // Cross-avenue extensions: East-West full width, Southbound avenues cleanly starting from outerTop (never behind Terminal!)
    ctx.fillStyle = '#2E353E';
    ctx.fillRect(0, outerTop, lay.width, rw);
    ctx.fillRect(0, lay.gridY + lay.gridH, lay.width, rw);
    ctx.fillRect(outerLeft, outerTop, rw, lay.height - outerTop);
    ctx.fillRect(lay.gridX + lay.gridW, outerTop, rw, lay.height - outerTop);

    // Main perimeter asphalt ring
    ctx.fillStyle = '#2E353E';
    this.roundRect(ctx, outerLeft, outerTop, outerW, outerH, 18);
    ctx.fill();

    // Subtle curb highlights
    ctx.strokeStyle = '#47515E';
    ctx.lineWidth = 2;
    this.roundRect(ctx, outerLeft, outerTop, outerW, outerH, 18);
    ctx.stroke();

    // Dashed lane divider between inner BRT transit lane and outer civilian boulevard
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 241, 232, 0.42)';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 10]);
    const midOff = rw * 0.56;
    this.roundRect(
      ctx,
      lay.gridX - midOff,
      lay.gridY - midOff,
      lay.gridW + midOff * 2,
      lay.gridH + midOff * 2,
      12
    );
    ctx.stroke();

    // Outer avenue centerlines extending to edges
    ctx.beginPath();
    ctx.moveTo(0, lay.civTop);
    ctx.lineTo(outerLeft - 14, lay.civTop);
    ctx.moveTo(outerLeft + outerW + 14, lay.civTop);
    ctx.lineTo(lay.width, lay.civTop);

    ctx.moveTo(0, lay.civBottom);
    ctx.lineTo(outerLeft - 14, lay.civBottom);
    ctx.moveTo(outerLeft + outerW + 14, lay.civBottom);
    ctx.lineTo(lay.width, lay.civBottom);

    // Southbound avenue centerlines
    ctx.moveTo(lay.civLeft, outerTop + outerH + 12);
    ctx.lineTo(lay.civLeft, lay.height);
    ctx.moveTo(lay.civRight, outerTop + outerH + 12);
    ctx.lineTo(lay.civRight, lay.height);
    ctx.stroke();
    ctx.restore();

    // Painted golden-amber BRT transit lane stripes near the terminal exit ramp
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lay.brtLeft, lay.brtTop);
    ctx.lineTo(lay.width, lay.brtTop);
    ctx.stroke();
    ctx.restore();

    // Zebra crosswalks at the 4 main boulevard corners
    const corners: Array<[number, number]> = [
      [lay.civLeft, lay.gridY - 8],
      [lay.civRight, lay.gridY - 8],
      [lay.civLeft, lay.gridY + lay.gridH + 8],
      [lay.civRight, lay.gridY + lay.gridH + 8],
    ];
    ctx.fillStyle = 'rgba(244, 241, 232, 0.55)';
    for (const [cx, cy] of corners) {
      for (let s = -2; s <= 2; s++) {
        ctx.fillRect(cx + s * 6 - 2, cy - 4, 3.5, 8);
      }
    }
  }

  private drawTrafficLights(ctx: CanvasRenderingContext2D, lay: BoardLayout): void {
    const nsColor =
      this.lightPhase === 'NS_GREEN'
        ? '#22C55E'
        : this.lightPhase === 'NS_YELLOW'
          ? '#FACC15'
          : '#EF4444';
    const ewColor =
      this.lightPhase === 'EW_GREEN'
        ? '#22C55E'
        : this.lightPhase === 'EW_YELLOW'
          ? '#FACC15'
          : '#EF4444';

    const posts: Array<{ x: number; y: number; color: string }> = [
      { x: lay.gridX - 10, y: lay.gridY - 10, color: ewColor },
      { x: lay.gridX + lay.gridW + 10, y: lay.gridY - 10, color: nsColor },
      { x: lay.gridX - 10, y: lay.gridY + lay.gridH + 10, color: nsColor },
      { x: lay.gridX + lay.gridW + 10, y: lay.gridY + lay.gridH + 10, color: ewColor },
    ];

    for (const p of posts) {
      ctx.save();
      // Gantry housing
      ctx.fillStyle = '#1E252D';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Active signal lamp
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2);
      ctx.fill();

      // Priority wave ring pulse
      if (this.priorityWaveTimer > 0) {
        const pulse = (this.elapsed * 2.5) % 1;
        ctx.strokeStyle = `rgba(34, 197, 94, ${(1 - pulse) * 0.7})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 8 + pulse * 10, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawCivilianTraffic(ctx: CanvasRenderingContext2D, lay: BoardLayout): void {
    for (const car of this.trafficCars) {
      const sample = this.sampleRectLoop(
        car.dist,
        lay.civLeft,
        lay.civRight,
        lay.civTop,
        lay.civBottom
      );
      ctx.save();
      ctx.translate(sample.x, sample.y);
      ctx.rotate(sample.angle);

      const hw = car.length / 2;
      const hh = car.width / 2;

      // Shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
      this.roundRect(ctx, -hw + 2, -hh + 3, car.length, car.width, 4);
      ctx.fill();

      // Car body
      ctx.fillStyle = car.color;
      this.roundRect(ctx, -hw, -hh, car.length, car.width, 4);
      ctx.fill();

      // Windshield
      ctx.fillStyle = '#1E293B';
      this.roundRect(ctx, hw - 9, -hh + 2, 5, car.width - 4, 1.5);
      ctx.fill();

      // Roof cabin
      ctx.fillStyle = car.roofColor;
      this.roundRect(ctx, -hw + 4, -hh + 2.5, car.length - 13, car.width - 5, 2.5);
      ctx.fill();

      // Taxi roof sign
      if (car.type === 'taxi') {
        ctx.fillStyle = '#111827';
        ctx.fillRect(-3, -3, 4, 6);
      }

      // Headlights
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(hw - 1.5, -hh + 2, 2, 3);
      ctx.fillRect(hw - 1.5, hh - 5, 2, 3);

      // Glowing brake lights when yielding to traffic or red lights!
      if (car.braking) {
        ctx.fillStyle = '#FF3B30';
        ctx.fillRect(-hw - 1.5, -hh + 1.5, 3, 4);
        ctx.fillRect(-hw - 1.5, hh - 5.5, 3, 4);
      }

      ctx.restore();
    }
  }

  private drawTitleShowcaseDepot(ctx: CanvasRenderingContext2D, lay: BoardLayout): void {
    // Sunlit stylized depot centerpiece with looping demo buses for Title Screen atmosphere
    ctx.fillStyle = '#38414B';
    this.roundRect(ctx, lay.gridX, lay.gridY, lay.gridW, lay.gridH, 12);
    ctx.fill();
    ctx.strokeStyle = '#535F6D';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Subtle painted depot lanes
    ctx.strokeStyle = 'rgba(244, 241, 232, 0.14)';
    ctx.lineWidth = 1;
    for (let c = 1; c < 5; c++) {
      const x = lay.gridX + c * lay.cellSize;
      ctx.beginPath();
      ctx.moveTo(x, lay.gridY + 8);
      ctx.lineTo(x, lay.gridY + lay.gridH - 8);
      ctx.stroke();
    }
    for (let r = 1; r < 5; r++) {
      const y = lay.gridY + r * lay.cellSize;
      ctx.beginPath();
      ctx.moveTo(lay.gridX + 8, y);
      ctx.lineTo(lay.gridX + lay.gridW - 8, y);
      ctx.stroke();
    }

    // Looping demo buses around the BRT ring
    for (const db of this.titleDemoBuses) {
      const sample = this.sampleRectLoop(
        db.dist,
        lay.brtLeft,
        lay.brtRight,
        lay.brtTop,
        lay.brtBottom
      );
      this.drawStylizedBus(
        ctx,
        sample.x,
        sample.y,
        db.length,
        24,
        sample.angle,
        db.color,
        db.length > 60 ? 6 : 4,
        0,
        false,
        false,
        false,
        false
      );
    }
  }

  private drawTerminal(ctx: CanvasRenderingContext2D, lay: BoardLayout, state: PuzzleState): void {
    // Architectural concrete terminal platform
    ctx.save();
    ctx.fillStyle = '#F7F5EE';
    this.roundRect(ctx, lay.terminalX, lay.terminalY, lay.terminalW, lay.terminalH, 14);
    ctx.fill();
    ctx.strokeStyle = '#C9C4B8';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Top commuter queue lane strip
    const queueBarH = lay.width < 640 ? 34 : 40;
    ctx.fillStyle = '#ECE9DF';
    this.roundRect(ctx, lay.terminalX + 10, lay.terminalY + 8, lay.terminalW - 20, queueBarH, 9);
    ctx.fill();

    // Turnstile / front-batch indicator on the left
    const frontColor = this.visualQueue[0];
    let frontBatchCount = 0;
    if (frontColor) {
      while (
        frontBatchCount < this.visualQueue.length &&
        this.visualQueue[frontBatchCount] === frontColor
      ) {
        frontBatchCount++;
      }
    }

    const cy = lay.terminalY + 8 + queueBarH / 2;
    let startX = lay.terminalX + 76;

    if (frontColor) {
      const fTheme = BUS_THEMES[frontColor];
      const badgeW = lay.width < 640 ? 78 : 90;
      ctx.fillStyle = fTheme.fill;
      this.roundRect(ctx, lay.terminalX + 14, lay.terminalY + 12, badgeW, queueBarH - 8, 6);
      ctx.fill();
      this.drawColorSymbol(ctx, lay.terminalX + 27, cy, 4.2, fTheme.symbol, fTheme.text);
      ctx.fillStyle = fTheme.text;
      ctx.font = '700 11px "JetBrains Mono", "Noto Sans SC", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${fTheme.routeCode} ×${frontBatchCount}`, lay.terminalX + 36, cy + 0.5);
      startX = lay.terminalX + 24 + badgeW;
    } else {
      ctx.fillStyle = '#059669';
      this.roundRect(ctx, lay.terminalX + 14, lay.terminalY + 12, 54, queueBarH - 8, 6);
      ctx.fill();
      ctx.fillStyle = '#FAF9F5';
      ctx.font = '700 11px "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('已清零', lay.terminalX + 41, cy);
    }

    // Draw waiting commuter queue
    const maxVisible = Math.min(
      this.visualQueue.length,
      Math.max(4, Math.floor((lay.terminalX + lay.terminalW - startX - 58) / 17))
    );

    for (let i = 0; i < maxVisible; i++) {
      const pColor = this.visualQueue[i];
      const theme = BUS_THEMES[pColor];
      const px = startX + i * 17;
      const bob = i === 0 ? Math.sin(this.elapsed * 6) * 1.8 : 0;

      // Subtle shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.beginPath();
      ctx.ellipse(px, cy + 7, 6.5, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Shoulders
      ctx.fillStyle = theme.fill;
      ctx.beginPath();
      ctx.arc(px, cy + bob, i === 0 ? 8 : 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = i === 0 ? '#1C232B' : 'rgba(255,255,255,0.85)';
      ctx.lineWidth = i === 0 ? 2 : 1.3;
      ctx.stroke();

      // Head dot / route symbol on front passenger
      if (i === 0) {
        this.drawColorSymbol(ctx, px, cy + bob, 3.6, theme.symbol, theme.text);
      } else {
        ctx.fillStyle = '#FAF9F5';
        ctx.beginPath();
        ctx.arc(px, cy - 1.2 + bob, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Remaining count at right end of queue strip
    if (this.visualQueue.length > 0 && frontColor) {
      const theme = BUS_THEMES[frontColor];
      const rightX = lay.terminalX + lay.terminalW - 18;
      ctx.fillStyle = theme.fill;
      ctx.font = '700 12px "JetBrains Mono", "Noto Sans SC", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`余${this.visualQueue.length}人`, rightX, cy);
    } else {
      ctx.fillStyle = '#059669';
      ctx.font = '700 12px "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('全部乘客已安全发车', lay.terminalX + lay.terminalW / 2 + 20, cy);
    }

    // Draw Boarding Bays
    const isWarning = state.bays.filter((b) => b === null).length === 1 && state.passengers.length > 0;

    for (let i = 0; i < lay.bayPositions.length; i++) {
      const slot = lay.bayPositions[i];
      const parked = this.visualBays[i];
      const isEmergencySlot = i >= 4;

      // Asphalt bay pocket
      ctx.fillStyle = parked ? '#343C46' : isWarning ? '#443832' : '#3C454F';
      this.roundRect(ctx, slot.x, slot.y, slot.w, slot.h, 8);
      ctx.fill();

      // Bay border (golden dashed for VIP bay, amber pulse when down to last bay)
      ctx.strokeStyle = isEmergencySlot
        ? '#F59E0B'
        : !parked && isWarning
          ? '#F97316'
          : 'rgba(244, 241, 232, 0.35)';
      ctx.lineWidth = isEmergencySlot ? 2 : 1.5;
      ctx.stroke();

      if (!parked || !parked.arrived) {
        // Empty bay label
        ctx.fillStyle = isEmergencySlot ? '#FBBF24' : 'rgba(244, 241, 232, 0.52)';
        ctx.font = '700 11px "JetBrains Mono", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isEmergencySlot ? 'VIP泊位' : `P${i + 1}`, slot.x + slot.w / 2, slot.y + slot.h / 2);
      } else {
        // Draw parked bus horizontally neatly inside bay
        const bw = Math.min(slot.w - 10, parked.length === 4 ? 64 : parked.length === 3 ? 58 : 50);
        const bh = Math.min(slot.h - 14, 28);
        this.drawStylizedBus(
          ctx,
          slot.x + slot.w / 2,
          slot.y + slot.h / 2 - 4,
          bw,
          bh,
          0,
          parked.color,
          parked.capacity,
          parked.boarded,
          false,
          false,
          false,
          parked.length === 4
        );

        // Numeric boarding progress underneath parked bus
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(
          `${parked.boarded}/${parked.capacity}`,
          slot.x + slot.w / 2,
          slot.y + slot.h - 2
        );
      }
    }

    ctx.restore();
  }

  private drawDepotGrid(ctx: CanvasRenderingContext2D, lay: BoardLayout, state: PuzzleState): void {
    // Depot asphalt island
    ctx.save();
    ctx.fillStyle = '#38414B';
    this.roundRect(ctx, lay.gridX, lay.gridY, lay.gridW, lay.gridH, 12);
    ctx.fill();

    // Concrete perimeter curb
    ctx.strokeStyle = '#C9C4B8';
    ctx.lineWidth = 3;
    this.roundRect(ctx, lay.gridX, lay.gridY, lay.gridW, lay.gridH, 12);
    ctx.stroke();

    // Painted bay cell grid markings
    ctx.strokeStyle = 'rgba(244, 241, 232, 0.14)';
    ctx.lineWidth = 1;
    for (let c = 1; c < state.cols; c++) {
      const x = lay.gridX + c * lay.cellSize;
      ctx.beginPath();
      ctx.moveTo(x, lay.gridY + 6);
      ctx.lineTo(x, lay.gridY + lay.gridH - 6);
      ctx.stroke();
    }
    for (let r = 1; r < state.rows; r++) {
      const y = lay.gridY + r * lay.cellSize;
      ctx.beginPath();
      ctx.moveTo(lay.gridX + 6, y);
      ctx.lineTo(lay.gridX + lay.gridW - 6, y);
      ctx.stroke();
    }

    // Roadwork obstacles (construction hazard barrier + cones)
    for (const obs of state.obstacles) {
      const x = lay.gridX + obs.col * lay.cellSize;
      const y = lay.gridY + obs.row * lay.cellSize;
      const pad = lay.cellSize * 0.14;
      const size = lay.cellSize - pad * 2;

      ctx.save();
      ctx.fillStyle = '#272E36';
      this.roundRect(ctx, x + pad, y + pad, size, size, 7);
      ctx.fill();

      // Diagonal amber/charcoal construction stripes
      ctx.save();
      this.roundRect(ctx, x + pad + 2, y + pad + 2, size - 4, size - 4, 5);
      ctx.clip();
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(x + pad, y + pad, size, size);
      ctx.strokeStyle = '#1E242B';
      ctx.lineWidth = 6;
      for (let d = -size; d < size * 2; d += 14) {
        ctx.beginPath();
        ctx.moveTo(x + pad + d, y + pad);
        ctx.lineTo(x + pad + d - size, y + pad + size);
        ctx.stroke();
      }
      ctx.restore();

      // Center safety cone icon
      const cx = x + lay.cellSize / 2;
      const cy = y + lay.cellSize / 2;
      ctx.fillStyle = '#EA580C';
      ctx.beginPath();
      ctx.arc(cx, cy, lay.cellSize * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx, cy, lay.cellSize * 0.07, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Underground Depot Tunnels
    for (const tun of state.tunnels) {
      const x = lay.gridX + tun.col * lay.cellSize;
      const y = lay.gridY + tun.row * lay.cellSize;
      const pad = 4;
      const size = lay.cellSize - pad * 2;
      const cx = x + lay.cellSize / 2;
      const cy = y + lay.cellSize / 2;

      ctx.save();
      ctx.fillStyle = '#181E24';
      this.roundRect(ctx, x + pad, y + pad, size, size, 8);
      ctx.fill();
      ctx.strokeStyle = tun.queue.length > 0 ? '#F59E0B' : '#64748B';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Directional portal lip
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(dirToAngle(tun.dir));
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(size * 0.36, 0);
      ctx.lineTo(size * 0.14, -7);
      ctx.lineTo(size * 0.14, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Queue counter badge inside tunnel
      if (tun.queue.length > 0) {
        const nextTheme = BUS_THEMES[tun.queue[0].color];
        ctx.fillStyle = nextTheme.fill;
        ctx.beginPath();
        ctx.arc(cx - 4, cy, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = nextTheme.text;
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${tun.queue.length}`, cx - 4, cy + 0.5);
      } else {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '700 10px "Noto Sans SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('空', cx - 3, cy);
      }
      ctx.restore();
    }

    // Hover exit trajectory preview line
    if (this.hoveredBusId) {
      const hovered = state.gridBuses.find((b) => b.id === this.hoveredBusId);
      if (hovered) {
        const check = canBusExit(state, hovered.id);
        this.drawExitPreview(ctx, hovered, check.canExit, check.blockerCell, lay);
      }
    }

    // Draw all parked buses inside the depot grid
    for (const bus of state.gridBuses) {
      const center = this.getBusCenter(bus, lay);
      let ox = 0;
      let oy = 0;
      let scale = 1;
      let flashWhite = false;

      // Apply blocked lunge/recoil effect
      const bump = this.bumpEffects.find((e) => e.busId === bus.id);
      if (bump) {
        const t = bump.timer / bump.duration;
        const lunge = Math.sin(t * Math.PI) * 9;
        if (bump.dir === 'RIGHT') ox += lunge;
        if (bump.dir === 'LEFT') ox -= lunge;
        if (bump.dir === 'DOWN') oy += lunge;
        if (bump.dir === 'UP') oy -= lunge;
      }

      // Flash blocking bus briefly when bumped
      const isBlocker = this.bumpEffects.some(
        (e) => e.blockerBusId === bus.id && e.timer < 0.12
      );
      if (isBlocker) flashWhite = true;

      // Apply tunnel spawn emerge animation
      const sp = this.spawnAnims.find((s) => s.busId === bus.id);
      if (sp) {
        const t = Math.min(1, sp.timer / sp.duration);
        const ease = 1 - Math.pow(1 - t, 3);
        scale = 0.65 + ease * 0.35;
        const slide = (1 - ease) * lay.cellSize * 0.7;
        if (sp.dir === 'RIGHT') ox -= slide;
        if (sp.dir === 'LEFT') ox += slide;
        if (sp.dir === 'DOWN') oy -= slide;
        if (sp.dir === 'UP') oy += slide;
      }

      const isHovered = this.hoveredBusId === bus.id;
      const isHinted = this.hintBusId === bus.id;

      const bw = bus.length * lay.cellSize - 10;
      const bh = lay.cellSize - 12;

      ctx.save();
      ctx.translate(center.x + ox, center.y + oy);
      if (scale !== 1) ctx.scale(scale, scale);

      this.drawStylizedBus(
        ctx,
        0,
        0,
        bw,
        bh,
        dirToAngle(bus.dir),
        bus.color,
        bus.capacity,
        0,
        isHovered,
        isHinted,
        flashWhite,
        bus.length === 4
      );
      ctx.restore();
    }

    ctx.restore();
  }

  private drawExitPreview(
    ctx: CanvasRenderingContext2D,
    bus: BusSpec,
    canExit: boolean,
    blockerCell: { col: number; row: number } | undefined,
    lay: BoardLayout
  ): void {
    const start = this.getBusFrontPoint(bus, lay);
    let endX = start.x;
    let endY = start.y;

    if (canExit) {
      if (bus.dir === 'RIGHT') endX = lay.brtRight;
      if (bus.dir === 'LEFT') endX = lay.brtLeft;
      if (bus.dir === 'DOWN') endY = lay.brtBottom;
      if (bus.dir === 'UP') endY = lay.brtTop;
    } else if (blockerCell) {
      const bx = lay.gridX + (blockerCell.col + 0.5) * lay.cellSize;
      const by = lay.gridY + (blockerCell.row + 0.5) * lay.cellSize;
      endX = bus.dir === 'LEFT' || bus.dir === 'RIGHT' ? bx : start.x;
      endY = bus.dir === 'UP' || bus.dir === 'DOWN' ? by : start.y;
    }

    ctx.save();
    ctx.strokeStyle = canExit ? 'rgba(52, 211, 153, 0.75)' : 'rgba(248, 113, 113, 0.72)';
    ctx.lineWidth = 4;
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = -this.elapsed * 28;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    if (!canExit && blockerCell) {
      ctx.setLineDash([]);
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(endX, endY, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawTransitBuses(ctx: CanvasRenderingContext2D, lay: BoardLayout): void {
    for (const tb of this.transitBuses) {
      const bw = Math.min(82, tb.length * Math.min(lay.cellSize * 0.72, 34));
      const bh = Math.min(30, lay.cellSize * 0.56);
      this.drawStylizedBus(
        ctx,
        tb.x,
        tb.y,
        bw,
        bh,
        tb.angle,
        tb.color,
        tb.capacity,
        tb.boarded,
        false,
        false,
        false,
        tb.length === 4
      );
    }
  }

  private drawHoppingPassengers(ctx: CanvasRenderingContext2D): void {
    for (const hp of this.hoppingPassengers) {
      if (hp.progress < 0) continue;
      const t = Math.min(1, hp.progress);
      const x = lerp(hp.startX, hp.targetX, t);
      const y = lerp(hp.startY, hp.targetY, t) - Math.sin(t * Math.PI) * 26;
      const theme = BUS_THEMES[hp.color];

      ctx.save();
      ctx.fillStyle = theme.fill;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawStylizedBus(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    angle: number,
    color: BusColor,
    capacity: number,
    boarded: number,
    isHovered: boolean,
    isHinted: boolean,
    flashWhite: boolean,
    isArticulated: boolean
  ): void {
    const theme = BUS_THEMES[color];
    const hw = width / 2;
    const hh = height / 2;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Hint golden aura pulse
    if (isHinted) {
      const pulse = 0.55 + Math.sin(this.elapsed * 7) * 0.45;
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.45 + pulse * 0.55})`;
      ctx.lineWidth = 4;
      this.roundRect(ctx, -hw - 5, -hh - 5, width + 10, height + 10, 12);
      ctx.stroke();
    } else if (isHovered) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2.5;
      this.roundRect(ctx, -hw - 3, -hh - 3, width + 6, height + 6, 10);
      ctx.stroke();
    }

    // Contact shadow
    ctx.fillStyle = 'rgba(15, 23, 36, 0.34)';
    this.roundRect(ctx, -hw + 2, -hh + 4, width, height, 8);
    ctx.fill();

    // Main bus chassis
    ctx.fillStyle = flashWhite ? '#FFFFFF' : theme.fill;
    this.roundRect(ctx, -hw, -hh, width, height, 8);
    ctx.fill();

    // Subtle dark trim border
    ctx.strokeStyle = theme.dark;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Articulated bus bellows joint in middle
    if (isArticulated) {
      ctx.fillStyle = '#1F2937';
      ctx.fillRect(-5, -hh + 1, 10, height - 2);
      ctx.strokeStyle = '#4B5563';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-2, -hh + 2);
      ctx.lineTo(-2, hh - 2);
      ctx.moveTo(2, -hh + 2);
      ctx.lineTo(2, hh - 2);
      ctx.stroke();
    }

    // Raised roof panel
    const roofPad = 4;
    ctx.fillStyle = flashWhite ? '#FEE2E2' : theme.roof;
    this.roundRect(ctx, -hw + 6, -hh + roofPad, width - 17, height - roofPad * 2, 5);
    ctx.fill();

    // Front panoramic windshield
    ctx.fillStyle = '#1E293B';
    this.roundRect(ctx, hw - 11, -hh + 3, 7, height - 6, 2.5);
    ctx.fill();
    // Windshield reflection gleam
    ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.fillRect(hw - 9.5, -hh + 5, 2, height - 10);

    // Warm headlights at front bumper
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(hw - 2, -hh + 3, 2.5, 4);
    ctx.fillRect(hw - 2, hh - 7, 2.5, 4);

    // Red taillights at rear
    ctx.fillStyle = '#FCA5A5';
    ctx.fillRect(-hw, -hh + 3.5, 2, 3.5);
    ctx.fillRect(-hw, hh - 7, 2, 3.5);

    // Side mirrors near front
    ctx.fillStyle = theme.dark;
    ctx.fillRect(hw - 7, -hh - 2.5, 3.5, 2.5);
    ctx.fillRect(hw - 7, hh, 3.5, 2.5);

    // Forward direction chevron on roof (clearly communicates travel direction)
    ctx.fillStyle = theme.text;
    ctx.globalAlpha = 0.92;
    const arrowX = hw - 18;
    ctx.beginPath();
    ctx.moveTo(arrowX + 5, 0);
    ctx.lineTo(arrowX - 2, -5.5);
    ctx.lineTo(arrowX - 2, 5.5);
    ctx.closePath();
    ctx.fill();

    // Distinct shape emblem + seat capacity badge on roof (accessible, upright text)
    ctx.save();
    ctx.translate(-5, 0);
    ctx.rotate(-angle); // Keep symbol & capacity readable regardless of heading
    const badgeR = Math.min(10.5, height * 0.34);
    ctx.fillStyle = 'rgba(17, 24, 39, 0.42)';
    ctx.beginPath();
    ctx.arc(0, 0, badgeR, 0, Math.PI * 2);
    ctx.fill();

    if (boarded > 0) {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${Math.max(9, Math.round(badgeR * 0.95))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${boarded}/${capacity}`, 0, 0.5);
    } else {
      this.drawColorSymbol(ctx, 0, -3.2, 3.4, theme.symbol, '#FFFFFF');
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${capacity}`, 0, 5.2);
    }
    ctx.restore();

    ctx.restore();
  }

  private drawColorSymbol(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    symbol: 'circle' | 'triangle' | 'square' | 'diamond' | 'star',
    color: string
  ): void {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    if (symbol === 'circle') {
      ctx.arc(x, y, r, 0, Math.PI * 2);
    } else if (symbol === 'square') {
      ctx.rect(x - r, y - r, r * 2, r * 2);
    } else if (symbol === 'diamond') {
      ctx.moveTo(x, y - r * 1.15);
      ctx.lineTo(x + r * 1.15, y);
      ctx.lineTo(x, y + r * 1.15);
      ctx.lineTo(x - r * 1.15, y);
      ctx.closePath();
    } else if (symbol === 'triangle') {
      ctx.moveTo(x, y - r * 1.15);
      ctx.lineTo(x + r * 1.1, y + r * 0.95);
      ctx.lineTo(x - r * 1.1, y + r * 0.95);
      ctx.closePath();
    } else {
      // 5-point star
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r * 1.2 : r * 0.52;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const px = x + Math.cos(a) * rad;
        const py = y + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  }

  private drawBoulevardTrees(ctx: CanvasRenderingContext2D, lay: BoardLayout): void {
    for (const tree of this.trees) {
      const tx = tree.rx * lay.width;
      const ty = tree.ry * lay.height;

      // Skip trees that would overlap the central road/terminal cluster
      if (
        tx > lay.civLeft - lay.roadWidth * 0.9 &&
        tx < lay.civRight + lay.roadWidth * 0.9 &&
        ty > lay.terminalY - 24 &&
        ty < lay.civBottom + lay.roadWidth * 0.9
      ) {
        continue;
      }

      const swayX = Math.sin(this.elapsed * 1.4 + tree.phase) * 1.8;
      const swayY = Math.cos(this.elapsed * 1.1 + tree.phase) * 1.2;

      // Tree shadow
      ctx.fillStyle = 'rgba(28, 35, 43, 0.14)';
      ctx.beginPath();
      ctx.arc(tx + 4, ty + 6, tree.radius, 0, Math.PI * 2);
      ctx.fill();

      // Main foliage crown
      ctx.fillStyle = tree.tone;
      ctx.beginPath();
      ctx.arc(tx + swayX, ty + swayY, tree.radius, 0, Math.PI * 2);
      ctx.fill();

      // Sunlit crown highlight
      ctx.fillStyle = 'rgba(236, 245, 224, 0.35)';
      ctx.beginPath();
      ctx.arc(
        tx + swayX - tree.radius * 0.25,
        ty + swayY - tree.radius * 0.25,
        tree.radius * 0.48,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
}
