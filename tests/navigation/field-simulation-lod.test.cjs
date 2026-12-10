'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { moveFieldShip, withFieldSimulationLod } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/navigation/field-ship-routing.ts'
);
const { fieldSimulationLod } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/navigation/field-simulation-lod.ts'
);
assert.equal(fieldSimulationLod('a', 'a', 'b'), 'visible');
assert.equal(fieldSimulationLod('b', 'a', 'b'), 'warm');
assert.equal(fieldSimulationLod('c', 'a', 'b'), 'abstract');
const ship = {
  position: { x: 80, y: 80 },
  headingRadians: 0,
  speed: 0,
  cargo: 42,
  phase: 'approaching',
};
const target = { x: 900, y: 80 };
const bounds = { left: 0, top: 0, right: 1200, bottom: 800 };
const step = (lod) =>
  withFieldSimulationLod(lod, () =>
    moveFieldShip(ship, target, 100, 0.05, [], 20, undefined, bounds)
  );
for (let i = 0; i < 80; i++) step('abstract');
assert(ship.position.x > 100 && ship.position.x < target.x);
assert(ship.velocity.x > 0);
const before = ship.position.x;
step('warm');
assert(Math.abs(ship.position.x - before) < 10, 'handoff cannot teleport');
assert.equal(ship.cargo, 42);
assert.equal(ship.phase, 'approaching');
let arrived = false;
for (let i = 0; i < 600 && !arrived; i++) arrived = step('abstract');
assert(arrived, 'same actor reaches target after both handoffs');
assert(Math.hypot(ship.velocity.x, ship.velocity.y) <= 0.1);
console.log('PASS field LOD policy, time-based progress, same actor handoff and arrival');
