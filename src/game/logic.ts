import {
  BusColor,
  BusSpec,
  Direction,
  DispatchOutcome,
  ExitCheckResult,
  GridCoord,
  LevelConfig,
  ParkedBus,
  PuzzleState,
  TunnelSpec,
} from './types';

export function getBusCells(bus: Pick<BusSpec, 'col' | 'row' | 'length' | 'dir'>): GridCoord[] {
  const cells: GridCoord[] = [];
  const horizontal = bus.dir === 'LEFT' || bus.dir === 'RIGHT';
  for (let i = 0; i < bus.length; i++) {
    cells.push({
      col: horizontal ? bus.col + i : bus.col,
      row: horizontal ? bus.row : bus.row + i,
    });
  }
  return cells;
}

export function getTunnelSpawnSpec(
  tunnel: TunnelSpec,
  queued: TunnelSpec['queue'][number]
): BusSpec {
  let col = tunnel.col;
  let row = tunnel.row;
  if (tunnel.dir === 'RIGHT') {
    col = tunnel.col + 1;
  } else if (tunnel.dir === 'LEFT') {
    col = tunnel.col - queued.length;
  } else if (tunnel.dir === 'DOWN') {
    row = tunnel.row + 1;
  } else if (tunnel.dir === 'UP') {
    row = tunnel.row - queued.length;
  }
  return {
    id: queued.id,
    color: queued.color,
    length: queued.length,
    capacity: queued.capacity,
    col,
    row,
    dir: tunnel.dir,
  };
}

export function cloneState(state: PuzzleState): PuzzleState {
  return {
    ...state,
    obstacles: state.obstacles.map((o) => ({ ...o })),
    gridBuses: state.gridBuses.map((b) => ({ ...b })),
    tunnels: state.tunnels.map((t) => ({
      ...t,
      queue: t.queue.map((q) => ({ ...q })),
    })),
    bays: state.bays.map((b) => (b ? { ...b } : null)),
    passengers: [...state.passengers],
  };
}

interface CellOccupant {
  type: 'bus' | 'obstacle' | 'tunnel';
  id?: string;
}

export function buildOccupancyMap(
  state: Pick<PuzzleState, 'cols' | 'rows' | 'obstacles' | 'gridBuses' | 'tunnels'>
): Map<string, CellOccupant> {
  const map = new Map<string, CellOccupant>();
  for (const obs of state.obstacles) {
    map.set(`${obs.col},${obs.row}`, { type: 'obstacle' });
  }
  for (const tun of state.tunnels) {
    map.set(`${tun.col},${tun.row}`, { type: 'tunnel', id: tun.id });
  }
  for (const bus of state.gridBuses) {
    for (const cell of getBusCells(bus)) {
      map.set(`${cell.col},${cell.row}`, { type: 'bus', id: bus.id });
    }
  }
  return map;
}

export function canBusExit(state: PuzzleState, busId: string): ExitCheckResult {
  const bus = state.gridBuses.find((b) => b.id === busId);
  if (!bus) {
    return { canExit: false, pathCells: [] };
  }

  const occ = buildOccupancyMap(state);
  const pathCells: GridCoord[] = [];

  let dCol = 0;
  let dRow = 0;
  let startCol = bus.col;
  let startRow = bus.row;

  if (bus.dir === 'RIGHT') {
    dCol = 1;
    startCol = bus.col + bus.length;
  } else if (bus.dir === 'LEFT') {
    dCol = -1;
    startCol = bus.col - 1;
  } else if (bus.dir === 'DOWN') {
    dRow = 1;
    startRow = bus.row + bus.length;
  } else {
    dRow = -1;
    startRow = bus.row - 1;
  }

  let c = startCol;
  let r = startRow;

  while (c >= 0 && c < state.cols && r >= 0 && r < state.rows) {
    const hit = occ.get(`${c},${r}`);
    if (hit) {
      return {
        canExit: false,
        blockerCell: { col: c, row: r },
        blockerBusId: hit.type === 'bus' ? hit.id : undefined,
        blockerType: hit.type,
        pathCells,
      };
    }
    pathCells.push({ col: c, row: r });
    c += dCol;
    r += dRow;
  }

  return { canExit: true, pathCells };
}

