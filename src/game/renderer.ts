import { SequentialBoardingSim } from './boardingSim';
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

export interface BaySlot {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  angle: number;
  unlocked: boolean;
}

export interface BoardLayout {
  width: number;
  height: number;
  isMobile: boolean;
  /** Top cozy townhouse facade height */
  buildingBottom: number;
  /** Sidewalk plaza strip where passengers queue */
  sidewalkTop: number;
  sidewalkBottom: number;
  /** Dark asphalt boarding curb strip with angled P/+ bays */
  asphaltTop: number;
  asphaltBottom: number;
  /** Passenger emergence doorway on right side of townhouse */
  doorX: number;
  doorY: number;
  /** Left-side bus stop signpost center */
  signX: number;
  signY: number;
  /** Front-most passenger waiting spot at left end of sidewalk */
  queueFrontX: number;
  queueY: number;
  /** Parking lot concrete grid geometry */
  cellSize: number;
  gridX: number;
  gridY: number;
  gridW: number;
  gridH: number;
  /** Perimeter driving lane centerlines for buses exiting parking lot */
  laneLeft: number;
  laneRight: number;
  laneTop: number;
  laneBottom: number;
  /** Angled boarding bays (both unlocked P bays and locked + VIP bays) */
  baySlots: BaySlot[];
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
  exhaustTimer: number;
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
  darkColor: string;
  length: number;
  width: number;
  x: number;
  speed: number;
  maxSpeed: number;
  dir: 1 | -1;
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
  grow: number;
}

export interface SpotlightRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RendererCallbacks {
  onBusClick: (busId: string) => void;
  onUnlockBayClick?: () => void;
  onSignalLabelChange?: (label: string) => void;
  onPassengerBoarded?: (boardedNow: number, remainingVisible: number) => void;
  onBusDeparted?: () => void;
  onAllSettled?: () => void;
  onLayoutChange?: () => void;
}

const MAX_PARTICLES = 220;
const BAY_TILT_RAD = (-20 * Math.PI) / 180;

