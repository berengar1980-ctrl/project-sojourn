'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const { applyShipVelocityCommand, advanceShipDrift, brakeShip, turnShipTowardHeading } =
  loadStandaloneTypeScriptModule(root, 'src/core/ship-flight-physics.ts');

function ship(position = { x: 10, y: 20 }, velocity = { x: 0, y: 0 }) {
  return {
    position: { ...position },
    velocity: { ...velocity },
    headingRadians: 0,
    turnRateRadiansPerSecond: 0,
    angularThrust: 0,
  };
}

function close(actual, expected, label) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${label}: ${actual} != ${expected}`);
}

const rcs = ship();
applyShipVelocityCommand(rcs, {
  direction: { x: 0, y: 1 },
  targetSpeed: 100,
  acceleration: 30,
  accelerationMultiplier: 0.4,
  deltaSeconds: 0.1,
});
close(rcs.velocity.x, 0, 'RCS x');
close(rcs.velocity.y, 1.2, 'RCS limited acceleration');
close(rcs.position.x, 10, 'RCS position x');
close(rcs.position.y, 20.12, 'RCS position y');

const tractorAssist = ship();
applyShipVelocityCommand(tractorAssist, {
  direction: { x: 1, y: 0 },
  targetSpeed: 100,
  acceleration: 30,
  accelerationMultiplier: 1.2,
  deltaSeconds: 0.1,
});
close(tractorAssist.velocity.x, 3.6, 'tractor acceleration assist');

const boostRamp = ship();
applyShipVelocityCommand(boostRamp, {
  direction: { x: 1, y: 0 },
  targetSpeed: 100,
  acceleration: 30,
  deltaSeconds: 0.1,
  boost: {
    active: true,
    speedMultiplier: 1.65,
    accelerationRampMultiplier: 2.5,
    rampSeconds: 1,
    rampDurationSeconds: 2,
  },
});
close(boostRamp.velocity.x, 6.75, 'boost ramp acceleration');

const tractorCap = ship();
applyShipVelocityCommand(tractorCap, {
  direction: { x: 1, y: 0 },
  targetSpeed: 100,
  targetSpeedCap: 25,
  acceleration: 30,
  deltaSeconds: 1,
});
close(tractorCap.velocity.x, 25, 'tractor speed cap');

const braking = ship({ x: 0, y: 0 }, { x: 20, y: 0 });
applyShipVelocityCommand(braking, {
  direction: { x: 0, y: 0 },
  targetSpeed: 0,
  acceleration: 30,
  deltaSeconds: 0.5,
});
close(braking.velocity.x, 0, 'stop command');

const counterThrust = ship({ x: 0, y: 0 }, { x: 20, y: 10 });
brakeShip(counterThrust, 0.1);
assert(counterThrust.longitudinalThrust < 0, 'braking commands real counterthrust');
assert(counterThrust.lateralThrust < 0, 'lateral drift is cancelled by opposite RCS');
assert(counterThrust.velocity.x > 0, 'braking retains remaining inertia');

const drift = ship({ x: 9, y: 9 }, { x: 4, y: 6 });
advanceShipDrift(drift, 1, { left: 0, top: 0, right: 10, bottom: 10 });
assert.deepEqual(drift.position, { x: 10, y: 10 });
assert.deepEqual(drift.velocity, { x: 4, y: 6 }, 'drift keeps inertia at field edge');

for (const authority of [
  { powerAvailable: true, engineAvailable: false },
  { powerAvailable: false, engineAvailable: true },
]) {
  const disabled = ship({ x: 100, y: 100 }, { x: 4, y: 6 });
  disabled.longitudinalThrust = 1;
  disabled.lateralThrust = 1;
  turnShipTowardHeading(disabled, Math.PI / 2, 1, 0.1, authority);
  brakeShip(disabled, 0.1, {
    combatSpeed: 120,
    accelerationMetersPerSecond2: 30,
    turnRateRadiansPerSecond: 1,
    authority,
  });
  assert.deepEqual(disabled.velocity, { x: 4, y: 6 });
  close(disabled.position.x, 100.4, 'power loss drift x');
  close(disabled.position.y, 100.6, 'power loss drift y');
  close(disabled.headingRadians, authority.powerAvailable ? 0.1 : 0, 'turn authority');
  close(disabled.longitudinalThrust, 0, 'disabled main thrust');
  close(disabled.lateralThrust, 0, 'disabled RCS translation');
}

const { advancePositionKeeping } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/local-space/local-space-station-keeping.ts'
);
const moving = ship({ x: 100, y: 100 }, { x: 0, y: 0 });
const driftVelocity = { x: -1.44, y: 3.12 };
const hold = { x: 100, y: 100 };
for (let frame = 0; frame < 120; frame++) {
  hold.x += driftVelocity.x * 0.05;
  hold.y += driftVelocity.y * 0.05;
  const before = { ...moving.velocity };
  advancePositionKeeping(moving, hold, 0.05, undefined, 8, 0.4, undefined, driftVelocity, 30);
  assert(
    Math.hypot(moving.velocity.x - before.x, moving.velocity.y - before.y) <=
      30 * 0.4 * 1.35 * 0.05 + 1e-8,
    'station keeping obeys the acceleration limit, including braking'
  );
}
assert(
  Math.hypot(moving.position.x - hold.x, moving.position.y - hold.y) < 1,
  'work-position command follows a drifting body instead of losing work range'
);
const movingInFormation = ship({ x: 100, y: 100 }, driftVelocity);
advancePositionKeeping(
  movingInFormation,
  movingInFormation.position,
  0.05,
  undefined,
  8,
  0.4,
  undefined,
  driftVelocity,
  30
);
close(movingInFormation.velocity.x, driftVelocity.x, 'matched drift x');
close(movingInFormation.velocity.y, driftVelocity.y, 'matched drift y');
close(movingInFormation.longitudinalThrust, 0, 'matched drift needs no main thrust');
close(movingInFormation.lateralThrust, 0, 'matched drift needs no RCS thrust');

const { advanceWorkerScan } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/npcs/npc-worker-primitives.ts'
);
const scanning = { ...movingInFormation, scanProgress: 0 };
const beforeScan = { ...scanning.velocity };
assert.equal(advanceWorkerScan(scanning, 0.05), false);
assert.deepEqual(scanning.velocity, beforeScan, 'scanning must not overwrite live flight velocity');
assert(scanning.scanProgress > 0, 'scan progress is independent of the physical integration');

console.log(
  'PASS shared flight commands preserve RCS, boost ramp, tractor cap, stop and bounded drift'
);

const { createIdleStationKeepingState, updateIdleStationKeeping } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/local-space/local-space-station-keeping.ts'
);
const idle = ship({ x: 100, y: 100 }, { x: 0.1, y: 0.2 });
const oldVelocity = { ...idle.velocity };
const idleState = createIdleStationKeepingState(1337, idle);
assert.deepEqual(idle.velocity, oldVelocity, 'mounting a scene cannot replace physical inertia');
idleState.disturbanceTimer = 0;
const idlePerformance = {
  combatSpeed: 120,
  accelerationMetersPerSecond2: 30,
  turnRateRadiansPerSecond: 1,
  authority: { engineAvailable: false, powerAvailable: false },
};
updateIdleStationKeeping(idleState, idle, idle.position, 1337, 0.1, idlePerformance);
assert.deepEqual(
  idle.velocity,
  oldVelocity,
  'idle disturbances cannot accelerate an unpowered ship'
);

const { shipThrusterDemand } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/combat/embedded-combat-thrusters.ts'
);
assert.equal(shipThrusterDemand({ speed: 120 }).intensity, 0, 'inertial drift has no exhaust');
const maneuverDemand = shipThrusterDemand({ longitudinalThrust: -0.5, lateralThrust: 0.7 });
assert.equal(maneuverDemand.intensity, 0, 'reverse thrust does not fire the main engine');
assert.equal(maneuverDemand.demand.longitudinalThrust, -0.5);
assert.equal(maneuverDemand.demand.lateralThrust, 0.7);
assert.equal(shipThrusterDemand({ longitudinalThrust: 0.6 }).intensity, 0.6);

// A due idle disturbance must still issue a real bounded velocity command.
const poweredIdle = ship({ x: 100, y: 100 });
const poweredIdleState = createIdleStationKeepingState(1337, poweredIdle);
poweredIdleState.disturbanceTimer = 0;
updateIdleStationKeeping(poweredIdleState, poweredIdle, { x: 100, y: 100 }, 1337, 0.1);
assert(Math.hypot(poweredIdle.velocity.x, poweredIdle.velocity.y) > 0);
assert(Math.hypot(poweredIdle.velocity.x, poweredIdle.velocity.y) <= 1.2 * 0.4 * 0.1 + 1e-8);
assert(poweredIdleState.disturbanceTimer > 0);

const { AsteroidSecurityDrone } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/operations/asteroid-security-drone.ts'
);
const { securityDroneFlightPerformance } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/npcs/npc-local-physical-pose.ts'
);
const waitingDrone = new AsteroidSecurityDrone(2000, 1000, []);
waitingDrone.position = { x: 500, y: 500 };
waitingDrone.velocity = { x: 80, y: 0 };
const blockedDestination = { x: 2500, y: 500 };
// First step cannot find a route outside the arena.
waitingDrone.tick(0.08, [], [], [], blockedDestination);
const expectedWait = ship({ ...waitingDrone.position }, { ...waitingDrone.velocity });
expectedWait.headingRadians = waitingDrone.headingRadians;
brakeShip(expectedWait, 0.08, securityDroneFlightPerformance(), {
  left: 0,
  top: 0,
  right: 2000,
  bottom: 1000,
});
waitingDrone.tick(0.08, [], [], [], blockedDestination);
assert.deepEqual(waitingDrone.position, expectedWait.position);
assert.deepEqual(waitingDrone.velocity, expectedWait.velocity);
assert(waitingDrone.position.x > 500, 'route search delay does not freeze physical motion');
assert(waitingDrone.speed < 80, 'waiting drone decelerates through the common integrator');

const { advanceAutopilotRoute } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/local-space/local-space-autopilot.ts'
);
const omniPerformance = securityDroneFlightPerformance();
assert.equal(omniPerformance.omnidirectional, true);
for (const direction of [0, Math.PI / 2, Math.PI]) {
  const drone = ship({ x: 500, y: 500 });
  const destination = {
    x: 500 + Math.cos(direction) * 400,
    y: 500 + Math.sin(direction) * 400,
  };
  advanceAutopilotRoute(
    drone,
    [destination],
    0,
    100,
    0.1,
    true,
    true,
    1,
    undefined,
    omniPerformance
  );
  close(drone.headingRadians, 0, 'drone does not turn its physical heading');
  close(drone.turnRateRadiansPerSecond, 0, 'drone angular rate');
  close(
    Math.hypot(drone.velocity.x, drone.velocity.y),
    omniPerformance.accelerationMetersPerSecond2 * 0.1,
    'equal forward, lateral and backward acceleration'
  );
  close(
    drone.velocity.x * Math.cos(direction) + drone.velocity.y * Math.sin(direction),
    Math.hypot(drone.velocity.x, drone.velocity.y),
    'velocity follows the requested direction immediately'
  );
}

// Free idle motion is real, bounded, and almost entirely unpowered coasting.
const freeIdle = ship({ x: 500, y: 500 });
const freeHold = { ...freeIdle.position };
const freeState = createIdleStationKeepingState(1337, freeIdle);
freeState.disturbanceTimer = 0;
const freePerformance = {
  combatSpeed: 120,
  accelerationMetersPerSecond2: 30,
  turnRateRadiansPerSecond: 1,
};
let movingFrames = 0;
let pulseFrames = 0;
let minAngle = 0;
let maxAngle = 0;
let maxXOffset = 0;
let maxYOffset = 0;
let maxDriftSpeed = 0;
for (let frame = 0; frame < 18000; frame++) {
  updateIdleStationKeeping(freeState, freeIdle, freeHold, 1337, 0.05, freePerformance);
  assert(Math.hypot(freeIdle.position.x - freeHold.x, freeIdle.position.y - freeHold.y) <= 5.6);
  assert(Math.abs(freeIdle.headingRadians) <= (30 * Math.PI) / 180 + 1e-6);
  assert(Math.hypot(freeIdle.velocity.x, freeIdle.velocity.y) <= 0.48 + 1e-6);
  assert(Math.abs(freeIdle.angularThrust) <= 0.08 + 1e-6);
  assert(Math.abs(freeIdle.lateralThrust) <= 0.08 + 1e-6);
  assert(Math.abs(freeIdle.longitudinalThrust) <= 0.08 + 1e-6);
  maxXOffset = Math.max(maxXOffset, Math.abs(freeIdle.position.x - freeHold.x));
  maxYOffset = Math.max(maxYOffset, Math.abs(freeIdle.position.y - freeHold.y));
  maxDriftSpeed = Math.max(maxDriftSpeed, Math.hypot(freeIdle.velocity.x, freeIdle.velocity.y));
  assert.equal(shipThrusterDemand(freeIdle).intensity, 0, 'idle never fires the main engine');
  if (Math.hypot(freeIdle.velocity.x, freeIdle.velocity.y) > 0.01) movingFrames++;
  if (
    Math.abs(freeIdle.angularThrust) > 0.005 ||
    Math.abs(freeIdle.lateralThrust) > 0.005 ||
    Math.abs(freeIdle.longitudinalThrust) > 0.005
  ) {
    pulseFrames++;
  }
  minAngle = Math.min(minAngle, freeIdle.headingRadians);
  maxAngle = Math.max(maxAngle, freeIdle.headingRadians);
}
assert(movingFrames > 17000, 'idle motion does not stop between correction impulses');
assert(pulseFrames < 500, 'idle corrections are rare, short impulses');
assert(minAngle < -0.3 && maxAngle > 0.3, 'idle heading drifts more visibly in both directions');
assert(maxXOffset > 1 && maxYOffset > 1, 'idle drift moves along both world axes');
assert(maxDriftSpeed >= 0.13, 'idle drift uses the increased speed');
applyShipVelocityCommand(freeIdle, {
  direction: { x: 1, y: 0 },
  targetSpeed: 100,
  acceleration: 30,
  deltaSeconds: 0.1,
});
assert.equal(freeIdle.rcsOnly, undefined, 'normal flight immediately resumes normal exhaust');
