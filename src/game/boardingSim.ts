import { BusColor } from './types';

export interface SimBayBus {
  bayIndex: number;
  busId: string;
  color: BusColor;
  length: 2 | 3 | 4;
  capacity: number;
  boarded: number;
  /** Passengers currently running toward this bus */
  inFlight: number;
  /** Short door-close delay after reaching full capacity before departure */
  departTimer: number | null;
}

export interface RunnerPassenger {
  id: number;
  color: BusColor;
  bayIndex: number;
  progress: number;
  duration: number;
}

export interface BoardingStepEvents {
  startedRunners: RunnerPassenger[];
  boarded: Array<{ bayIndex: number; color: BusColor; boardedNow: number; capacity: number }>;
  departed: Array<{ bayIndex: number; busId: string; color: BusColor; length: 2 | 3 | 4; capacity: number }>;
}

/**
 * Pure sequential real-time passenger boarding state machine.
 * Enforces two core feel rules:
 * 1. Passengers only begin moving once a matching bus has physically arrived at a bay.
 * 2. Passengers of the next color in the queue wait until all currently running
 *    passengers of the previous color have physically boarded their bus.
 */
export class SequentialBoardingSim {
  public queue: BusColor[] = [];
  public bays: Array<SimBayBus | null> = [];
  public runners: RunnerPassenger[] = [];
  public activeColor: BusColor | null = null;
  private spawnCooldown = 0;
  private nextRunnerId = 1;

  public reset(queue: BusColor[], bays: Array<SimBayBus | null>): void {
    this.queue = [...queue];
    this.bays = bays.map((b) => (b ? { ...b } : null));
    this.runners = [];
    this.activeColor = null;
    this.spawnCooldown = 0;
  }

  public ensureBayCount(count: number): void {
    while (this.bays.length < count) {
      this.bays.push(null);
    }
  }

  public parkArrivedBus(bus: Omit<SimBayBus, 'inFlight' | 'departTimer'>): void {
    this.ensureBayCount(bus.bayIndex + 1);
    this.bays[bus.bayIndex] = {
      ...bus,
      inFlight: 0,
      departTimer: null,
    };
  }

  public hasActiveMotion(): boolean {
    if (this.runners.length > 0) return true;
    for (const bay of this.bays) {
      if (bay && bay.departTimer !== null) return true;
    }
    // Also check if front passenger can immediately start boarding an arrived bay
    if (this.queue.length > 0 && this.findTargetBay(this.queue[0]) !== -1) {
      return true;
    }
    return false;
  }

  public getRemainingVisiblePassengers(): number {
    return this.queue.length + this.runners.length;
  }

  private findTargetBay(color: BusColor): number {
    let bestIdx = -1;
    let bestRemaining = Infinity;
    for (let i = 0; i < this.bays.length; i++) {
      const bay = this.bays[i];
      if (!bay || bay.departTimer !== null || bay.color !== color) continue;
      const rem = bay.capacity - (bay.boarded + bay.inFlight);
      if (rem > 0 && rem < bestRemaining) {
        bestRemaining = rem;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  public step(dt: number): BoardingStepEvents {
    const events: BoardingStepEvents = {
      startedRunners: [],
      boarded: [],
      departed: [],
    };

    // 1. Advance currently running passengers
    for (let i = this.runners.length - 1; i >= 0; i--) {
      const r = this.runners[i];
      r.progress += dt / r.duration;
      if (r.progress >= 1) {
        this.runners.splice(i, 1);
        const bay = this.bays[r.bayIndex];
        if (bay) {
          bay.inFlight = Math.max(0, bay.inFlight - 1);
          bay.boarded += 1;
          events.boarded.push({
            bayIndex: r.bayIndex,
            color: r.color,
            boardedNow: bay.boarded,
            capacity: bay.capacity,
          });
          if (bay.boarded >= bay.capacity && bay.departTimer === null) {
            bay.departTimer = 0.14; // brief door-close beat before pulling out
          }
        }
      }
    }

    // 2. Advance full-bus departure door-close timers
    for (let i = 0; i < this.bays.length; i++) {
      const bay = this.bays[i];
      if (bay && bay.departTimer !== null) {
        bay.departTimer -= dt;
        if (bay.departTimer <= 0) {
          events.departed.push({
            bayIndex: i,
            busId: bay.busId,
            color: bay.color,
            length: bay.length,
            capacity: bay.capacity,
          });
          this.bays[i] = null;
        }
      }
    }

    // 3. Release color lock ONLY once every running passenger of the current color has boarded
    if (this.runners.length === 0) {
      this.activeColor = null;
    }

    // 4. Launch next passenger if cadence ready & sequential color lock permits
    this.spawnCooldown = Math.max(0, this.spawnCooldown - dt);
    if (this.spawnCooldown <= 0 && this.queue.length > 0) {
      const frontColor = this.queue[0];

      // Strict color-turn rule: next color waits until previous color's runners all reach the bus!
      const colorAllowed = this.activeColor === null || this.activeColor === frontColor;
      if (colorAllowed) {
        const bayIdx = this.findTargetBay(frontColor);
        if (bayIdx !== -1) {
          const bay = this.bays[bayIdx]!;
          this.queue.shift();
          this.activeColor = frontColor;
          bay.inFlight += 1;
          const runner: RunnerPassenger = {
            id: this.nextRunnerId++,
            color: frontColor,
            bayIndex: bayIdx,
            progress: 0,
            duration: 0.32,
          };
          this.runners.push(runner);
          events.startedRunners.push(runner);
          this.spawnCooldown = 0.11;
        }
      }
    }

    return events;
  }
}
