'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const { advanceAutopilotRoute, resetAutopilotMotion } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/local-space/local-space-autopilot.ts'
);
const { moveFieldShip } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/navigation/field-ship-routing.ts'
);
const { planMiningApproachRoute } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/local-space/local-space-navigation.ts'
);
const { drawRoundedRoute, remainingNavigationRoute } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/local-space/local-space-navigation-route.ts'
);

const ship = {
  position: { x: 0, y: 0 },
  velocity: { x: 100, y: 0 },
  headingRadians: 0,
  turnRateRadiansPerSecond: 0,
  angularThrust: 0,
  lateralThrust: 0,
  longitudinalThrust: 0,
  get speed() {
    return Math.hypot(this.velocity.x, this.velocity.y);
  },
};
const route = [
  { x: 0, y: 0 },
  { x: 300, y: 0 },
  { x: 300, y: 300 },
];
const flightPerformance = {
  combatSpeed: 150,
  accelerationMetersPerSecond2: 30,
  turnRateRadiansPerSecond: 0.6,
};
let index = 1;
let intermediateSpeed = 0;
let maxHeading = 0;
let completed = false;

for (let frame = 0; frame < 300; frame += 1) {
  const previousIndex = index;
  const before = { ...ship.position };
  const result = advanceAutopilotRoute(
    ship,
    route,
    index,
    100,
    0.1,
    true,
    false,
    1,
    undefined,
    flightPerformance
  );
  assert(Math.abs(ship.position.x - before.x - ship.velocity.x * 0.1) < 1e-8);
  assert(Math.abs(ship.position.y - before.y - ship.velocity.y * 0.1) < 1e-8);
  index = result.nextIndex;
  maxHeading = Math.max(maxHeading, Math.abs(ship.headingRadians));
  if (previousIndex === 1 && index === 2) intermediateSpeed = ship.speed;
  if (result.completed) {
    completed = true;
    break;
  }
}

assert(intermediateSpeed <= 0.1, 'a sharp corner is a real braking point');
assert(maxHeading > 1, 'a long transverse leg uses ordinary turning');
assert(completed, 'the ship reaches the final waypoint instead of circling around the first turn');

const offsetRoute = [
  { x: 0, y: 0 },
  { x: 140, y: 0 },
  { x: 140, y: 40 },
  { x: 300, y: 40 },
];
const offset = {
  position: { ...offsetRoute[1] },
  velocity: { x: 0, y: 0 },
  headingRadians: 0,
  speed: 0,
};
let offsetIndex = 2;
let lateralFrames = 0;
let maxCrossTrack = 0;
let offsetCompleted = false;
for (let frame = 0; frame < 600; frame++) {
  const beforeIndex = offsetIndex;
  const result = advanceAutopilotRoute(
    offset,
    offsetRoute,
    offsetIndex,
    100,
    0.1,
    true,
    false,
    1,
    undefined,
    flightPerformance
  );
  offsetIndex = result.nextIndex;
  if (beforeIndex === 2) {
    maxCrossTrack = Math.max(maxCrossTrack, Math.abs(offset.position.x - 140));
    assert(Math.abs(offset.headingRadians) < 0.01, 'offset keeps its original bow orientation');
    if (Math.abs(offset.lateralThrust) > 0.1) lateralFrames += 1;
    if (offsetIndex === 3) assert(Math.hypot(offset.velocity.x, offset.velocity.y) <= 0.1);
  }
  if (result.completed) {
    offsetCompleted = true;
    break;
  }
}
assert(offsetCompleted, 'a short offset is followed by forward travel to the destination');
assert(lateralFrames > 5, 'offset accelerates and brakes using real lateral RCS');
assert(maxCrossTrack < 2, 'offset remains inside its committed corridor');

const { routeShouldStrafe, routePlannedSpeed } = loadStandaloneTypeScriptModule(
  root,
  'src/core/field-geometry.ts'
);
const profile = { cruiseSpeed: 100, acceleration: 30, turnRate: 0.6, brakeAtEnd: true };
const stopped = { headingRadians: 0, velocity: { x: 0, y: 0 } };
assert(routeShouldStrafe(stopped, offsetRoute, 2, profile));
assert(routeShouldStrafe(stopped, offsetRoute.slice(1), 1, profile));
assert(
  routeShouldStrafe(stopped, offsetRoute, 2, { ...profile, turnRate: 2 }),
  'compact RCS offsets do not need a 15 percent time advantage'
);
assert(!routeShouldStrafe(stopped, offsetRoute, 2, { ...profile, turnRate: 8 }));
assert(!routeShouldStrafe({ ...stopped, velocity: { x: 50, y: 0 } }, offsetRoute, 2, profile));
assert(!routeShouldStrafe(stopped, route, 2, profile));
assert(
  routePlannedSpeed({ x: 260, y: 0 }, route, 1, profile) <
    routePlannedSpeed({ x: 100, y: 0 }, route, 1, profile),
  'the shared envelope reduces speed approaching a sharp corner'
);

