import test from 'node:test';
import assert from 'node:assert/strict';
import { SequentialBoardingSim } from './boardingSim';

test('passengers do not move before matching bus physically arrives at bay', () => {
  const sim = new SequentialBoardingSim();
  sim.reset(['blue', 'blue', 'red', 'red'], [null, null]);

  // Step 1 second with no arrived buses
  for (let i = 0; i < 20; i++) {
    const ev = sim.step(0.05);
    assert.equal(ev.startedRunners.length, 0);
    assert.equal(ev.boarded.length, 0);
  }
  assert.equal(sim.queue.length, 4);
  assert.equal(sim.runners.length, 0);
});

test('next color passengers wait until all previous color runners finish boarding', () => {
  const sim = new SequentialBoardingSim();
  sim.reset(['blue', 'blue', 'red', 'red'], [null, null]);

  // Both red and blue buses are parked in bays
  sim.parkArrivedBus({
    bayIndex: 0,
    busId: 'b_blue',
    color: 'blue',
    length: 2,
    capacity: 2,
    boarded: 0,
  });
  sim.parkArrivedBus({
    bayIndex: 1,
    busId: 'b_red',
    color: 'red',
    length: 2,
    capacity: 2,
    boarded: 0,
  });

  // Launch both blue passengers (takes ~0.11s apart, each runs 0.32s)
  sim.step(0.02); // blue #1 starts
  assert.equal(sim.runners.length, 1);
  assert.equal(sim.runners[0].color, 'blue');
  assert.equal(sim.activeColor, 'blue');

  sim.step(0.12); // blue #2 starts; queue[0] is now 'red'!
  assert.equal(sim.queue[0], 'red');
  assert.equal(sim.runners.length, 2);

  // Advance 0.15s: blue #1 is still running (or almost done), blue #2 is still running.
  // Red MUST NOT start running yet!
  const midEv = sim.step(0.15);
  assert.equal(
    midEv.startedRunners.some((r) => r.color === 'red'),
    false,
    'Red passenger started moving before all blue passengers boarded!'
  );
  assert.equal(sim.queue[0], 'red');

  // Keep stepping until both blue passengers finish boarding
  let redStartedAfterBlueFinished = false;
  let blueBoardedCount = midEv.boarded.filter((b) => b.color === 'blue').length;
  for (let i = 0; i < 40; i++) {
    const ev = sim.step(0.03);
    for (const b of ev.boarded) {
      if (b.color === 'blue') blueBoardedCount++;
    }
    for (const r of ev.startedRunners) {
      if (r.color === 'red') {
        assert.equal(
          blueBoardedCount,
          2,
          'Red runner started before both blue passengers physically boarded!'
        );
        redStartedAfterBlueFinished = true;
      }
    }
  }

  assert.equal(redStartedAfterBlueFinished, true);
  assert.equal(sim.getRemainingVisiblePassengers(), 0);
  // Both buses should have departed after filling up
  assert.equal(sim.bays[0], null);
  assert.equal(sim.bays[1], null);
});
