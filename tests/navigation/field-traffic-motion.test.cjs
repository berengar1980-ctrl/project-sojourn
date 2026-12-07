'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { trafficStepClear } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/navigation/field-traffic-obstacles.ts'
);
const { moveFieldShip } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/navigation/field-ship-routing.ts'
);
const { advanceAutopilotRoute } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/local-space/local-space-autopilot.ts'
);

const { solidFieldRockObstacles } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/local-space/local-asteroid-footprint.ts'
);
const start = { x: 0, y: 0 };
const next = { x: 10, y: 0 };
const crossing = {
  id: 'crossing',
  position: { x: 60, y: -60 },
  radius: 10,
  velocity: { x: 0, y: 100 },
};
assert(!trafficStepClear(start, next, 0.1, [crossing], 10), 'yield before crossing');
assert(
  trafficStepClear(start, next, 0.1, [{ ...crossing, velocity: { x: 0, y: -100 } }], 10),
  'departing ship must not trigger a stop'
);
const overlap = {
  id: 'overlap',
  position: { x: 5, y: 0 },
  radius: 10,
  velocity: { x: 0, y: 0 },
};
assert(!trafficStepClear(start, next, 0.1, [overlap], 10));
assert(trafficStepClear(start, { x: -10, y: 0 }, 0.1, [overlap], 10));

const stationaryRock = { id: 'solid', position: { x: 18, y: 0 }, radius: 5 };
assert(
  !trafficStepClear(start, next, 0.1, [stationaryRock], 10),
  'a missing velocity is stationary, not nonphysical'
);
const driftingRock = solidFieldRockObstacles([
  {
    ...crossing,
    routeBlocking: true,
    radius: 50,
    collisionRadius: 10,
    physics: { velocity: crossing.velocity },
  },
])[0];
assert.equal(driftingRock.radius, 10, 'traffic uses the physical radius, not the sprite radius');
assert.deepEqual(driftingRock.velocity, crossing.velocity);
assert(!trafficStepClear(start, next, 0.1, [driftingRock], 10));
const target = { x: 200, y: 0 };
const ship = { position: { ...start }, headingRadians: 0, speed: 0 };
assert.equal(moveFieldShip(ship, target, 100, 0.1, [crossing], 10), false);
assert.deepEqual(ship.position, start);
const saved = ship.routeState;
assert(saved);
assert.equal(moveFieldShip(ship, target, 100, 0.1, [], 10), false);
assert.equal(ship.routeState, saved, 'yielding must retain the existing route');
assert.ok(Math.abs(ship.position.x - 0.3) < 1e-8, 'field route must use the shared acceleration');
assert.deepEqual(ship.velocity, { x: 3, y: 0 });

const player = { position: { ...start }, headingRadians: 0, speed: 0 };
const route = [target];
const result = advanceAutopilotRoute(player, route, 0, 100, 0.1, false, false, 1, {
  obstacles: [crossing],
  clearance: 10,
});
assert.deepEqual(result, { nextIndex: 0, completed: false });
assert.deepEqual(player.position, start);
assert.equal(player.speed, 0);
console.log('PASS relative traffic prediction, safe separation and route retention');

const forecastWorker = {
  position: { x: 100, y: 400 },
  headingRadians: 0,
  velocity: { x: 60, y: 0 },
  speed: 60,
};
const forecastGoal = { x: 900, y: 400 };
const incomingRock = {
  id: 'incoming-solid-rock',
  position: { x: 500, y: 240 },
  radius: 40,
  velocity: { x: 0, y: 80 },
};
moveFieldShip(
  forecastWorker,
  forecastGoal,
  100,
  0.08,
  [incomingRock],
  20,
  { combatSpeed: 100, accelerationMetersPerSecond2: 30, turnRateRadiansPerSecond: 1.15 },
  { left: 0, top: 0, right: 1200, bottom: 900 }
);
assert(forecastWorker.routeState, 'worker can find a safe route before the obstacle crosses');
assert(
  forecastWorker.routeState.points.length > 2,
  'worker uses the same braking forecast as combat before entering a crossing'
);

// A rejected translation must still allow the turn that clears the next leg.
const turning = {
  position: { x: 200, y: 200 },
  velocity: { x: 0, y: 0 },
  headingRadians: 0,
  speed: 0,
};
const turnRoute = [{ x: 200, y: 500 }];
const closeRock = { id: 'close-rock', position: { x: 212, y: 200 }, radius: 5 };
advanceAutopilotRoute(turning, turnRoute, 0, 100, 0.1, false, false, 1, {
  obstacles: [closeRock],
  clearance: 10,
});
assert(turning.headingRadians > 0, 'a blocked translation must not discard the turn');
assert.deepEqual(turning.position, { x: 200, y: 200 });
let reached = false;
for (let frame = 0; frame < 500; frame += 1) {
  const turnResult = advanceAutopilotRoute(turning, turnRoute, 0, 60, 0.1, true, true, 1, {
    obstacles: [closeRock],
    clearance: 10,
  });
  if (turnResult.completed) {
    reached = true;
    break;
  }
}
assert(reached, 'shared autopilot turns away from an overlap and reaches its order');

// Real audit geometry: an approaching rock closes faster than a stopped hull
// can accelerate on its first step, but there is still ample physical clearance.
const auditStart = { x: 2340.9616386863286, y: 852.0494583657196 };
const auditRock = {
  id: 'asteroid-868725394-65',
  position: { x: 2423.802884951234, y: 787.8978186361492 },
  radius: 45.66469483186511,
  velocity: { x: -2.3569835393916625, y: 2.8995933284739137 },
};
assert(
  trafficStepClear(
    auditStart,
    { x: auditStart.x - 0.02, y: auditStart.y },
    0.0625,
    [auditRock],
    65
  ),
  'the first outward acceleration step must not be rejected by the safety halo'
);
assert(
  !trafficStepClear(
    auditStart,
    { x: auditStart.x + 0.02, y: auditStart.y },
    0.0625,
    [auditRock],
    65
  ),
  'an inward step is still blocked'
);
const escapeShip = {
  position: { ...auditStart },
  headingRadians: Math.PI,
  velocity: { x: 0, y: 0 },
  get speed() {
    return Math.hypot(this.velocity.x, this.velocity.y);
  },
};
const initialGap = Math.hypot(
  auditStart.x - auditRock.position.x,
  auditStart.y - auditRock.position.y
);
for (let frame = 0; frame < 160; frame++) {
  moveFieldShip(
    escapeShip,
    { x: 2238.6, y: 180 },
    60,
    0.0625,
    [auditRock],
    65,
    { combatSpeed: 60, accelerationMetersPerSecond2: 30, turnRateRadiansPerSecond: 1.15 },
    { left: 0, top: 0, right: 4200, bottom: 2600 }
  );
}
assert(
  Math.hypot(
    escapeShip.position.x - auditRock.position.x,
    escapeShip.position.y - auditRock.position.y
  ) > initialGap,
  'a loaded worker must escape the audit overlap with physical flight'
);