const worker = {
  position: { ...route[0] },
  velocity: { x: 100, y: 0 },
  headingRadians: 0,
  speed: 100,
  routeState: { target: route[2], points: route, index: 1 },
};
let workerCompleted = false;
for (let frame = 0; frame < 300; frame += 1) {
  workerCompleted = moveFieldShip(worker, route[2], 100, 0.1, [], 30, flightPerformance);
  if (workerCompleted) break;
}
assert(workerCompleted, 'NPC work routes must use the same fly-through recovery as the player');
assert(
  Math.hypot(worker.position.x - route[2].x, worker.position.y - route[2].y) <= 0.5,
  'physical final stop within half a meter without snapping to a waypoint'
);
assert(Math.hypot(worker.velocity.x, worker.velocity.y) <= 0.1);

const turningWorker = {
  position: { x: 100, y: 100 },
  velocity: { x: 0, y: 0 },
  headingRadians: 0,
  speed: 0,
};
advanceAutopilotRoute(
  turningWorker,
  [turningWorker.position, { x: 100, y: 500 }],
  1,
  100,
  0.1,
  true,
  false,
  1,
  { obstacles: [], clearance: 30, manageLeg: false },
  flightPerformance
);
assert(turningWorker.headingRadians > 0, 'a checked flight step commits its actual hull heading');

const blockedShip = {
  position: { x: 200, y: 200 },
  velocity: { x: 20, y: 0 },
  headingRadians: 0,
  speed: 20,
};
resetAutopilotMotion(blockedShip);
assert.deepEqual(blockedShip.velocity, { x: 20, y: 0 }, 'new order keeps inertia');
const blockedResult = advanceAutopilotRoute(blockedShip, [], 0, 100, 0.1, true);
assert.equal(blockedResult.completed, false, 'no safe route is not arrival');
assert(blockedShip.velocity.x < 20, 'a blocked route applies braking instead of mining');
assert(blockedShip.velocity.x > 0, 'braking is acceleration limited');
const beforeYield = { ...blockedShip.position };
const beforeYieldSpeed = blockedShip.velocity.x;
const yieldResult = advanceAutopilotRoute(
  blockedShip,
  [{ x: 500, y: 200 }],
  0,
  100,
  0.1,
  true,
  false,
  1,
  { obstacles: [{ id: 'solid', position: { x: 212, y: 200 }, radius: 5 }], clearance: 10 }
);
assert.equal(yieldResult.completed, false);
assert(blockedShip.velocity.x > 0 && blockedShip.velocity.x < beforeYieldSpeed);
assert(Math.abs(blockedShip.position.x - beforeYield.x - blockedShip.velocity.x * 0.1) < 1e-8);

const target = {
  id: 'unreachable-rock',
  position: { x: 50, y: 50 },
  radius: 100,
  routeBlocking: true,
};
assert.deepEqual(
  planMiningApproachRoute({
    start: { x: 5, y: 5 },
    target,
    asteroids: [target],
    clearance: 20,
    width: 100,
    height: 100,
  }),
  [],
  'an unreachable work site must not become an unchecked direct course'
);
assert.deepEqual(
  remainingNavigationRoute(route, { x: 60, y: 10 }),
  [
    { x: 60, y: 10 },
    { x: 60, y: 0 },
    { x: 300, y: 0 },
    { x: 300, y: 300 },
  ],
  'the route display shows a rejoin lead and omits the completed leg'
);
assert.deepEqual(
  remainingNavigationRoute(route, { x: 75, y: 25 })[0],
  { x: 75, y: 25 },
  'a ship outside the route line is shown with a lead back to the route'
);
const curveCommands = [];
drawRoundedRoute(
  {
    moveTo: (...point) => curveCommands.push(['moveTo', ...point]),
    lineTo: (...point) => curveCommands.push(['lineTo', ...point]),
    quadraticCurveTo: (...points) => curveCommands.push(['quadraticCurveTo', ...points]),
  },
  route,
  (point) => point
);
assert.equal(
  curveCommands.filter(([command]) => command === 'quadraticCurveTo').length,
  0,
  'the route display must not round a committed sharp corner again'
);

assert(curveCommands.some(([command, x, y]) => command === 'lineTo' && x === 300 && y === 0));

console.log('PASS inertial route following, lateral RCS and remaining-route display');