export function releaseReadyTunnels(state: PuzzleState): Array<{ tunnelId: string; bus: BusSpec }> {
  const spawned: Array<{ tunnelId: string; bus: BusSpec }> = [];
  let changed = true;

  while (changed) {
    changed = false;
    const occ = buildOccupancyMap(state);
    for (const tunnel of state.tunnels) {
      if (tunnel.queue.length === 0) continue;
      const nextQueued = tunnel.queue[0];
      const candidate = getTunnelSpawnSpec(tunnel, nextQueued);
      const cells = getBusCells(candidate);
      const fits = cells.every(
        (cell) =>
          cell.col >= 0 &&
          cell.col < state.cols &&
          cell.row >= 0 &&
          cell.row < state.rows &&
          !occ.has(`${cell.col},${cell.row}`)
      );
      if (fits) {
        tunnel.queue.shift();
        state.gridBuses.push(candidate);
        for (const cell of cells) {
          occ.set(`${cell.col},${cell.row}`, { type: 'bus', id: candidate.id });
        }
        spawned.push({ tunnelId: tunnel.id, bus: candidate });
        changed = true;
      }
    }
  }

  return spawned;
}

export function createInitialState(level: LevelConfig): PuzzleState {
  const state: PuzzleState = {
    levelId: level.id,
    cols: level.cols,
    rows: level.rows,
    bayCount: level.baseBays,
    maxBays: level.maxBays,
    obstacles: level.obstacles.map((o) => ({ ...o })),
    gridBuses: level.buses.map((b) => ({ ...b })),
    tunnels: level.tunnels.map((t) => ({
      ...t,
      queue: t.queue.map((q) => ({ ...q })),
    })),
    bays: Array.from({ length: level.baseBays }, () => null),
    passengers: [...level.passengers],
    totalPassengers: level.passengers.length,
    boardedPassengers: 0,
    moves: 0,
    departedBuses: 0,
    extraBayUsed: false,
    shuffleUsed: false,
    status: 'playing',
  };
  releaseReadyTunnels(state);
  return state;
}

/**
 * Processes all immediately possible passenger boardings and full-bus departures.
 * Mutates the passed cloned state in place and returns summary details.
 */
export function resolveAllBoarding(state: PuzzleState): {
  boardedCount: number;
  departedBusIds: string[];
} {
  let boardedCount = 0;
  const departedBusIds: string[] = [];

  while (state.passengers.length > 0) {
    const frontColor = state.passengers[0];
    // Prefer the matching parked bus with the fewest remaining empty seats (fills buses fastest)
    let bestBayIdx = -1;
    let bestRemaining = Infinity;

    for (let i = 0; i < state.bays.length; i++) {
      const parked = state.bays[i];
      if (!parked || parked.color !== frontColor) continue;
      const remaining = parked.capacity - parked.boarded;
      if (remaining > 0 && remaining < bestRemaining) {
        bestRemaining = remaining;
        bestBayIdx = i;
      }
    }

    if (bestBayIdx === -1) break;

    const targetBus = state.bays[bestBayIdx]!;
    state.passengers.shift();
    targetBus.boarded += 1;
    state.boardedPassengers += 1;
    boardedCount += 1;

    if (targetBus.boarded >= targetBus.capacity) {
      departedBusIds.push(targetBus.busId);
      state.bays[bestBayIdx] = null;
      state.departedBuses += 1;
    }
  }

  return { boardedCount, departedBusIds };
}

export function evaluateStatus(state: PuzzleState): 'playing' | 'victory' | 'gridlock' {
  if (state.passengers.length === 0) {
    return 'victory';
  }
  const hasFreeBay = state.bays.some((b) => b === null);
  if (hasFreeBay) {
    return 'playing';
  }
  const frontColor = state.passengers[0];
  const hasMatchingParked = state.bays.some(
    (b) => b !== null && b.color === frontColor && b.boarded < b.capacity
  );
  if (hasMatchingParked) {
    return 'playing';
  }
  return 'gridlock';
}