const CIV_CAR_STYLES = [
  { color: '#38BDF8', roofColor: '#7DD3FC', darkColor: '#0369A1' },
  { color: '#FACC15', roofColor: '#FEF08A', darkColor: '#A16207' },
  { color: '#FB7185', roofColor: '#FDA4AF', darkColor: '#BE123C' },
  { color: '#A78BFA', roofColor: '#DDD6FE', darkColor: '#5B21B6' },
  { color: '#4ADE80', roofColor: '#BBF7D0', darkColor: '#15803D' },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  const diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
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
  private hoveredLockedBay = false;
  private speedMultiplier = 1;
  private colorblindMode = false;
  private trafficDensity: 'low' | 'medium' | 'high' = 'medium';

  private layout: BoardLayout | null = null;
  private bgCache: HTMLCanvasElement | null = null;
  private dpr = 1;
  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;

  // Juice: hitstop & camera trauma
  private hitstopTimer = 0;
  private trauma = 0;

  // Traffic signal state (controls perimeter boulevard traffic)
  private lightPhase: 'NS_GREEN' | 'NS_YELLOW' | 'EW_GREEN' | 'EW_YELLOW' = 'NS_GREEN';
  private lightTimer = 0;
  private priorityWaveTimer = 0;
  private lastEmittedSignalLabel = '';

  // Visual entities & sequential boarding simulator
  private transitBuses: TransitBusAnim[] = [];
  private boardingSim = new SequentialBoardingSim();
  private wasBusy = false;
  private bumpEffects: BumpEffect[] = [];
  private spawnAnims: SpawnAnim[] = [];
  private trafficCars: TrafficCar[] = [];
  private parkedExhaustTimer = 0;

  // Zero-GC pooled particle ring buffer
  private particles: Particle[] = [];
  private particleCursor = 0;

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
        size: 4,
        color: '#FFFFFF',
        alpha: 1,
        life: 0,
        maxLife: 0.5,
        grow: 4,
      });
    }

    this.initTrafficCars('medium');
    this.bindEvents();
    this.handleResize();
    this.startLoop();
  }

  private initTrafficCars(density: 'low' | 'medium' | 'high'): void {
    const count = density === 'low' ? 3 : density === 'medium' ? 4 : 5;
    this.trafficCars = [];
    for (let i = 0; i < count; i++) {
      const s = CIV_CAR_STYLES[i % CIV_CAR_STYLES.length];
      this.trafficCars.push({
        id: i,
        color: s.color,
        roofColor: s.roofColor,
        darkColor: s.darkColor,
        length: 42,
        width: 24,
        x: i * 320 + 60,
        speed: 68,
        maxSpeed: 76 + (i % 3) * 14,
        dir: 1,
      });
    }
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    if (phase !== 'playing') {
      this.hoveredBusId = null;
      this.hoveredLockedBay = false;
      this.canvas.style.cursor = 'default';
    }
  }

  public setSpeedMultiplier(mult: 1 | 2): void {
    this.speedMultiplier = mult;
  }

  public setColorblindMode(enabled: boolean): void {
    this.colorblindMode = enabled;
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

  private emitSignalLabelIfChanged(): void {
    const label = this.getTrafficLightLabel();
    if (label !== this.lastEmittedSignalLabel) {
      this.lastEmittedSignalLabel = label;
      this.callbacks.onSignalLabelChange?.(label);
    }
  }

  public triggerSignalPriority(): void {
    this.priorityWaveTimer = 6.0;
    this.lightPhase =
      this.lightPhase === 'NS_GREEN' || this.lightPhase === 'NS_YELLOW' ? 'EW_GREEN' : 'NS_GREEN';
    this.lightTimer = 0;
    this.emitSignalLabelIfChanged();
  }

  public getTrafficLightLabel(): string {
    if (this.priorityWaveTimer > 0) return '绿波优先';
    return this.lightPhase === 'NS_GREEN' || this.lightPhase === 'NS_YELLOW'
      ? '南北放行'
      : '东西放行';
  }

  public getSpotlightRect(
    target: 'terminal' | 'depot' | { busId: string }
  ): SpotlightRect | null {
    const lay = this.layout;
    if (!lay) return null;
    const rect = this.canvas.getBoundingClientRect();

    if (target === 'terminal') {
      const leftPad = Math.max(12, lay.signX - 42);
      const rightPad = Math.min(lay.width - 12, lay.doorX + 46);
      return {
        x: rect.left + leftPad,
        y: rect.top + lay.sidewalkTop - 6,
        w: Math.max(240, rightPad - leftPad),
        h: lay.asphaltBottom - lay.sidewalkTop + 12,
      };
    }
    if (target === 'depot') {
      return {
        x: rect.left + lay.gridX - 10,
        y: rect.top + lay.gridY - 10,
        w: lay.gridW + 20,
        h: lay.gridH + 20,
      };
    }
    if (!this.puzzleState) return null;
    const bus = this.puzzleState.gridBuses.find((b) => b.id === target.busId);
    if (!bus) return null;
    const horiz = bus.dir === 'LEFT' || bus.dir === 'RIGHT';
    const x = lay.gridX + bus.col * lay.cellSize;
    const y = lay.gridY + bus.row * lay.cellSize;
    const w = (horiz ? bus.length : 1) * lay.cellSize;
    const h = (horiz ? 1 : bus.length) * lay.cellSize;
    return {
      x: rect.left + x - 6,
      y: rect.top + y - 6,
      w: w + 12,
      h: h + 12,
    };
  }

  public hasActiveDispatchOrBoarding(): boolean {
    const anyToBay = this.transitBuses.some((tb) => tb.kind === 'to_bay');
    return anyToBay || this.boardingSim.hasActiveMotion();
  }

  public syncPuzzleState(state: PuzzleState, resetAnimations = true): void {
    this.puzzleState = state;
    this.computeLayout();

    if (resetAnimations) {
      this.transitBuses = [];
      this.bumpEffects = [];
      this.spawnAnims = [];
      this.wasBusy = false;
      this.boardingSim.reset(
        state.passengers,
        state.bays.map((b) =>
          b
            ? {
                bayIndex: b.bayIndex,
                busId: b.busId,
                color: b.color,
                length: b.length,
                capacity: b.capacity,
                boarded: b.boarded,
                inFlight: 0,
                departTimer: null,
              }
            : null
        )
      );
    } else {
      this.boardingSim.ensureBayCount(state.bayCount);
    }
  }

  public triggerBlockedFeedback(bus: BusSpec, blockerBusId?: string): void {
    this.hitstopTimer = 0.045;
    this.trauma = Math.min(1, this.trauma + 0.42);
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
      this.spawnParticles(front.x, front.y, 8, '#FB7185', 70, 0.34, 2);
      this.spawnParticles(front.x, front.y, 6, '#FDE047', 52, 0.28, 2);
    }
  }

  public triggerBusDispatchAnimation(
    bus: BusSpec,
    bayIndex: number,
    nextState: PuzzleState,
    spawnedBuses: BusSpec[]
  ): void {
    this.puzzleState = nextState;
    this.computeLayout();
    const lay = this.layout;
    if (!lay) return;

    this.boardingSim.ensureBayCount(nextState.bayCount);
    this.wasBusy = true;

    for (const sb of spawnedBuses) {
      this.spawnAnims.push({
        busId: sb.id,
        timer: 0,
        duration: 0.32,
        dir: sb.dir,
      });
      const pt = this.getBusCenter(sb, lay);
      this.spawnParticles(pt.x, pt.y, 8, '#FFFFFF', 44, 0.38, 6);
    }

    const startPt = this.getBusCenter(bus, lay);
    const waypoints = this.buildDispatchWaypoints(bus, bayIndex, lay);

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
      speed: 120,
      maxSpeed: 430,
      exhaustTimer: 0,
    });

    const tail = this.getBusRearPoint(bus, lay);
    this.spawnParticles(tail.x, tail.y, 7, 'rgba(255,255,255,0.88)', 36, 0.42, 7);
  }

  private launchDepartingBus(
    bus: Pick<ParkedBus, 'busId' | 'color' | 'length' | 'capacity'>,
    bayIndex: number,
    lay: BoardLayout
  ): void {
    const slot = lay.baySlots[bayIndex];
    if (!slot) return;
    const waypoints: Point[] = [
      { x: slot.cx - 28, y: lay.asphaltBottom - 16 },
      { x: -120, y: lay.asphaltBottom - 16 },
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
      x: slot.cx,
      y: slot.cy,
      angle: Math.PI + BAY_TILT_RAD,
      speed: 110,
      maxSpeed: 500,
      exhaustTimer: 0,
    });
    const theme = BUS_THEMES[bus.color];
    this.spawnParticles(slot.cx, slot.cy, 12, theme.roof, 105, 0.52, 4);
    this.spawnParticles(slot.cx, slot.cy, 10, '#FDE047', 90, 0.48, 3);
    this.spawnParticles(slot.cx + 18, slot.cy + 16, 8, 'rgba(255,255,255,0.9)', 45, 0.5, 9);
  }

  private buildDispatchWaypoints(bus: BusSpec, bayIndex: number, lay: BoardLayout): Point[] {
    const start = this.getBusCenter(bus, lay);
    const slot = lay.baySlots[bayIndex];
    const targetX = slot ? slot.cx : lay.width / 2;
    const targetY = slot ? slot.cy : (lay.asphaltTop + lay.asphaltBottom) / 2;
    const approachY = lay.laneTop;
    const pts: Point[] = [];

    if (bus.dir === 'UP') {
      pts.push({ x: start.x, y: approachY });
      pts.push({ x: targetX, y: approachY });
      pts.push({ x: targetX, y: targetY });
    } else if (bus.dir === 'LEFT') {
      pts.push({ x: lay.laneLeft, y: start.y });
      pts.push({ x: lay.laneLeft, y: approachY });
      pts.push({ x: targetX, y: approachY });
      pts.push({ x: targetX, y: targetY });
    } else if (bus.dir === 'RIGHT') {
      pts.push({ x: lay.laneRight, y: start.y });
      pts.push({ x: lay.laneRight, y: approachY });
      pts.push({ x: targetX, y: approachY });
      pts.push({ x: targetX, y: targetY });
    } else {
      const goLeft = start.x <= lay.gridX + lay.gridW / 2;
      pts.push({ x: start.x, y: lay.laneBottom });
      if (goLeft) {
        pts.push({ x: lay.laneLeft, y: lay.laneBottom });
        pts.push({ x: lay.laneLeft, y: approachY });
      } else {
        pts.push({ x: lay.laneRight, y: lay.laneBottom });
        pts.push({ x: lay.laneRight, y: approachY });
      }
      pts.push({ x: targetX, y: approachY });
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
    maxLife: number,
    grow = 4
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.3 + Math.random() * 0.75);
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 8;
      p.y = y + (Math.random() - 0.5) * 8;
      p.vx = Math.cos(a) * spd;
      p.vy = Math.sin(a) * spd;
      p.size = 3 + Math.random() * 4.5;
      p.color = color;
      p.alpha = 0.92;
      p.life = 0;
      p.maxLife = maxLife * (0.7 + Math.random() * 0.5);
      p.grow = grow;
    }
  }

  public computeLayout(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(320, rect.width);
    const height = Math.max(520, rect.height);
    const isMobile = width < 640;

    const cols = this.puzzleState?.cols ?? 5;
    const rows = this.puzzleState?.rows ?? 5;
    const bayCount = this.puzzleState?.bayCount ?? 4;
    const maxBays = Math.max(bayCount, this.puzzleState?.maxBays ?? 5);

    // Band 1: Cozy brick townhouse facade + stone sidewalk plaza
    const buildingBottom = Math.round(Math.min(118, Math.max(76, height * 0.125)));
    const sidewalkH = isMobile ? 54 : 62;
    const sidewalkTop = buildingBottom;
    const sidewalkBottom = sidewalkTop + sidewalkH;

    // Band 2: Dark asphalt boarding curb with angled P / + bays
    const asphaltH = isMobile ? 86 : 102;
    const asphaltTop = sidewalkBottom;
    const asphaltBottom = asphaltTop + asphaltH;

    // Band 3: Clean concrete parking lot arena
    const bottomHudMargin = isMobile ? 96 : 104;
    const lotTopPad = isMobile ? 22 : 28;
    const sidePad = isMobile ? 26 : 56;
    const availW = width - sidePad * 2;
    const availH = height - asphaltBottom - bottomHudMargin - lotTopPad;

    const cellSize = Math.max(
      34,
      Math.min(72, Math.floor(Math.min(availW / cols, availH / rows)))
    );
    const gridW = cellSize * cols;
    const gridH = cellSize * rows;
    const gridX = Math.floor((width - gridW) / 2);
    const gridY = Math.floor(asphaltBottom + lotTopPad + Math.max(0, (availH - gridH) / 2));

    const laneGap = Math.max(22, Math.min(34, cellSize * 0.52));
    const laneLeft = Math.max(24, gridX - laneGap);
    const laneRight = Math.min(width - 24, gridX + gridW + laneGap);
    const laneTop = asphaltBottom - 16;
    const laneBottom = Math.min(height - bottomHudMargin + 10, gridY + gridH + laneGap * 0.85);

    // Sidewalk landmarks: bus-stop sign on left, arched doorway on right
    const stageSpan = Math.min(width - 32, Math.max(gridW + 140, isMobile ? 350 : 580));
    const stageLeft = (width - stageSpan) / 2;
    const stageRight = stageLeft + stageSpan;

    const signX = stageLeft + (isMobile ? 28 : 42);
    const signY = sidewalkTop + sidewalkH * 0.44;
    const doorX = stageRight - (isMobile ? 28 : 46);
    const doorY = buildingBottom - 4;
    const queueFrontX = signX + (isMobile ? 42 : 56);
    const queueY = sidewalkTop + sidewalkH * 0.56;

    // Angled parking bays centered along the dark asphalt curb
    const totalShownBays = Math.min(6, maxBays);
    const bayW = isMobile ? 44 : 52;
    const bayH = isMobile ? 64 : 76;
    const bayGap = isMobile ? 12 : 18;
    const baysTotalW = totalShownBays * bayW + (totalShownBays - 1) * bayGap;
    const bayStartX = (width - baysTotalW) / 2;
    const bayCenterY = asphaltTop + asphaltH * 0.5;

    const baySlots: BaySlot[] = Array.from({ length: totalShownBays }, (_, idx) => {
      const cx = bayStartX + idx * (bayW + bayGap) + bayW / 2;
      return {
        x: cx - bayW / 2,
        y: bayCenterY - bayH / 2,
        w: bayW,
        h: bayH,
        cx,
        cy: bayCenterY,
        angle: BAY_TILT_RAD,
        unlocked: idx < bayCount,
      };
    });

    this.layout = {
      width,
      height,
      isMobile,
      buildingBottom,
      sidewalkTop,
      sidewalkBottom,
      asphaltTop,
      asphaltBottom,
      doorX,
      doorY,
      signX,
      signY,
      queueFrontX,
      queueY,
      cellSize,
      gridX,
      gridY,
      gridW,
      gridH,
      laneLeft,
      laneRight,
      laneTop,
      laneBottom,
      baySlots,
    };

    this.rebuildBackgroundCache();
    this.callbacks.onLayoutChange?.();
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
    this.drawStaticDioramaBackdrop(bctx, lay);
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

  private hitTestLockedBay(pt: Point): boolean {
    if (!this.layout || !this.puzzleState) return false;
    if (this.puzzleState.extraBayUsed || this.puzzleState.bayCount >= this.puzzleState.maxBays) {
      return false;
    }
    for (const slot of this.layout.baySlots) {
      if (slot.unlocked) continue;
      if (
        pt.x >= slot.x - 4 &&
        pt.x <= slot.x + slot.w + 4 &&
        pt.y >= slot.y - 4 &&
        pt.y <= slot.y + slot.h + 4
      ) {
        return true;
      }
    }
    return false;
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return;
    const pt = this.screenToWorld(e.clientX, e.clientY);
    const hit = this.hitTestBus(pt);
    this.hoveredBusId = hit ? hit.id : null;
    this.hoveredLockedBay = !hit && this.hitTestLockedBay(pt);
    this.canvas.style.cursor = hit || this.hoveredLockedBay ? 'pointer' : 'default';
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing' || e.button !== 0) return;
    const pt = this.screenToWorld(e.clientX, e.clientY);
    const hit = this.hitTestBus(pt);
    if (hit) {
      this.callbacks.onBusClick(hit.id);
      return;
    }
    if (this.hitTestLockedBay(pt)) {
      this.callbacks.onUnlockBayClick?.();
    }
  };

  private onPointerLeave = (): void => {
    this.hoveredBusId = null;
    this.hoveredLockedBay = false;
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
    this.trauma = Math.max(0, this.trauma - dt * 2.4);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    const paused = this.phase === 'paused';
    const simDt = paused ? 0 : dt * this.speedMultiplier;

    if (simDt > 0) {
      this.updateTrafficLights(simDt);
      this.updateTrafficCars(simDt);
      this.updateTransitBuses(simDt);
      this.updateSequentialBoarding(simDt);
      this.updateParkedExhaust(simDt);
      this.updateBumpEffects(simDt);
      this.updateSpawnAnims(simDt);
      this.updateParticles(simDt);

      const busyNow = this.hasActiveDispatchOrBoarding();
      if (this.wasBusy && !busyNow) {
        this.wasBusy = false;
        this.callbacks.onAllSettled?.();
      } else if (busyNow) {
        this.wasBusy = true;
      }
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

  private updateTrafficCars(dt: number): void {
    const lay = this.layout;
    if (!lay) return;
    const redLight =
      this.priorityWaveTimer <= 0 &&
      (this.lightPhase === 'NS_GREEN' || this.lightPhase === 'NS_YELLOW');
    const stopX = lay.width * 0.14;
    const span = lay.width + 180;

    for (const car of this.trafficCars) {
      const nearStop = redLight && car.x > stopX - 52 && car.x < stopX - 10;
      if (nearStop) {
        car.speed = Math.max(0, car.speed - 220 * dt);
      } else {
        car.speed = Math.min(car.maxSpeed, car.speed + 120 * dt);
      }
      car.x += car.speed * dt;
      if (car.x > lay.width + 90) {
        car.x -= span;
      }
    }
  }

  private updateParkedExhaust(dt: number): void {
    const lay = this.layout;
    if (!lay || this.phase === 'title') return;
    this.parkedExhaustTimer += dt;
    if (this.parkedExhaustTimer < 0.28) return;
    this.parkedExhaustTimer = 0;

    for (let i = 0; i < this.boardingSim.bays.length; i++) {
      const parked = this.boardingSim.bays[i];
      const slot = lay.baySlots[i];
      if (!parked || !slot) continue;
      // Puff gentle white exhaust clouds behind rear of angled parked bus
      const rx = slot.cx + Math.sin(-slot.angle) * (slot.h * 0.42);
      const ry = slot.cy + Math.cos(-slot.angle) * (slot.h * 0.42);
      this.spawnParticles(rx, ry, 1, 'rgba(241, 245, 249, 0.72)', 18, 0.55, 8);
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

      const isFinalSeg = tb.segIdx === tb.waypoints.length - 1 && tb.kind === 'to_bay';
      const bayBusy = isFinalSeg && this.boardingSim.bays[tb.bayIndex] !== null;
      if (bayBusy) {
        tb.speed = Math.max(0, tb.speed - 400 * dt);
        continue;
      }

      const targetSpeed = isFinalSeg && dist < 58 ? Math.max(105, dist * 4.6) : tb.maxSpeed;
      tb.speed = lerp(tb.speed, targetSpeed, Math.min(1, dt * 8.5));

      // Gentle puffing exhaust while driving
      tb.exhaustTimer += dt;
      if (tb.exhaustTimer >= 0.1) {
        tb.exhaustTimer = 0;
        const rx = tb.x - Math.cos(tb.angle) * 22;
        const ry = tb.y - Math.sin(tb.angle) * 22;
        this.spawnParticles(rx, ry, 1, 'rgba(255, 255, 255, 0.72)', 16, 0.35, 6);
      }

      const step = tb.speed * dt;
      if (dist <= step || dist < 2) {
        tb.x = target.x;
        tb.y = target.y;
        tb.segIdx += 1;

        if (tb.segIdx >= tb.waypoints.length) {
          if (tb.kind === 'to_bay') {
            this.boardingSim.parkArrivedBus({
              bayIndex: tb.bayIndex,
              busId: tb.busId,
              color: tb.color,
              length: tb.length,
              capacity: tb.capacity,
              boarded: 0,
            });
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

  private updateSequentialBoarding(dt: number): void {
    const lay = this.layout;
    if (!lay) return;

    const events = this.boardingSim.step(dt);
    const remainingVisible = this.boardingSim.getRemainingVisiblePassengers();

    for (const b of events.boarded) {
      const slot = lay.baySlots[b.bayIndex];
      if (slot) {
        const theme = BUS_THEMES[b.color];
        this.spawnParticles(slot.cx, slot.cy - 6, 5, theme.roof, 52, 0.28, 2);
      }
      this.callbacks.onPassengerBoarded?.(b.boardedNow, remainingVisible);
    }

    for (const d of events.departed) {
      this.launchDepartingBus(d, d.bayIndex, lay);
      this.callbacks.onBusDeparted?.();
    }
  }

  private updateBumpEffects(dt: number): void {
    for (let i = this.bumpEffects.length - 1; i >= 0; i--) {
      const b = this.bumpEffects[i];
      b.timer += dt;
      if (b.timer >= b.duration) this.bumpEffects.splice(i, 1);
    }
  }

  private updateSpawnAnims(dt: number): void {
    for (let i = this.spawnAnims.length - 1; i >= 0; i--) {
      const s = this.spawnAnims[i];
      s.timer += dt;
      if (s.timer >= s.duration) this.spawnAnims.splice(i, 1);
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
      p.vx *= 1 - dt * 3.4;
      p.vy *= 1 - dt * 3.4;
      p.size += p.grow * dt;
      p.alpha = 1 - p.life / p.maxLife;
    }
  }

  private render(): void {
    const lay = this.layout;
    if (!lay) return;
    const ctx = this.ctx;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    if (this.trauma > 0.005) {
      const shake = this.trauma * this.trauma * 7;
      const ox = (Math.sin(this.elapsed * 58) + Math.cos(this.elapsed * 41)) * shake * 0.5;
      const oy = (Math.cos(this.elapsed * 53) - Math.sin(this.elapsed * 37)) * shake * 0.5;
      ctx.translate(ox, oy);
    }

    // 1. Cached static European brick townhouse facade + stone sidewalk + dark asphalt curb + pale concrete lot
    if (this.bgCache) {
      ctx.drawImage(this.bgCache, 0, 0, lay.width, lay.height);
    } else {
      this.drawStaticDioramaBackdrop(ctx, lay);
    }

    // 2. Live Traffic Signal post at left edge of curb + cruising background cars on Title Screen
    this.drawCurbTrafficSignal(ctx, lay);
    if (this.phase === 'title') {
      this.drawTitleCurbTraffic(ctx, lay);
    }

    // 3. Angled P / + Boarding Bays on dark asphalt curb
    this.drawBoardingBays(ctx, lay);

    // 4. Blue square bus-stop signpost with live remaining passenger count + L-shaped 3D peg-doll queue
    this.drawBusStopSignAndQueue(ctx, lay);

    // 5. Concrete parking lot obstacles, tunnels, exit preview, and 2.5D toy-3D vehicles
    if (this.puzzleState) {
      this.drawParkingLot(ctx, lay, this.puzzleState);
    }

    // 6. Driving buses in transit (exiting lot -> angled bay -> departing)
    this.drawTransitBuses(ctx, lay);

    // 7. Cute 3D passengers running from sidewalk down into arrived buses
    this.drawRunningPassengers(ctx, lay);

    // 8. Soft white exhaust puffs & celebration sparkles
    this.drawParticles(ctx);

    ctx.restore();
  }

  /**
   * Renders the cozy 3D-illustrated Google Play Bus Jam world onto the offscreen background cache:
   * - Top band: Warm terracotta/honey brick townhouses with blue-shuttered windows, arched doors, potted shrubs & green hedges
   * - Sidewalk plaza: Light warm stone paving tiles with crisp white curb
   * - Boarding road: Smooth slate-blue asphalt curb
   * - Lower arena: Clean bright cool-grey concrete parking lot
   */
  private drawStaticDioramaBackdrop(ctx: CanvasRenderingContext2D, lay: BoardLayout): void {
    // Base Concrete Parking Lot (clean cool daylight grey matching Google Play Bus Jam)
    const lotGrad = ctx.createLinearGradient(0, lay.asphaltBottom, 0, lay.height);
    lotGrad.addColorStop(0, '#CBD2DC');
    lotGrad.addColorStop(0.55, '#C4CBD6');
    lotGrad.addColorStop(1, '#B8C0CC');
    ctx.fillStyle = lotGrad;
    ctx.fillRect(0, lay.asphaltBottom, lay.width, lay.height - lay.asphaltBottom);

    // Subtle bright daylight pool behind the vehicles
    const radGrad = ctx.createRadialGradient(
      lay.width / 2,
      lay.gridY + lay.gridH / 2,
      40,
      lay.width / 2,
      lay.gridY + lay.gridH / 2,
      Math.max(lay.gridW, lay.gridH) * 0.85
    );
    radGrad.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
    radGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = radGrad;
    ctx.fillRect(0, lay.asphaltBottom, lay.width, lay.height - lay.asphaltBottom);

    // Subtle architectural concrete expansion joints in the lot
    ctx.strokeStyle = 'rgba(130, 142, 160, 0.16)';
    ctx.lineWidth = 1;
    const jointStep = 84;
    ctx.beginPath();
    for (let x = lay.gridX % jointStep; x < lay.width; x += jointStep) {
      ctx.moveTo(x, lay.asphaltBottom);
      ctx.lineTo(x, lay.height);
    }
    for (let y = lay.asphaltBottom + jointStep; y < lay.height; y += jointStep) {
      ctx.moveTo(0, y);
      ctx.lineTo(lay.width, y);
    }
    ctx.stroke();

    // Band 2: Dark Slate Asphalt Boarding Curb
    const asphaltGrad = ctx.createLinearGradient(0, lay.asphaltTop, 0, lay.asphaltBottom);
    asphaltGrad.addColorStop(0, '#555E6F');
    asphaltGrad.addColorStop(0.15, '#626C7E');
    asphaltGrad.addColorStop(1, '#586173');
    ctx.fillStyle = asphaltGrad;
    ctx.fillRect(0, lay.asphaltTop, lay.width, lay.asphaltBottom - lay.asphaltTop);

    // Subtle crisp asphalt-to-concrete transition lip
    ctx.fillStyle = '#474F5E';
    ctx.fillRect(0, lay.asphaltBottom - 3, lay.width, 3);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(0, lay.asphaltBottom, lay.width, 2);

    // Band 1B: Stone Sidewalk Plaza
    const swGrad = ctx.createLinearGradient(0, lay.sidewalkTop, 0, lay.sidewalkBottom);
    swGrad.addColorStop(0, '#C8CDD6');
    swGrad.addColorStop(0.25, '#D7DCE4');
    swGrad.addColorStop(1, '#CFD4DD');
    ctx.fillStyle = swGrad;
    ctx.fillRect(0, lay.sidewalkTop, lay.width, lay.sidewalkBottom - lay.sidewalkTop);

    // Sidewalk stone tile pattern
    ctx.strokeStyle = 'rgba(148, 156, 170, 0.35)';
    ctx.lineWidth = 1;
    const tileW = 36;
    const tileH = 18;
    for (let row = 0; lay.sidewalkTop + row * tileH < lay.sidewalkBottom - 6; row++) {
      const y = lay.sidewalkTop + row * tileH;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(lay.width, y);
      ctx.stroke();
      const offset = (row % 2) * (tileW / 2);
      for (let x = offset; x < lay.width; x += tileW) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, Math.min(y + tileH, lay.sidewalkBottom - 6));
        ctx.stroke();
      }
    }

    // Crisp 3D Beveled White Sidewalk Curb overhanging the dark asphalt
    ctx.fillStyle = '#F2F5F9';
    ctx.fillRect(0, lay.sidewalkBottom - 8, lay.width, 6);
    ctx.fillStyle = '#BCC3CE';
    ctx.fillRect(0, lay.sidewalkBottom - 2, lay.width, 4);
    ctx.fillStyle = 'rgba(24, 30, 42, 0.25)';
    ctx.fillRect(0, lay.sidewalkBottom + 2, lay.width, 4);

    // Band 1A: Warm Stylized 3D European Brick Townhouses along the top!
    this.drawTownhouseFacade(ctx, lay);

    // Bright Trimmed Boxwood Hedges on left & right sidewalk edges
    this.drawTrimmedHedge(ctx, -10, lay.sidewalkBottom - 28, Math.max(54, lay.signX - 48), 24);
    this.drawTrimmedHedge(
      ctx,
      Math.min(lay.width - 48, lay.doorX + 46),
      lay.sidewalkBottom - 28,
      Math.max(60, lay.width - (lay.doorX + 38)),
      24
    );
  }

  private drawTownhouseFacade(ctx: CanvasRenderingContext2D, lay: BoardLayout): void {
    const bh = lay.buildingBottom;

    // Base warm cream-stone backdrop
    ctx.fillStyle = '#C97245';
    ctx.fillRect(0, 0, lay.width, bh);

    // Divide top facade into cozy architectural townhome wings centered around the stage
    const wingW = lay.isMobile ? 160 : 230;
    const centerLeft = Math.floor(lay.width / 2 - wingW * 0.6);
    const centerRight = centerLeft + wingW;

    // Left sage-green / olive townhouse wing
    this.drawBuildingWing(ctx, 0, 0, Math.max(120, centerLeft), bh, '#6C9476', '#567B60', 'left');
    // Center terracotta brick hero townhouse (with arched front door & steps!)
    this.drawBuildingWing(ctx, centerLeft, 0, wingW, bh, '#D87A4A', '#BC6134', 'center');
    // Right honey-orange townhouse wing (with passenger emergence archway!)
    this.drawBuildingWing(
      ctx,
      centerRight,
      0,
      Math.max(120, lay.width - centerRight),
      bh,
      '#E38C4D',
      '#C97336',
      'right'
    );

    // Passenger Emergence Archway precisely at lay.doorX!
    const archW = lay.isMobile ? 36 : 44;
    const archH = Math.min(bh - 14, lay.isMobile ? 54 : 62);
    const ax = lay.doorX - archW / 2;
    const ay = bh - archH;

    // Cream outer stone arch frame
    ctx.fillStyle = '#F7EFE2';
    ctx.beginPath();
    ctx.arc(lay.doorX, ay + archW / 2, archW / 2 + 5, Math.PI, 0);
    ctx.lineTo(ax + archW + 5, bh);
    ctx.lineTo(ax - 5, bh);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#C8B8A2';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Dark cozy interior doorway recess (passengers emerge from here!)
    ctx.fillStyle = '#3B2822';
    ctx.beginPath();
    ctx.arc(lay.doorX, ay + archW / 2, archW / 2, Math.PI, 0);
    ctx.lineTo(ax + archW, bh);
    ctx.lineTo(ax, bh);
    ctx.closePath();
    ctx.fill();

    // Warm interior doorway light floor threshold
    ctx.fillStyle = '#E8DFD1';
    ctx.fillRect(ax - 4, bh - 4, archW + 8, 5);

    // Facade bottom drop shadow on stone sidewalk
    const facadeShadow = ctx.createLinearGradient(0, bh, 0, bh + 12);
    facadeShadow.addColorStop(0, 'rgba(38, 28, 22, 0.24)');
    facadeShadow.addColorStop(1, 'rgba(38, 28, 22, 0)');
    ctx.fillStyle = facadeShadow;
    ctx.fillRect(0, bh, lay.width, 12);
  }

  private drawBuildingWing(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    wallColor: string,
    brickShadow: string,
    kind: 'left' | 'center' | 'right'
  ): void {
    if (w <= 4) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    // Main wall gradient
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, brickShadow);
    g.addColorStop(0.22, wallColor);
    g.addColorStop(1, wallColor);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    // Subtle stylized horizontal masonry courses
    ctx.fillStyle = 'rgba(255, 248, 235, 0.08)';
    for (let by = 10; by < h - 10; by += 14) {
      ctx.fillRect(x, by, w, 2);
    }

    // Cream architectural molding ledge
    ctx.fillStyle = '#F6EDE0';
    ctx.fillRect(x, h * 0.44, w, 6);
    ctx.fillStyle = 'rgba(60, 35, 20, 0.18)';
    ctx.fillRect(x, h * 0.44 + 6, w, 3);

    // Stone foundation plinth at bottom
    ctx.fillStyle = '#E5DACB';
    ctx.fillRect(x, h - 9, w, 9);

    // Arched blue-shuttered cozy windows
    const winW = 24;
    const winH = 30;
    const winY = Math.max(8, h - 46);
    const step = 54;
    for (let wx = x + 28; wx < x + w - 24; wx += step) {
      // Skip center door zone on center wing
      if (kind === 'center' && Math.abs(wx - (x + w / 2)) < 36) continue;
      this.drawTownhouseWindow(ctx, wx - winW / 2, winY, winW, winH);
      // Upper floor window peek
      if (h > 84) {
        this.drawTownhouseWindow(ctx, wx - winW / 2, Math.max(-6, winY - 48), winW, 26);
      }
    }

    // Hero wooden arched front door + stone steps + potted shrubs in center building
    if (kind === 'center') {
      const cx = x + w / 2;
      const dw = 36;
      const dh = Math.min(h - 16, 54);
      const dy = h - dh;

      // Cream door frame
      ctx.fillStyle = '#FAF3E7';
      this.roundRect(ctx, cx - dw / 2 - 5, dy - 4, dw + 10, dh + 4, 18);
      ctx.fill();

      // Warm mahogany door
      ctx.fillStyle = '#7C3824';
      this.roundRect(ctx, cx - dw / 2, dy, dw, dh, 14);
      ctx.fill();
      ctx.strokeStyle = '#572415';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Golden doorknob
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(cx + dw * 0.24, dy + dh * 0.56, 3, 0, Math.PI * 2);
      ctx.fill();

      // Stone front steps
      ctx.fillStyle = '#F2EBE0';
      ctx.fillRect(cx - dw / 2 - 6, h - 7, dw + 12, 7);

      // Cute potted green shrubs flanking door
      for (const sx of [cx - dw / 2 - 14, cx + dw / 2 + 14]) {
        ctx.fillStyle = '#C2673A';
        ctx.fillRect(sx - 7, h - 12, 14, 11);
        ctx.fillStyle = '#4CA633';
        ctx.beginPath();
        ctx.arc(sx, h - 16, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7EE052';
        ctx.beginPath();
        ctx.arc(sx - 2.5, h - 18.5, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Crisp wing divider shadow
    ctx.fillStyle = 'rgba(40, 26, 18, 0.18)';
    ctx.fillRect(x + w - 3, y, 3, h);
    ctx.restore();
  }

  private drawTownhouseWindow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    // Cream outer sill & frame
    ctx.fillStyle = '#F7EFE2';
    this.roundRect(ctx, x - 3, y - 3, w + 6, h + 6, 8);
    ctx.fill();

    // Periwinkle-blue recessed glass
    const wg = ctx.createLinearGradient(x, y, x, y + h);
    wg.addColorStop(0, '#3D6196');
    wg.addColorStop(1, '#6389BE');
    ctx.fillStyle = wg;
    this.roundRect(ctx, x, y, w, h, 6);
    ctx.fill();

    // Window cross mullions
    ctx.strokeStyle = '#F7EFE2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.moveTo(x, y + h * 0.52);
    ctx.lineTo(x + w, y + h * 0.52);
    ctx.stroke();

    // White stone windowsill
    ctx.fillStyle = '#FFF9F0';
    this.roundRect(ctx, x - 5, y + h + 1, w + 10, 5, 2);
    ctx.fill();
  }

  private drawTrimmedHedge(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    if (w < 20) return;
    ctx.save();
    // Terracotta planter rim
    ctx.fillStyle = '#B87B50';
    this.roundRect(ctx, x, y + h - 7, w, 10, 4);
    ctx.fill();
    // Main lush green hedge body
    ctx.fillStyle = '#4DA232';
    this.roundRect(ctx, x + 2, y, w - 4, h - 2, 10);
    ctx.fill();
    // Sunlit top bevel highlight
    ctx.fillStyle = '#7CE052';
    this.roundRect(ctx, x + 6, y + 2, w - 12, Math.max(6, h * 0.42), 7);
    ctx.fill();
    ctx.restore();
  }

  private drawCurbTrafficSignal(ctx: CanvasRenderingContext2D, lay: BoardLayout): void {
    const sx = Math.max(18, lay.signX - 38);
    if (sx < 14 || lay.width < 520) return;
    const sy = lay.asphaltTop + 14;
    const isGreen =
      this.priorityWaveTimer > 0 ||
      this.lightPhase === 'EW_GREEN' ||
      this.lightPhase === 'EW_YELLOW';
    const isYellow = this.priorityWaveTimer <= 0 && this.lightPhase === 'EW_YELLOW';

    ctx.save();
    ctx.fillStyle = '#1E293B';
    this.roundRect(ctx, sx - 7, sy, 14, 34, 5);
    ctx.fill();
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Red
    ctx.fillStyle = !isGreen ? '#EF4444' : '#451A1A';
    ctx.beginPath();
    ctx.arc(sx, sy + 8, 3.6, 0, Math.PI * 2);
    ctx.fill();
    // Yellow
    ctx.fillStyle = isYellow ? '#FACC15' : '#423712';
    ctx.beginPath();
    ctx.arc(sx, sy + 17, 3.6, 0, Math.PI * 2);
    ctx.fill();
    // Green
    ctx.fillStyle = isGreen && !isYellow ? '#22C55E' : '#143822';
    ctx.beginPath();
    ctx.arc(sx, sy + 26, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawTitleCurbTraffic(ctx: CanvasRenderingContext2D, lay: BoardLayout): void {
    const laneY = lay.asphaltBottom - 20;
    for (const car of this.trafficCars) {
      ctx.save();
      ctx.translate(car.x, laneY);
      // Contact shadow
      ctx.fillStyle = 'rgba(15, 23, 36, 0.34)';
      this.roundRect(ctx, -car.length / 2 + 2, -car.width / 2 + 5, car.length, car.width, 7);
      ctx.fill();
      // Lower 3D flank
      ctx.fillStyle = car.darkColor;
      this.roundRect(ctx, -car.length / 2, -car.width / 2 + 4, car.length, car.width, 7);
      ctx.fill();
      // Top glossy chassis
      ctx.fillStyle = car.color;
      this.roundRect(ctx, -car.length / 2, -car.width / 2, car.length, car.width, 7);
      ctx.fill();
      ctx.strokeStyle = '#152744';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // Roof
      ctx.fillStyle = car.roofColor;
      this.roundRect(ctx, -car.length * 0.25, -car.width * 0.36, car.length * 0.45, car.width * 0.72, 4);
      ctx.fill();
      // Windshield
      ctx.fillStyle = '#1E293B';
      this.roundRect(ctx, car.length * 0.22, -car.width * 0.36, 6, car.width * 0.72, 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /**
   * Draws the tilted diagonal boarding bays ('P' active bays and glossy green '+' VIP bays)
   * on the dark asphalt curb, plus any physically arrived parked buses showing visible white seats!
   */
  private drawBoardingBays(ctx: CanvasRenderingContext2D, lay: BoardLayout): void {
    const openVisualBays = this.boardingSim.bays.filter((b) => b === null).length;
    const remainingTotal = this.boardingSim.getRemainingVisiblePassengers();
    const isWarning = openVisualBays <= 1 && remainingTotal > 0;

    for (let i = 0; i < lay.baySlots.length; i++) {
      const slot = lay.baySlots[i];
      const parked = slot.unlocked ? (this.boardingSim.bays[i] ?? null) : null;
      const incoming =
        slot.unlocked &&
        !parked &&
        this.transitBuses.some((tb) => tb.kind === 'to_bay' && tb.bayIndex === i);
      const activelyBoarding = parked !== null && parked.inFlight > 0;

      ctx.save();
      ctx.translate(slot.cx, slot.cy);
      ctx.rotate(slot.angle);

      const hw = slot.w / 2;
      const hh = slot.h / 2;

      // Dark recessed asphalt bay tint
      ctx.fillStyle = activelyBoarding
        ? 'rgba(52, 211, 153, 0.22)'
        : !slot.unlocked
          ? 'rgba(30, 38, 50, 0.38)'
          : isWarning && !parked
            ? 'rgba(249, 115, 22, 0.22)'
            : 'rgba(30, 38, 50, 0.26)';
      this.roundRect(ctx, -hw, -hh, slot.w, slot.h, 8);
      ctx.fill();

      // Crisp dashed bay outline (just like Screenshot 3!)
      ctx.strokeStyle = activelyBoarding
        ? '#4ADE80'
        : !slot.unlocked
          ? this.hoveredLockedBay
            ? '#86EFAC'
            : 'rgba(203, 213, 225, 0.42)'
          : incoming
            ? '#FDE047'
            : 'rgba(226, 232, 240, 0.56)';
      ctx.lineWidth = activelyBoarding ? 2.6 : 2;
      ctx.setLineDash([7, 5]);
      this.roundRect(ctx, -hw, -hh, slot.w, slot.h, 8);
      ctx.stroke();
      ctx.setLineDash([]);

      if (!slot.unlocked) {
        // Glossy green '+' circle badge for unlockable VIP bay!
        const r = lay.isMobile ? 12.5 : 14;
        ctx.save();
        ctx.rotate(-slot.angle); // Keep '+' crisp & upright
        ctx.fillStyle = '#14532D';
        ctx.beginPath();
        ctx.arc(0, 2, r, 0, Math.PI * 2);
        ctx.fill();

        const pg = ctx.createLinearGradient(0, -r, 0, r);
        pg.addColorStop(0, '#5EE82A');
        pg.addColorStop(1, '#22B50E');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#14532D';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Razor-sharp white plus sign
        const barLen = r * 1.05;
        const barThick = 3.4;
        ctx.fillStyle = '#FFFFFF';
        this.roundRect(ctx, -barLen / 2, -barThick / 2, barLen, barThick, 1.5);
        ctx.fill();
        this.roundRect(ctx, -barThick / 2, -barLen / 2, barThick, barLen, 1.5);
        ctx.fill();
        ctx.restore();
      } else if (!parked) {
        // Painted 'P' watermark (or '进站' when bus incoming)
        ctx.fillStyle = incoming ? '#FDE047' : 'rgba(226, 232, 240, 0.52)';
        ctx.font = incoming
          ? '800 11px "Noto Sans SC", sans-serif'
          : '900 19px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(incoming ? '进站' : 'P', 0, 1);
      }
      ctx.restore();

      // Draw physically parked bus inside angled bay WITH visible white seats & seated passengers!
      if (parked) {
        const busLen = Math.min(slot.h + 8, parked.length === 4 ? 76 : parked.length === 3 ? 68 : 60);
        const busWid = Math.min(slot.w - 6, 40);
        this.drawToy3DVehicle(
          ctx,
          slot.cx,
          slot.cy,
          busLen,
          busWid,
          -Math.PI / 2 + slot.angle,
          parked.color,
          parked.length,
          parked.capacity,
          parked.boarded,
          false,
          false,
          false,
          true // show open-top seats & seated passenger heads!
        );
      }
    }
  }

  /**
   * Draws the iconic blue square bus-stop signpost (displaying live remaining count)
   * and the L-shaped queue of shiny candy-colored 3D capsule-doll passengers emerging from the archway!
   */
  private drawBusStopSignAndQueue(ctx: CanvasRenderingContext2D, lay: BoardLayout): void {
    const remainingTotal = this.boardingSim.getRemainingVisiblePassengers();

    // 1. Iconic Blue Bus-Stop Signpost on left of sidewalk (matching '257' sign in Screenshot 3!)
    const signSize = lay.isMobile ? 42 : 48;
    const sx = lay.signX;
    const sy = lay.signY - 10;

    ctx.save();
    // Ground shadow
    ctx.fillStyle = 'rgba(20, 30, 48, 0.22)';
    ctx.beginPath();
    ctx.ellipse(sx, lay.sidewalkBottom - 10, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Metal signpost pole
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(sx - 4, sy + signSize / 2 - 2, 8, lay.sidewalkBottom - 10 - (sy + signSize / 2 - 2));
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(sx - 2, sy + signSize / 2 - 2, 3, lay.sidewalkBottom - 10 - (sy + signSize / 2 - 2));

    // Blue glossy rounded square sign board
    ctx.fillStyle = '#174EA6';
    this.roundRect(ctx, sx - signSize / 2, sy - signSize / 2 + 3, signSize, signSize, 10);
    ctx.fill();

    const sg = ctx.createLinearGradient(sx, sy - signSize / 2, sx, sy + signSize / 2);
    sg.addColorStop(0, '#449BFF');
    sg.addColorStop(1, '#1E72E8');
    ctx.fillStyle = sg;
    this.roundRect(ctx, sx - signSize / 2, sy - signSize / 2, signSize, signSize, 10);
    ctx.fill();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.6;
    this.roundRect(ctx, sx - signSize / 2 + 2.5, sy - signSize / 2 + 2.5, signSize - 5, signSize - 5, 8);
    ctx.stroke();

    // Live remaining passenger counter inside sign
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${remainingTotal >= 100 ? 15 : 18}px "JetBrains Mono", "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${remainingTotal}`, sx, sy + 1);
    ctx.restore();

    // 2. L-Shaped Queue of Glossy 3D Capsule-Doll Passengers!
    const queue = this.boardingSim.queue;
    if (queue.length === 0) return;

    const spacing = lay.isMobile ? 21 : 24;
    const horizLen = Math.max(80, lay.doorX - lay.queueFrontX);
    const maxHorizCount = Math.max(4, Math.floor(horizLen / spacing) + 1);
    const maxVisible = Math.min(queue.length, maxHorizCount + 4);

    // Draw from back to front so front passengers neatly overlap those behind in 2.5D!
    for (let i = maxVisible - 1; i >= 0; i--) {
      const color = queue[i];
      let px: number;
      let py: number;
      if (i < maxHorizCount) {
        px = lay.queueFrontX + i * spacing;
        py = lay.queueY;
      } else {
        // Turn upward into the right-side brick townhouse archway (L-shaped queue!)
        const depthIdx = i - maxHorizCount + 1;
        px = lay.doorX;
        py = lay.queueY - depthIdx * 14;
      }
      const bob = Math.sin(this.elapsed * 5.2 + i * 0.7) * (i === 0 ? 2.2 : 1.1);
      this.drawToy3DPassenger(ctx, px, py, color, i === 0 ? 1.08 : 0.96, bob);
    }
  }

  /**
   * Draws a cute shiny candy-colored 3D capsule/peg-doll passenger (just like Screenshot 3!).
   */
  private drawToy3DPassenger(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: BusColor,
    scale: number,
    bobY: number
  ): void {
    const theme = BUS_THEMES[color];
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Ground contact shadow
    ctx.fillStyle = 'rgba(20, 30, 48, 0.28)';
    ctx.beginPath();
    ctx.ellipse(1, 9, 8.5, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Little rounded legs/feet
    ctx.fillStyle = theme.dark;
    ctx.beginPath();
    ctx.ellipse(-3, 7 + bobY * 0.4, 3.2, 2.5, 0, 0, Math.PI * 2);
    ctx.ellipse(3, 7 + bobY * 0.4, 3.2, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rounded glossy candy torso
    const bodyGrad = ctx.createLinearGradient(-7, -4 + bobY, 7, 7 + bobY);
    bodyGrad.addColorStop(0, theme.roof);
    bodyGrad.addColorStop(0.55, theme.fill);
    bodyGrad.addColorStop(1, theme.dark);
    ctx.fillStyle = bodyGrad;
    this.roundRect(ctx, -7.5, -5 + bobY, 15, 13, 6.5);
    ctx.fill();
    ctx.strokeStyle = '#182742';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Shiny spherical toy head
    const headY = -10.5 + bobY;
    const headGrad = ctx.createRadialGradient(-2.5, headY - 2.5, 1, 0, headY, 8.5);
    headGrad.addColorStop(0, '#FFFFFF');
    headGrad.addColorStop(0.26, theme.roof);
    headGrad.addColorStop(0.7, theme.fill);
    headGrad.addColorStop(1, theme.dark);
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.arc(0, headY, 7.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#182742';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Specular glossy toy shine dot on head
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(-2.6, headY - 3, 2.3, 1.4, -0.5, 0, Math.PI * 2);
    ctx.fill();

    // Optional Colorblind Mode crisp geometric symbol on torso
    if (this.colorblindMode) {
      this.drawColorSymbol(ctx, 0, 1.5 + bobY, 3.4, theme.symbol, '#FFFFFF');
    }

    ctx.restore();
  }

  private drawParkingLot(ctx: CanvasRenderingContext2D, lay: BoardLayout, state: PuzzleState): void {
    // Subtle clean parking pad perimeter frame (keeps Screenshot 3's bright uncluttered concrete look!)
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.lineWidth = 2;
    this.roundRect(ctx, lay.gridX - 6, lay.gridY - 6, lay.gridW + 12, lay.gridH + 12, 16);
    ctx.stroke();

    // Construction Roadwork Barriers (toy-3D striped barricades + orange cones)
    for (const obs of state.obstacles) {
      const x = lay.gridX + obs.col * lay.cellSize;
      const y = lay.gridY + obs.row * lay.cellSize;
      const pad = lay.cellSize * 0.14;
      const size = lay.cellSize - pad * 2;
      const cx = x + lay.cellSize / 2;
      const cy = y + lay.cellSize / 2;

      ctx.save();
      // Drop shadow
      ctx.fillStyle = 'rgba(24, 34, 52, 0.25)';
      this.roundRect(ctx, x + pad + 3, y + pad + 6, size, size, 9);
      ctx.fill();

      // Extruded base
      ctx.fillStyle = '#92400E';
      this.roundRect(ctx, x + pad, y + pad + 5, size, size, 9);
      ctx.fill();

      // Top yellow/black construction hazard slab
      ctx.save();
      this.roundRect(ctx, x + pad, y + pad, size, size, 9);
      ctx.clip();
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(x + pad, y + pad, size, size);
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 7;
      for (let d = -size; d < size * 2; d += 15) {
        ctx.beginPath();
        ctx.moveTo(x + pad + d, y + pad);
        ctx.lineTo(x + pad + d - size, y + pad + size);
        ctx.stroke();
      }
      ctx.restore();

      ctx.strokeStyle = '#182742';
      ctx.lineWidth = 2;
      this.roundRect(ctx, x + pad, y + pad, size, size, 9);
      ctx.stroke();

      // Cute glossy orange traffic cone on top
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.arc(cx, cy, lay.cellSize * 0.19, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#9A3412';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx, cy, lay.cellSize * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Toy-3D Underground Garage Tunnels
    for (const tun of state.tunnels) {
      const x = lay.gridX + tun.col * lay.cellSize;
      const y = lay.gridY + tun.row * lay.cellSize;
      const pad = 4;
      const size = lay.cellSize - pad * 2;
      const cx = x + lay.cellSize / 2;
      const cy = y + lay.cellSize / 2;

      ctx.save();
      // Drop shadow + 3D concrete housing
      ctx.fillStyle = 'rgba(20, 30, 48, 0.28)';
      this.roundRect(ctx, x + pad + 2, y + pad + 6, size, size, 10);
      ctx.fill();

      ctx.fillStyle = '#334155';
      this.roundRect(ctx, x + pad, y + pad + 4, size, size, 10);
      ctx.fill();

      ctx.fillStyle = '#475569';
      this.roundRect(ctx, x + pad, y + pad, size, size, 10);
      ctx.fill();
      ctx.strokeStyle = tun.queue.length > 0 ? '#FACC15' : '#1E293B';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Inner dark garage opening
      ctx.fillStyle = '#0F172A';
      this.roundRect(ctx, x + pad + 5, y + pad + 5, size - 10, size - 10, 6);
      ctx.fill();

      // Directional exit arrow
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(dirToAngle(tun.dir));
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(size * 0.36, 0);
      ctx.lineTo(size * 0.14, -7);
      ctx.lineTo(size * 0.14, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      if (tun.queue.length > 0) {
        const nextTheme = BUS_THEMES[tun.queue[0].color];
        ctx.fillStyle = nextTheme.fill;
        ctx.beginPath();
        ctx.arc(cx - 4, cy, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = nextTheme.text;
        ctx.font = '900 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${tun.queue.length}`, cx - 4, cy + 0.5);
      } else {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '800 10px "Noto Sans SC", sans-serif';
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

    // Sort parked vehicles top-to-bottom (painter's algorithm) so lower 2.5D extruded roofs cleanly overlap upper ones!
    const sortedBuses = [...state.gridBuses].sort((a, b) => a.row - b.row || a.col - b.col);

    for (const bus of sortedBuses) {
      const center = this.getBusCenter(bus, lay);
      let ox = 0;
      let oy = 0;
      let scale = 1;
      let flashWhite = false;

      const bump = this.bumpEffects.find((e) => e.busId === bus.id);
      if (bump) {
        const t = bump.timer / bump.duration;
        const lunge = Math.sin(t * Math.PI) * 10;
        if (bump.dir === 'RIGHT') ox += lunge;
        if (bump.dir === 'LEFT') ox -= lunge;
        if (bump.dir === 'DOWN') oy += lunge;
        if (bump.dir === 'UP') oy -= lunge;
      }

      const isBlocker = this.bumpEffects.some(
        (e) => e.blockerBusId === bus.id && e.timer < 0.12
      );
      if (isBlocker) flashWhite = true;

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
      const bh = lay.cellSize - 10;

      ctx.save();
      ctx.translate(center.x + ox, center.y + oy);
      if (scale !== 1) ctx.scale(scale, scale);

      this.drawToy3DVehicle(
        ctx,
        0,
        0,
        bw,
        bh,
        dirToAngle(bus.dir),
        bus.color,
        bus.length,
        bus.capacity,
        0,
        isHovered,
        isHinted,
        flashWhite,
        false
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
      if (bus.dir === 'RIGHT') endX = lay.laneRight;
      if (bus.dir === 'LEFT') endX = lay.laneLeft;
      if (bus.dir === 'DOWN') endY = lay.laneBottom;
      if (bus.dir === 'UP') endY = lay.laneTop;
    } else if (blockerCell) {
      const bx = lay.gridX + (blockerCell.col + 0.5) * lay.cellSize;
      const by = lay.gridY + (blockerCell.row + 0.5) * lay.cellSize;
      endX = bus.dir === 'LEFT' || bus.dir === 'RIGHT' ? bx : start.x;
      endY = bus.dir === 'UP' || bus.dir === 'DOWN' ? by : start.y;
    }

    ctx.save();
    ctx.strokeStyle = canExit ? 'rgba(34, 197, 94, 0.85)' : 'rgba(239, 68, 68, 0.82)';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.setLineDash([8, 7]);
    ctx.lineDashOffset = -this.elapsed * 32;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    if (!canExit && blockerCell) {
      ctx.setLineDash([]);
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(endX, endY, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawTransitBuses(ctx: CanvasRenderingContext2D, lay: BoardLayout): void {
    for (const tb of this.transitBuses) {
      const bw = Math.min(82, tb.length * Math.min(lay.cellSize * 0.66, 30));
      const bh = Math.min(36, lay.cellSize * 0.58);
      this.drawToy3DVehicle(
        ctx,
        tb.x,
        tb.y,
        bw,
        bh,
        tb.angle,
        tb.color,
        tb.length,
        tb.capacity,
        tb.boarded,
        false,
        false,
        false,
        tb.kind === 'departing' // Departing full buses proudly show their seated passengers!
      );
    }
  }

  private drawRunningPassengers(ctx: CanvasRenderingContext2D, lay: BoardLayout): void {
    const startX = lay.queueFrontX;
    const startY = lay.queueY;

    for (const r of this.boardingSim.runners) {
      const slot = lay.baySlots[r.bayIndex];
      if (!slot) continue;
      const t = Math.min(1, Math.max(0, r.progress));
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const x = lerp(startX, slot.cx, ease);
      const groundY = lerp(startY, slot.cy, ease);
      const strideBounce = Math.abs(Math.sin(t * Math.PI * 3.5)) * 7;

      this.drawToy3DPassenger(ctx, x, groundY, r.color, 1.0, -strideBounce);
    }
  }

  /**
   * Renders a chunky, glossy 2.5D extruded toy vehicle matching Google Play's Car Jam / Bus Out:
   * - True screen-space downward 3D chassis extrusion (height depth!) + soft drop shadow
   * - Black rubber tires with silver rims
   * - Glossy beveled candy-coated roof with bright specular highlight & thick dark toy outline
   * - Prominent crisp white roof directional arrow (with dark outline) when parked/driving in lot
   * - Open-top white passenger seats + seated 3D candy passenger heads when parked in boarding bay or departing!
   */
  private drawToy3DVehicle(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    lengthPx: number,
    widthPx: number,
    angle: number,
    color: BusColor,
    lengthCells: 2 | 3 | 4,
    capacity: number,
    boarded: number,
    isHovered: boolean,
    isHinted: boolean,
    flashWhite: boolean,
    showOpenSeats: boolean
  ): void {
    const theme = BUS_THEMES[color];
    const hw = lengthPx / 2;
    const hh = widthPx / 2;
    const extrudeY = lengthCells === 4 ? 10 : lengthCells === 3 ? 9 : 7.5;
    const cornerR = lengthCells === 2 ? 10 : 8.5;

    ctx.save();
    ctx.translate(x, y);

    // 1. Soft angled drop shadow on concrete/asphalt (in screen space beneath chassis!)
    ctx.save();
    ctx.translate(3, extrudeY + 3.5);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(20, 32, 52, 0.28)';
    this.roundRect(ctx, -hw - 1, -hh - 1, lengthPx + 2, widthPx + 2, cornerR + 1);
    ctx.fill();
    ctx.restore();

    // 2. Hint / Hover glowing ring
    if (isHinted || isHovered) {
      ctx.save();
      ctx.translate(0, extrudeY * 0.45);
      ctx.rotate(angle);
      if (isHinted) {
        const pulse = 0.5 + Math.sin(this.elapsed * 8) * 0.5;
        ctx.strokeStyle = `rgba(250, 204, 21, ${0.55 + pulse * 0.45})`;
        ctx.lineWidth = 5;
        this.roundRect(ctx, -hw - 5, -hh - 5, lengthPx + 10, widthPx + 10, cornerR + 4);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 3;
        this.roundRect(ctx, -hw - 3, -hh - 3, lengthPx + 6, widthPx + 6, cornerR + 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Black rubber tires poking cleanly around chassis base
    ctx.save();
    ctx.translate(0, extrudeY * 0.62);
    ctx.rotate(angle);
    const wheelOffsets =
      lengthCells === 4
        ? [-hw * 0.62, 0, hw * 0.62]
        : [-hw * 0.56, hw * 0.56];
    ctx.fillStyle = '#1E293B';
    for (const wx of wheelOffsets) {
      this.roundRect(ctx, wx - 6, -hh - 2.5, 12, 4.5, 2);
      ctx.fill();
      this.roundRect(ctx, wx - 6, hh - 2, 12, 4.5, 2);
      ctx.fill();
    }
    ctx.restore();

    // 4. 3D Extruded Lower Side Flank (drawn at +extrudeY in screen space for genuine toy-3D thickness!)
    ctx.save();
    ctx.translate(0, extrudeY);
    ctx.rotate(angle);
    ctx.fillStyle = flashWhite ? '#E2E8F0' : theme.dark;
    this.roundRect(ctx, -hw, -hh, lengthPx, widthPx, cornerR);
    ctx.fill();
    ctx.strokeStyle = '#162744';
    ctx.lineWidth = 2.1;
    ctx.stroke();
    ctx.restore();

    // Intermediate body wall layer for seamless 3D vertical edge
    ctx.save();
    ctx.translate(0, extrudeY * 0.45);
    ctx.rotate(angle);
    ctx.fillStyle = flashWhite ? '#F8FAFC' : theme.dark;
    this.roundRect(ctx, -hw, -hh, lengthPx, widthPx, cornerR);
    ctx.fill();
    ctx.restore();

    // 5. Main Glossy Toy Upper Chassis & Roof (elevated above the extruded flank!)
    ctx.save();
    ctx.rotate(angle);

    const bodyGrad = ctx.createLinearGradient(-hw, -hh, hw, hh);
    bodyGrad.addColorStop(0, flashWhite ? '#FFFFFF' : theme.roof);
    bodyGrad.addColorStop(0.55, flashWhite ? '#FFFFFF' : theme.fill);
    bodyGrad.addColorStop(1, flashWhite ? '#F1F5F9' : theme.fill);
    ctx.fillStyle = bodyGrad;
    this.roundRect(ctx, -hw, -hh, lengthPx, widthPx, cornerR);
    ctx.fill();

    // Thick crisp cartoon toy outline
    ctx.strokeStyle = '#162744';
    ctx.lineWidth = 2.1;
    ctx.stroke();

    // Side dark tinted window strips along top & bottom edges of chassis
    const winSpan = lengthPx * (lengthCells === 2 ? 0.46 : 0.62);
    const winStart = -hw + lengthPx * (lengthCells === 2 ? 0.22 : 0.14);
    ctx.fillStyle = '#23324D';
    this.roundRect(ctx, winStart, -hh + 1.5, winSpan, 3.5, 1.5);
    ctx.fill();
    this.roundRect(ctx, winStart, hh - 5, winSpan, 3.5, 1.5);
    ctx.fill();

    // Front panoramic windshield with glossy sky-blue reflection
    const wsW = lengthCells === 2 ? 9 : 8.5;
    const wsX = hw - (lengthCells === 2 ? 15 : 12.5);
    const wsGrad = ctx.createLinearGradient(wsX, -hh + 4, wsX + wsW, hh - 4);
    wsGrad.addColorStop(0, '#385785');
    wsGrad.addColorStop(0.45, '#1E2D46');
    wsGrad.addColorStop(1, '#2D4870');
    ctx.fillStyle = wsGrad;
    this.roundRect(ctx, wsX, -hh + 4.5, wsW, widthPx - 9, 3);
    ctx.fill();

    // Windshield specular gleam line
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.fillRect(wsX + 2, -hh + 6, 2.2, widthPx - 12);

    // Warm glowing front headlights
    ctx.fillStyle = '#FEF08A';
    ctx.strokeStyle = '#162744';
    ctx.lineWidth = 1;
    this.roundRect(ctx, hw - 3.2, -hh + 4.5, 3.2, 5.5, 1.5);
    ctx.fill();
    ctx.stroke();
    this.roundRect(ctx, hw - 3.2, hh - 10, 3.2, 5.5, 1.5);
    ctx.fill();
    ctx.stroke();

    // Red rear taillights
    ctx.fillStyle = '#FB7185';
    ctx.fillRect(-hw + 0.5, -hh + 5, 2.4, 4.5);
    ctx.fillRect(-hw + 0.5, hh - 9.5, 2.4, 4.5);

    // Cute side mirrors
    ctx.fillStyle = theme.roof;
    ctx.strokeStyle = '#162744';
    ctx.lineWidth = 1.2;
    this.roundRect(ctx, wsX + 2, -hh - 3.5, 4, 3.5, 1.5);
    ctx.fill();
    ctx.stroke();
    this.roundRect(ctx, wsX + 2, hh, 4, 3.5, 1.5);
    ctx.fill();
    ctx.stroke();

    // Raised Glossy Roof Slab OR Open-Top Boarding Seats!
    const roofX = -hw + 6.5;
    const roofW = Math.max(18, wsX - roofX - 3);
    const roofY = -hh + 5.5;
    const roofH = widthPx - 11;

    if (showOpenSeats) {
      // Open-top boarding view (exact match to Screenshot 3's parked pink bus with white seats!)
      ctx.fillStyle = theme.dark;
      this.roundRect(ctx, roofX, roofY, roofW, roofH, 4.5);
      ctx.fill();

      const seatCols = Math.max(2, Math.ceil(capacity / 2));
      const seatRows = 2;
      const cellW = (roofW - 6) / seatCols;
      const cellH = (roofH - 4) / seatRows;

      let seatIdx = 0;
      for (let c = seatCols - 1; c >= 0; c--) {
        for (let r = 0; r < seatRows; r++) {
          if (seatIdx >= capacity) break;
          const sx = roofX + 3 + c * cellW + cellW / 2;
          const sy = roofY + 2 + r * cellH + cellH / 2;

          // Little crisp white seat cushion
          ctx.fillStyle = '#F8FAFC';
          this.roundRect(ctx, sx - cellW * 0.34, sy - cellH * 0.34, cellW * 0.68, cellH * 0.68, 2.2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(22, 39, 68, 0.35)';
          ctx.lineWidth = 0.8;
          ctx.stroke();

          // If passenger already boarded into this seat, draw their glossy candy head sitting inside!
          if (seatIdx < boarded) {
            ctx.fillStyle = theme.roof;
            ctx.beginPath();
            ctx.arc(sx, sy, Math.min(cellW, cellH) * 0.42, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#162744';
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.fillStyle = 'rgba(255,255,255,0.7)';
            ctx.beginPath();
            ctx.arc(sx - 1.2, sy - 1.2, 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
          seatIdx++;
        }
      }
    } else {
      // Glossy beveled toy roof panel
      ctx.fillStyle = flashWhite ? '#FFFFFF' : theme.roof;
      this.roundRect(ctx, roofX, roofY, roofW, roofH, 5.5);
      ctx.fill();

      // Subtle glossy top specular shine bar
      ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
      this.roundRect(ctx, roofX + 2.5, roofY + 2, roofW - 5, Math.max(3, roofH * 0.28), 3);
      ctx.fill();

      // Prominent crisp white directional arrow with thick dark outline (iconic Screenshot 3 feature!)
      const arrowCx = roofX + roofW * 0.52;
      const arrowScale = Math.min(1.1, Math.max(0.76, roofH / 26));
      ctx.save();
      ctx.translate(arrowCx, 0);
      ctx.scale(arrowScale, arrowScale);
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(1, -8.5);
      ctx.lineTo(1, -4);
      ctx.lineTo(-10, -4);
      ctx.lineTo(-10, 4);
      ctx.lineTo(1, 4);
      ctx.lineTo(1, 8.5);
      ctx.closePath();
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#162744';
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();

      // Colorblind mode geometric badge cleanly placed at rear of roof
      if (this.colorblindMode) {
        ctx.save();
        ctx.translate(roofX + 9, 0);
        ctx.rotate(-angle);
        ctx.fillStyle = '#162744';
        ctx.beginPath();
        ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();
        this.drawColorSymbol(ctx, 0, 0, 3.6, theme.symbol, '#FFFFFF');
        ctx.restore();
      }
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
