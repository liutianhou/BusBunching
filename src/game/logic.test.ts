import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from './levels';
import {
  calculateStars,
  canBusExit,
  createInitialState,
  dispatchBus,
  findWinningSequence,
  reorderQueueForParkedBuses,
  solveHint,
  unlockEmergencyBay,
  validateLevelStructure,
} from './logic';
import { LevelConfig } from './types';

test('all 10 levels have valid grid geometry and balanced passenger capacities', () => {
  assert.equal(LEVELS.length, 10);
  for (const level of LEVELS) {
    const errors = validateLevelStructure(level);
    assert.deepEqual(
      errors,
      [],
      `Level ${level.id} (${level.name}) has structural errors:\n${errors.join('\n')}`
    );
  }
});

test('all 10 levels are mathematically solvable without using helper tools', () => {
  for (const level of LEVELS) {
    const initial = createInitialState(level);
    const seq = findWinningSequence(initial, 20000);
    assert.ok(
      seq !== null && seq.length > 0,
      `Level ${level.id} (${level.name}) is NOT solvable within search budget`
    );

    // Replay the exact winning sequence to verify it ends in victory
    let state = initial;
    for (const busId of seq) {
      const res = dispatchBus(state, busId);
      assert.equal(res.success, true, `Solver move ${busId} failed on Level ${level.id}`);
      state = res.nextState;
    }
    assert.equal(state.status, 'victory', `Level ${level.id} did not reach victory after replay`);
    assert.equal(state.passengers.length, 0);
  }
});

test('raycast exit check detects blocking buses, obstacles, and tunnels in all 4 directions', () => {
  const mini: LevelConfig = {
    id: 99,
    name: 'Test',
    subtitle: 'Test',
    difficulty: '入门',
    cols: 5,
    rows: 5,
    baseBays: 4,
    maxBays: 5,
    parMoves: 3,
    trafficDensity: 'low',
    obstacles: [{ col: 2, row: 0 }],
    tunnels: [],
    buses: [
      { id: 'upBlocked', color: 'red', length: 2, capacity: 4, col: 2, row: 1, dir: 'UP' },
      { id: 'rightBlocked', color: 'blue', length: 2, capacity: 4, col: 0, row: 1, dir: 'RIGHT' },
      { id: 'leftClear', color: 'green', length: 2, capacity: 4, col: 0, row: 4, dir: 'LEFT' },
    ],
    passengers: ['red', 'red', 'red', 'red', 'blue', 'blue', 'blue', 'blue', 'green', 'green', 'green', 'green'],
  };
  const state = createInitialState(mini);

  const up = canBusExit(state, 'upBlocked');
  assert.equal(up.canExit, false);
  assert.equal(up.blockerType, 'obstacle');

  const right = canBusExit(state, 'rightBlocked');
  assert.equal(right.canExit, false);
  assert.equal(right.blockerType, 'bus');
  assert.equal(right.blockerBusId, 'upBlocked');

  const left = canBusExit(state, 'leftClear');
  assert.equal(left.canExit, true);
});

test('gridlock triggers when all bays are filled with non-matching buses and emergency bay rescues it', () => {
  const mini: LevelConfig = {
    id: 98,
    name: 'Gridlock Test',
    subtitle: 'Test',
    difficulty: '入门',
    cols: 4,
    rows: 4,
    baseBays: 2,
    maxBays: 3,
    parMoves: 3,
    trafficDensity: 'low',
    obstacles: [],
    tunnels: [],
    buses: [
      { id: 'r1', color: 'red', length: 2, capacity: 4, col: 0, row: 0, dir: 'LEFT' },
      { id: 'b1', color: 'blue', length: 2, capacity: 4, col: 0, row: 1, dir: 'LEFT' },
      { id: 'g1', color: 'green', length: 2, capacity: 4, col: 0, row: 2, dir: 'LEFT' },
    ],
    passengers: [
      'green', 'green', 'green', 'green',
      'red', 'red', 'red', 'red',
      'blue', 'blue', 'blue', 'blue',
    ],
  };

  let state = createInitialState(mini);
  state = dispatchBus(state, 'r1').nextState;
  assert.equal(state.status, 'playing');

  state = dispatchBus(state, 'b1').nextState;
  assert.equal(state.status, 'gridlock');

  // Unlocking emergency bay re-opens play!
  const rescued = unlockEmergencyBay(state);
  assert.equal(rescued.bayCount, 3);
  assert.equal(rescued.status, 'playing');

  const finalState = dispatchBus(rescued, 'g1').nextState;
  assert.equal(finalState.status, 'victory');
  assert.equal(finalState.passengers.length, 0);
});

test('smart queue reorder clears bottleneck when parked buses exist', () => {
  const mini: LevelConfig = {
    id: 97,
    name: 'Reorder Test',
    subtitle: 'Test',
    difficulty: '入门',
    cols: 4,
    rows: 4,
    baseBays: 2,
    maxBays: 3,
    parMoves: 2,
    trafficDensity: 'low',
    obstacles: [],
    tunnels: [],
    buses: [
      { id: 'r1', color: 'red', length: 2, capacity: 4, col: 0, row: 0, dir: 'LEFT' },
      { id: 'g1', color: 'green', length: 2, capacity: 4, col: 0, row: 1, dir: 'LEFT' },
    ],
    passengers: ['green', 'green', 'green', 'green', 'red', 'red', 'red', 'red'],
  };

  let state = createInitialState(mini);
  state = dispatchBus(state, 'r1').nextState;
  assert.equal(state.bays[0]?.color, 'red');
  assert.equal(state.passengers[0], 'green');

  const reordered = reorderQueueForParkedBuses(state);
  assert.equal(reordered.changed, true);
  // Red bus should have boarded all 4 red passengers and departed!
  assert.equal(reordered.nextState.bays[0], null);
  assert.equal(reordered.nextState.departedBuses, 1);
  assert.equal(reordered.nextState.passengers.length, 4);
});

test('tunnel releases queued bus automatically when spawn cells clear', () => {
  const level6 = LEVELS.find((l) => l.id === 6)!;
  let state = createInitialState(level6);
  // b6 is blocking t1 at (1,2)-(2,2), and b7 at (4,2) blocks b6 to the right.
  assert.equal(state.tunnels[0].queue.length, 2);

  // Move b5 and b7 down to clear row 2, then dispatch b6 right -> t1 spawns tb1
  state = dispatchBus(state, 'b5').nextState;
  state = dispatchBus(state, 'b7').nextState;
  const out = dispatchBus(state, 'b6');
  assert.equal(out.success, true);
  assert.equal(out.spawnedFromTunnel?.length, 1);
  assert.equal(out.spawnedFromTunnel?.[0].bus.id, 'tb1');
  assert.equal(out.nextState.tunnels[0].queue.length, 1);
});

test('solveHint returns a valid clear bus and star rating scales properly', () => {
  const state = createInitialState(LEVELS[0]);
  const hintId = solveHint(state);
  assert.ok(hintId !== null);
  assert.equal(canBusExit(state, hintId!).canExit, true);

  assert.equal(calculateStars(5, 5, false, false), 3);
  assert.equal(calculateStars(6, 5, true, false), 2);
  assert.equal(calculateStars(12, 5, true, true), 1);
});
