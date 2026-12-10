'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const { planFlightManeuver, advanceFlightManeuver } = loadStandaloneTypeScriptModule(
  path.resolve(__dirname, '../..'),
  'src/systems/navigation/inertial-maneuver-planner.ts'
);

const performance = {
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
  performance,
  obstacles: [],
  clearance: 20,
};
const clear = planFlightManeuver(input);
assert(clear.safe);
assert.equal(JSON.stringify(ship), initial, 'planning never mutates the live pose');
assert(clear.trajectory.at(-1).x > 100);
const live = structuredClone(ship);
advanceFlightManeuver(live, clear.maneuver, performance, 0.1);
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