export function dispatchBus(state: PuzzleState, busId: string): DispatchOutcome {
  if (state.status !== 'playing') {
    return { success: false, reason: 'game_ended', nextState: state };
  }

  const busIndex = state.gridBuses.findIndex((b) => b.id === busId);
  if (busIndex === -1) {
    return { success: false, reason: 'not_found', nextState: state };
  }

  const exitCheck = canBusExit(state, busId);
  if (!exitCheck.canExit) {
    return { success: false, reason: 'blocked', exitCheck, nextState: state };
  }

  const freeBayIndex = state.bays.findIndex((b) => b === null);
  if (freeBayIndex === -1) {
    return { success: false, reason: 'no_bay', exitCheck, nextState: state };
  }

  const nextState = cloneState(state);
  const [bus] = nextState.gridBuses.splice(busIndex, 1);

  nextState.bays[freeBayIndex] = {
    bayIndex: freeBayIndex,
    busId: bus.id,
    color: bus.color,
    capacity: bus.capacity,
    boarded: 0,
    length: bus.length,
  };
  nextState.moves += 1;

  const spawnedFromTunnel = releaseReadyTunnels(nextState);
  const { boardedCount, departedBusIds } = resolveAllBoarding(nextState);
  nextState.status = evaluateStatus(nextState);

  return {
    success: true,
    exitCheck,
    dispatchedBus: bus,
    assignedBay: freeBayIndex,
    spawnedFromTunnel,
    boardedCount,
    departedBusIds,
    nextState,
  };
}

/**
 * Unlocks 1 emergency VIP boarding bay (once per level, up to maxBays).
 */
export function unlockEmergencyBay(state: PuzzleState): PuzzleState {
  if (state.extraBayUsed || state.bayCount >= state.maxBays) {
    return state;
  }
  const next = cloneState(state);
  next.bayCount += 1;
  next.bays.push(null);
  next.extraBayUsed = true;
  next.status = evaluateStatus(next);
  return next;
}

/**
 * Smart Queue Reorder (once per level): moves up to 6 waiting passengers matching
 * currently parked buses to the front of the queue to clear a bottleneck.
 */
export function reorderQueueForParkedBuses(state: PuzzleState): {
  changed: boolean;
  nextState: PuzzleState;
} {
  if (state.shuffleUsed || state.passengers.length === 0) {
    return { changed: false, nextState: state };
  }
  const parkedNeed = new Map<BusColor, number>();
  for (const bay of state.bays) {
    if (bay && bay.boarded < bay.capacity) {
      parkedNeed.set(bay.color, (parkedNeed.get(bay.color) ?? 0) + (bay.capacity - bay.boarded));
    }
  }
  if (parkedNeed.size === 0) {
    return { changed: false, nextState: state };
  }

  const next = cloneState(state);
  const prioritized: BusColor[] = [];
  const rest: BusColor[] = [];

  for (const p of next.passengers) {
    const need = parkedNeed.get(p) ?? 0;
    if (need > 0) {
      prioritized.push(p);
      parkedNeed.set(p, need - 1);
    } else {
      rest.push(p);
    }
  }

  if (prioritized.length === 0) {
    return { changed: false, nextState: state };
  }

  next.passengers = [...prioritized, ...rest];
  next.shuffleUsed = true;
  resolveAllBoarding(next);
  next.status = evaluateStatus(next);
  return { changed: true, nextState: next };
}

export function getExitReadyBusIds(state: PuzzleState): string[] {
  const ready: string[] = [];
  for (const bus of state.gridBuses) {
    if (canBusExit(state, bus.id).canExit) {
      ready.push(bus.id);
    }
  }
  return ready;
}

function serializeForSolver(state: PuzzleState): string {
  const gridKey = state.gridBuses
    .map((b) => b.id)
    .sort()
    .join(',');
  const bayKey = state.bays
    .map((b) => (b ? `${b.color}:${b.capacity - b.boarded}` : '_'))
    .sort()
    .join('|');
  const tunKey = state.tunnels.map((t) => t.queue.length).join('.');
  return `${gridKey}#${bayKey}#${state.passengers.length}#${tunKey}`;
}

/**
 * Finds a provably winning sequence of bus dispatches from the given state
 * using best-first search prioritized by progress and matching colors.
 */
