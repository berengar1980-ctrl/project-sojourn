'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const { advanceAutopilotRoute } = loadStandaloneTypeScriptModule(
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
let completed = false;

for (let frame = 0; frame < 300; frame += 1) {
  const previousIndex = index;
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
  index = result.nextIndex;
  if (previousIndex === 1 && index === 2) intermediateSpeed = ship.speed;
  if (result.completed) {
    completed = true;
    break;
  }
}

assert(intermediateSpeed > 80, 'the ship carries speed through an intermediate route turn');
assert(completed, 'the ship reaches the final waypoint instead of circling around the first turn');

const worker = {
  position: { ...route[0] },
  velocity: { x: 100, y: 0 },
  headingRadians: 0,
  speed: 100,
  routeState: { target: route[2], points: route, index: 1 },
};
let workerCompleted = false;
for (let frame = 0; frame < 300; frame += 1) {
  workerCompleted = moveFieldShip(worker, route[2], 100, 0.1, [], 30, 'grid', flightPerformance);
  if (workerCompleted) break;
}
assert(workerCompleted, 'NPC work routes must use the same fly-through recovery as the player');
assert.deepEqual(worker.position, route[2]);

const blockedShip = {
  position: { x: 200, y: 200 },
  velocity: { x: 20, y: 0 },
  headingRadians: 0,
  speed: 20,
};
const blockedResult = advanceAutopilotRoute(blockedShip, [], 0, 100, 0.1, true);
assert.equal(blockedResult.completed, false, 'no safe route is not arrival');
assert(blockedShip.velocity.x < 20, 'a blocked route applies braking instead of mining');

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
  1,
  'the route display rounds its course change to match continuous flight'
);

console.log('PASS continuous local route following and remaining-route display');
