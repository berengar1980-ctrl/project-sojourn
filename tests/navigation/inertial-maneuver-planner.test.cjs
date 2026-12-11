'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const { planFlightManeuver, advanceManeuverSequence } = loadStandaloneTypeScriptModule(
  path.resolve(__dirname, '../..'),
  'src/systems/navigation/inertial-maneuver-planner.ts'
);

const flightPerformance = {
  combatSpeed: 100,
  accelerationMetersPerSecond2: 30,
  turnRateRadiansPerSecond: 0.8,
};
const ship = {
  position: { x: 0, y: 0 },
  velocity: { x: 70, y: 0 },
  headingRadians: 0,
  turnRateRadiansPerSecond: 0,
  angularThrust: 0,
  lateralThrust: 0,
  longitudinalThrust: 0,
};
const initial = JSON.stringify(ship);
const input = {
  ship,
  target: { x: 500, y: 150 },
  performance: flightPerformance,
  obstacles: [],
  clearance: 20,
};
const clear = planFlightManeuver(input);
assert(clear.safe);
assert.equal(JSON.stringify(ship), initial, 'planning never mutates the live pose');
assert(clear.trajectory.at(-1).x > 100);
const live = structuredClone(ship);
advanceManeuverSequence(live, clear.maneuver, flightPerformance, 0, 0.05);
assert.deepEqual(live.position, clear.trajectory[1], 'forecast uses the live integrator');
assert(live.position.x > 0, 'existing momentum survives the command');

const obstacle = { id: 'rock', position: { x: 200, y: 0 }, radius: 45 };
const detour = planFlightManeuver({ ...input, target: { x: 500, y: 0 }, obstacles: [obstacle] });
assert(detour.safe, 'a safe command must beat collision courses');
for (const point of detour.trajectory) {
  assert(Math.hypot(point.x - obstacle.position.x, point.y - obstacle.position.y) >= 65);
}
const moving = planFlightManeuver({
  ...input,
  obstacles: [{ ...obstacle, position: { x: 140, y: 120 }, velocity: { x: 0, y: -60 } }],
});
assert(moving.safe);
console.log('PASS inertial command search, detached prediction and swept obstacle clearance');

const sequence = {
  kind: 'sequence',
  first: { kind: 'coast' },
  second: { kind: 'brake' },
  switchSeconds: 0.8,
};
const staged = structuredClone(ship);
advanceManeuverSequence(staged, sequence, flightPerformance, 0, 0.8);
assert.equal(staged.velocity.x, 70);
advanceManeuverSequence(staged, sequence, flightPerformance, 0.8, 0.1);
assert(staged.velocity.x < 70);
const sideways = structuredClone(ship);
sideways.velocity = { x: 0, y: 0 };
advanceManeuverSequence(
  sideways,
  { kind: 'translate', direction: { x: 0, y: 1 }, speed: 40 },
  flightPerformance,
  0,
  0.1
);
assert.equal(sideways.headingRadians, 0);
assert(sideways.velocity.y > 0);
const diagonal = structuredClone(sideways);
advanceManeuverSequence(
  diagonal,
  { kind: 'turn-translate', heading: 0.5, direction: { x: 0.6, y: 0.8 }, speed: 40 },
  flightPerformance,
  0,
  0.1
);
assert(diagonal.headingRadians > 0);
assert(diagonal.velocity.x > 0);
console.log('PASS timed sequences and independent translation and rotation');

const { InertialNavigationRuntime } = loadStandaloneTypeScriptModule(
  path.resolve(__dirname, '../..'),
  'src/systems/navigation/inertial-navigation-runtime.ts'
);
const runtime = new InertialNavigationRuntime();
const movingShip = structuredClone(ship);
const runtimeInput = { ...input, ship: movingShip };
const preview = runtime.advance(runtimeInput, 0.05);
assert.deepEqual(preview[0], movingShip.position);
assert(preview.length > 2);
const before = { ...movingShip.position };
runtime.advance(runtimeInput, 0.05);
assert(movingShip.position.x > before.x);
runtime.reset();
console.log('PASS live command clock and presentation-only forecast');

const { InertialPlanningBudget, MAX_INERTIAL_FLEET_SHIPS } = loadStandaloneTypeScriptModule(
  path.resolve(__dirname, '../..'),
  'src/systems/navigation/inertial-planning-budget.ts'
);
assert.equal(MAX_INERTIAL_FLEET_SHIPS, 20);
const budget = new InertialPlanningBudget(2);
budget.beginTick();
assert(budget.claim());
assert(budget.claim());
assert(!budget.claim());
assert(budget.claim(true), 'collision emergency bypasses the routine allowance');
assert.deepEqual(budget.diagnostics(), { routine: 2, emergency: 1 });
budget.beginTick();
assert(budget.claim());
console.log('PASS shared planning allowance with emergency bypass');
