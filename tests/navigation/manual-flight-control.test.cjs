'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { advanceManualFlight, manualFlightInput, setManualFlightInput } =
  loadStandaloneTypeScriptModule(root, 'src/systems/navigation/manual-flight-control.ts');
const ship = {
  position: { x: 100, y: 100 },
  velocity: { x: 0, y: 10 },
  headingRadians: 0,
  turnRateRadiansPerSecond: 0,
  angularThrust: 0,
  longitudinalThrust: 0,
  lateralThrust: 0,
};
const npc = { ...ship };
const neutral = { forward: 0, lateral: 0, turn: 0, brake: false, boost: false };
const flightPerformance = {
  combatSpeed: 100,
  accelerationMetersPerSecond2: 30,
  turnRateRadiansPerSecond: 1,
};
const bounds = { left: 0, top: 0, right: 1000, bottom: 1000 };

setManualFlightInput(ship, neutral);
assert.deepEqual(manualFlightInput(ship), neutral);
assert.equal(manualFlightInput(npc), undefined, 'input must never leak to a different actor');
advanceManualFlight(ship, { ...neutral, turn: 1 }, flightPerformance, bounds, 0.1);
assert.ok(ship.headingRadians > 0, 'RCS rotates the hull');
assert.deepEqual(ship.velocity, { x: 0, y: 10 }, 'turning does not redirect drift');
assert.equal(ship.position.y, 101);
advanceManualFlight(ship, { ...neutral, forward: 1 }, flightPerformance, bounds, 0.1);
assert.ok(ship.velocity.x > 0, 'forward thrust accelerates the ship');
const speedBefore = Math.hypot(ship.velocity.x, ship.velocity.y);
advanceManualFlight(ship, { ...neutral, brake: true }, flightPerformance, bounds, 0.1);
assert.ok(
  Math.hypot(ship.velocity.x, ship.velocity.y) < speedBefore,
  'brake applies counterthrust'
);
const velocityBefore = { ...ship.velocity };
advanceManualFlight(
  ship,
  { ...neutral, forward: 1 },
  { ...flightPerformance, authority: { engineAvailable: false, powerAvailable: true } },
  bounds,
  0.1
);
assert.ok(ship.velocity.x > velocityBefore.x);
assert.equal(ship.rcsOnly, true);
assert.equal(ship.cruiseThrust, undefined);
const powerless = { ...ship.velocity };
advanceManualFlight(
  ship,
  { ...neutral, forward: 1 },
  { ...flightPerformance, authority: { engineAvailable: false, powerAvailable: false } },
  bounds,
  0.1
);
assert.deepEqual(ship.velocity, powerless);
setManualFlightInput(ship, null);
assert.equal(manualFlightInput(ship), undefined, 'autopilot releases the input lease');

// Same hull, identical starting pose: lateral and reverse commands use 60%
// of the main engine acceleration, without changing the separate brake.
for (const [command, x, y] of [
  [{ forward: -1 }, -1.8, 0],
  [{ lateral: 1 }, 0, 1.8],
  [{ forward: 1 }, 3, 0],
]) {
  const pilot = {
    ...ship,
    headingRadians: 0,
    position: { x: 500, y: 500 },
    velocity: { x: 0, y: 0 },
  };
  advanceManualFlight(pilot, { ...neutral, ...command }, flightPerformance, bounds, 0.1);
  assert(Math.abs(pilot.velocity.x - x) < 1e-8);
  assert(Math.abs(pilot.velocity.y - y) < 1e-8);
}
