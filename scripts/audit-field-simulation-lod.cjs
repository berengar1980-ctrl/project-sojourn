'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { loadStandaloneTypeScriptModule } = require('../tests/ts-module-loader.cjs');
const root = path.resolve(__dirname, '..');
const { moveFieldShip, withFieldSimulationLod } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/navigation/field-ship-routing.ts'
);
const bounds = { left: 0, top: 0, right: 2000, bottom: 2000 };

function run(lod, count, dt) {
  const ships = Array.from({ length: count }, (_, index) => ({
    position: { x: 100, y: 80 + index * 80 },
    headingRadians: 0,
    speed: 0,
  }));
  const arrived = new Set();
  const frames = [];
  const seconds = 30;
  const started = performance.now();
  for (let tick = 0; tick < Math.round(seconds / dt); tick++) {
    const start = performance.now();
    withFieldSimulationLod(lod, () => {
      for (const [index, ship] of ships.entries()) {
        if (arrived.has(index)) continue;
        if (
          moveFieldShip(ship, { x: 1500, y: 80 + index * 80 }, 100, dt, [], 20, undefined, bounds)
        )
          arrived.add(index);
      }
    });
    frames.push(performance.now() - start);
  }
  frames.sort((a, b) => a - b);
  return {
    lod,
    count,
    simulatedSeconds: seconds,
    wallMs: performance.now() - started,
    p95TickMs: frames[Math.floor(frames.length * 0.95)],
    arrived: arrived.size,
  };
}

for (const count of [2, 10, 20]) {
  const physical = run('warm', count, 0.05);
  const abstract = run('abstract', count, 0.25);
  assert.equal(physical.arrived, count);
  assert.equal(abstract.arrived, count);
  console.log(
    'FIELD LOD BENCHMARK ' +
      JSON.stringify({
        physical,
        abstract,
        speedup: physical.wallMs / Math.max(0.001, abstract.wallMs),
      })
  );
}