export function findWinningSequence(
  initialState: PuzzleState,
  maxExpanded = 12000
): string[] | null {
  if (initialState.status === 'victory') return [];
  if (initialState.status === 'gridlock') return null;

  interface Node {
    state: PuzzleState;
    path: string[];
    priority: number;
  }

  const visited = new Set<string>();
  visited.add(serializeForSolver(initialState));

  const open: Node[] = [{ state: initialState, path: [], priority: 0 }];
  let expanded = 0;

  while (open.length > 0 && expanded < maxExpanded) {
    // Pop lowest priority score (best-first)
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].priority < open[bestIdx].priority) {
        bestIdx = i;
      }
    }
    const current = open[bestIdx];
    open[bestIdx] = open[open.length - 1];
    open.pop();

    expanded++;
    const st = current.state;
    const readyIds = getExitReadyBusIds(st);

    // Order moves so buses matching the immediate passenger queue front are tried first
    const frontWindow = new Set(st.passengers.slice(0, 6));
    readyIds.sort((aId, bId) => {
      const aBus = st.gridBuses.find((b) => b.id === aId)!;
      const bBus = st.gridBuses.find((b) => b.id === bId)!;
      const aMatch = aBus.color === st.passengers[0] ? 0 : frontWindow.has(aBus.color) ? 1 : 2;
      const bMatch = bBus.color === st.passengers[0] ? 0 : frontWindow.has(bBus.color) ? 1 : 2;
      return aMatch - bMatch;
    });

    for (const busId of readyIds) {
      const outcome = dispatchBus(st, busId);
      if (!outcome.success) continue;
      const next = outcome.nextState;

      if (next.status === 'victory') {
        return [...current.path, busId];
      }
      if (next.status === 'gridlock') {
        continue;
      }

      const key = serializeForSolver(next);
      if (visited.has(key)) continue;
      visited.add(key);

      const usedBays = next.bays.filter((b) => b !== null).length;
      const remainingPax = next.passengers.length;
      // Strongly prefer states with fewer remaining passengers and more open bays
      const priority = remainingPax * 4 + usedBays * 6 + current.path.length;
      open.push({
        state: next,
        path: [...current.path, busId],
        priority,
      });
    }
  }

  return null;
}

export function solveHint(state: PuzzleState, maxExpanded = 8000): string | null {
  const seq = findWinningSequence(state, maxExpanded);
  return seq && seq.length > 0 ? seq[0] : null;
}

export function calculateStars(
  moves: number,
  parMoves: number,
  extraBayUsed: boolean,
  shuffleUsed: boolean
): number {
  const helperPenalty = (extraBayUsed ? 1 : 0) + (shuffleUsed ? 1 : 0);
  if (helperPenalty === 0 && moves <= parMoves) return 3;
  if (helperPenalty <= 1 && moves <= parMoves + 2) return 2;
  return 1;
}

export function validateLevelStructure(level: LevelConfig): string[] {
  const errors: string[] = [];
  const occupied = new Map<string, string>();

  const claim = (col: number, row: number, owner: string) => {
    if (col < 0 || col >= level.cols || row < 0 || row >= level.rows) {
      errors.push(`${owner} out of bounds at (${col},${row})`);
      return;
    }
    const key = `${col},${row}`;
    if (occupied.has(key)) {
      errors.push(`Overlap at (${col},${row}) between ${occupied.get(key)} and ${owner}`);
    } else {
      occupied.set(key, owner);
    }
  };

  level.obstacles.forEach((o, i) => claim(o.col, o.row, `obstacle#${i}`));
  level.tunnels.forEach((t) => claim(t.col, t.row, `tunnel:${t.id}`));
  level.buses.forEach((b) => {
    for (const c of getBusCells(b)) {
      claim(c.col, c.row, `bus:${b.id}`);
    }
  });

  // Verify passenger count per color matches total bus capacity per color
  const capByColor = new Map<BusColor, number>();
  const addCap = (color: BusColor, cap: number) => {
    capByColor.set(color, (capByColor.get(color) ?? 0) + cap);
  };
  level.buses.forEach((b) => addCap(b.color, b.capacity));
  level.tunnels.forEach((t) => t.queue.forEach((q) => addCap(q.color, q.capacity)));

  const paxByColor = new Map<BusColor, number>();
  level.passengers.forEach((c) => {
    paxByColor.set(c, (paxByColor.get(c) ?? 0) + 1);
  });

  const allColors: BusColor[] = ['red', 'blue', 'green', 'amber', 'violet'];
  for (const c of allColors) {
    const cap = capByColor.get(c) ?? 0;
    const pax = paxByColor.get(c) ?? 0;
    if (cap !== pax) {
      errors.push(`Level ${level.id} color ${c}: bus capacity=${cap} !== passengers=${pax}`);
    }
  }

  return errors;
}
