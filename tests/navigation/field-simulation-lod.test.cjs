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

// The standalone loader has a separate cache for each root; use the same
// module instance for scope assertions.
const policy = loadStandaloneTypeScriptModule(
  root,
  'src/systems/navigation/field-simulation-lod.ts'
);
assert.equal(policy.currentFieldSimulationLod(), 'visible');
policy.withFieldSimulationLod('abstract', () => {
  assert.equal(policy.fieldWorkerStepLimit(0.08), 0.25);
  policy.withFieldSimulationLod('warm', () => {
    assert.equal(policy.fieldWorkerStepLimit(0.08), 0.08);
  });
  assert.equal(policy.currentFieldSimulationLod(), 'abstract');
});
assert.throws(() =>
  policy.withFieldSimulationLod('abstract', () => {
    throw new Error('test scope cleanup');
  })
);
assert.equal(policy.currentFieldSimulationLod(), 'visible');

const rock = { id: 'rock', position: { x: 500, y: 400 }, radius: 90 };
const remote = { position: { x: 100, y: 400 }, headingRadians: 0, speed: 0 };
let remoteArrived = false;
for (let i = 0; i < 240 && !remoteArrived; i++) {
  remoteArrived = withFieldSimulationLod('abstract', () =>
    moveFieldShip(remote, { x: 1000, y: 400 }, 100, 0.25, [rock], 30, undefined, bounds)
  );
  assert(Math.hypot(remote.position.x - 500, remote.position.y - 400) >= 119.99);
}
assert(remoteArrived, 'coarse background steps preserve obstacle clearance and progress');
console.log('PASS coarse step policy, exception-safe scope and remote obstacle detour');

const { InertialNavigationRuntime } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/navigation/inertial-navigation-runtime.ts'
);
for (const heading of [Math.PI, -Math.PI + 0.01]) {
  const vessel = {
    position: { x: 200, y: 400 },
    headingRadians: heading,
    velocity: { x: 0, y: 0 },
    turnRateRadiansPerSecond: 0,
    angularThrust: 0,
    lateralThrust: 0,
    longitudinalThrust: 0,
  };
  const runtime = new InertialNavigationRuntime();
  for (let i = 0; i < 100; i++) {
    runtime.advance(
      {
        ship: vessel,
        target: { x: 1000, y: 400 },
        performance: {
          combatSpeed: 100,
          turnRateRadiansPerSecond: 0.8,
          accelerationMetersPerSecond2: 30,
        },
        obstacles: [],
        clearance: 20,
        bounds,
        adaptiveSearch: true,
        preferForwardTravel: true,
      },
      0.05
    );
  }
  assert(Math.cos(vessel.headingRadians) > 0.8, 'long reverse order must turn bow toward goal');
  assert(vessel.position.x > 200, 'turn must make progress toward destination');
}
console.log('PASS player long reverse order turns toward destination');
