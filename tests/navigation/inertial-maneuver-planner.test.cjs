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

// A real cruise/coast command must not switch off travel effects or add physical acceleration.
function coastState(velocity, target, authority) {
  const actor = structuredClone(ship);
  actor.velocity = velocity;
  const clock = new InertialNavigationRuntime();
  clock.restoreState({
    plan: { maneuver: { kind: 'coast' }, trajectory: [], safe: true, durationSeconds: 3 },
    elapsed: 0,
    checks: 0,
    stall: 0,
    escapeAge: 0,
    waiting: false,
  });
  const performance = { ...flightPerformance, ...(authority ? { authority } : {}) };
  for (let frame = 0; frame < 5; frame++) {
    clock.advance({ ...input, ship: actor, target, performance }, 0.1);
  }
  return actor;
}
const forwardCoast = coastState({ x: 70, y: 0 }, { x: 1000, y: 0 });
assert.equal(forwardCoast.cruiseThrust, true);
assert.equal(forwardCoast.longitudinalThrust, 0);
assert.equal(forwardCoast.velocity.x, 70);
const sideCoast = coastState({ x: 0, y: 40 }, { x: 0, y: 1000 });
assert.equal(sideCoast.lateralCruiseThrust, 0.18);
assert.equal(sideCoast.lateralThrust, 0);
assert.equal(sideCoast.velocity.y, 40);
const disabled = coastState(
  { x: 70, y: 0 },
  { x: 1000, y: 0 },
  {
    engineAvailable: false,
    powerAvailable: false,
  }
);
assert.equal(disabled.cruiseThrust, undefined);
advanceManeuverSequence(forwardCoast, { kind: 'brake' }, flightPerformance, 0, 0.1);
assert.equal(forwardCoast.cruiseThrust, undefined);
assert(forwardCoast.longitudinalThrust < 0);
advanceManeuverSequence(sideCoast, { kind: 'brake' }, flightPerformance, 0, 0.1);
assert.equal(sideCoast.lateralCruiseThrust, undefined);
console.log('PASS aligned coast presentation, physical thrust isolation and braking cutoff');

// An unused preview must not alter navigation, RCS presentation or the checkpoint.
const visibleClock = new InertialNavigationRuntime();
const simulationClock = new InertialNavigationRuntime();
const visibleInput = { ...input, ship: structuredClone(ship), obstacles: [obstacle] };
const simulationInput = { ...visibleInput, ship: structuredClone(ship) };
for (let frame = 0; frame < 80; frame++) {
  visibleClock.advance(visibleInput, 0.05);
  assert.deepEqual(simulationClock.advance(simulationInput, 0.05, undefined, false), []);
  assert.deepEqual(simulationInput.ship, visibleInput.ship);
  assert.deepEqual(simulationClock.exportState(), visibleClock.exportState());
}
console.log('PASS simulation-only navigation retains the exact pose and checkpoint');

// A low-utility compact result forces expansion; common candidates are not evaluated twice.
let commandLists = 0;
const blocked = planFlightManeuver({
  ...input,
  obstacles: [{ id: 'overlap', position: { x: 0, y: 1 }, radius: 100 }],
  adaptiveSearch: true,
  backgroundSearch: true,
  preference: {
    commands: () => {
      commandLists++;
      return [];
    },
    routeWeight: 1,
    score: () => -100000,
  },
});
assert(!blocked.safe || blocked.score < 1);
assert.equal(commandLists, 1, 'expanded search must not regenerate or forecast common candidates');
console.log('PASS blocked navigation expands only the remaining drive candidates');
