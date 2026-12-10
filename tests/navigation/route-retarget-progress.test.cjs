'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { planPointRoute } = load('src/systems/local-space/local-space-navigation.ts');
const { advanceAutopilotRoute } = load('src/systems/local-space/local-space-autopilot.ts');
const geometry = load('src/core/field-geometry.ts');
const { routeEntrySpeedLimit, routeMotionInputs, routeRecoverySpeedFactor } = geometry;
const { routeLegTravelSeconds } = geometry;
const { tacticalRouteRecoverySpeed, tacticalLateralSpeed } = load(
  'src/systems/combat/combat-route-steering.ts'
);
const { preferredOffsetRoute } = load('src/systems/local-space/local-space-route-flanks.ts');
const hazardsModule = 'src/systems/local-space/local-space-autopilot-hazards.ts';
const { LocalSpaceAutopilotHazards } = load(hazardsModule);
const { remainingNavigationRoute } = load('src/ui/local-space/local-space-navigation-route.ts');

const start = { x: 1000, y: 1000 };
const target = { x: 500, y: 1000 };
const pose = { velocity: { x: 80, y: 0 }, headingRadians: 0 };
const base = {
  start,
  target,
  width: 2400,
  height: 2000,
  asteroids: [],
  clearance: 50,
  minimumClearance: 26,
};

for (const [speed, acceleration, turnRate] of [
  [101, 35.2, 0.66],
  [78, 31.6, 0.54],
  [78, 28, 0.42],
  [69, 24.4, 0.4],
]) {
  const performance = {
    combatSpeed: speed,
    accelerationMetersPerSecond2: acceleration,
    turnRateRadiansPerSecond: turnRate,
  };
  const motion = routeMotionInputs(pose, acceleration, turnRate);
  const plan = planPointRoute({ ...base, ...motion });
  assert.equal(plan.compromised, false);
  assert(plan.route.length >= 3, 'reverse order requires a planned braking lead');
  assert(plan.route[1].x > start.x, 'the braking point lies along existing momentum');
  assert.equal(plan.route[1].y, start.y);
  const aligned = planPointRoute({ ...base, ...motion, target: { x: 1800, y: 1000 } });
  assert.equal(aligned.route.length, 2, 'aligned flight does not need a stop');
  assert(routeEntrySpeedLimit(start, target, motion.entryMotion, speed) <= 8);

  const ship = {
    position: { ...start },
    velocity: { ...pose.velocity },
    headingRadians: 0,
    speed: 80,
  };
  let index = 1;
  let completed = false;
  for (let frame = 0; frame < 900; frame++) {
    const before = { ...ship.position };
    const result = advanceAutopilotRoute(
      ship,
      plan.route,
      index,
      speed,
      0.08,
      true,
      true,
      1,
      undefined,
      performance
    );
    assert(Math.abs(ship.position.x - before.x - ship.velocity.x * 0.08) < 1e-8);
    assert(Math.abs(ship.position.y - before.y - ship.velocity.y * 0.08) < 1e-8);
    index = result.nextIndex;
    if (result.completed) {
      completed = true;
      break;
    }
  }
  assert(completed, 'reversed course must eventually reach the destination');
}

assert.equal(routeLegTravelSeconds(100, 50, 50, 25), 2);
assert(routeLegTravelSeconds(100, 0, 50, 25) > 2);
assert(routeLegTravelSeconds(100, -50, 50, 25) > routeLegTravelSeconds(100, 0, 50, 25));

const rock = {
  id: 'blocked-braking-lead',
  position: { x: 1080, y: 1000 },
  radius: 25,
  routeBlocking: true,
};
const motion = routeMotionInputs(pose, 30, 0.6);
const unsafeLead = planPointRoute({ ...base, ...motion, asteroids: [rock] });
assert.equal(unsafeLead.route.length, 2, 'a rock blocks the optional braking lead');
const blocked = planPointRoute({
  ...base,
  target: { x: 500, y: 1000 },
  asteroids: [{ ...rock, position: { x: 540, y: 1000 } }],
});
assert.equal(blocked.route.length, 0, 'minimum shield clearance cannot silently become zero');

const escapeStart = { x: 1000, y: 1000 };
const escapePlan = planPointRoute({
  ...base,
  start: escapeStart,
  target: { x: 1500, y: 1000 },
  ...motion,
  asteroids: [{ ...rock, position: { x: 970, y: 1000 }, radius: 25 }],
});
assert(escapePlan.route.length >= 2, 'existing shield overlap permits outward departure');
assert.deepEqual(escapePlan.route.at(-1), { x: 1500, y: 1000 });

const forecastRock = {
  ...rock,
  id: 'temporary-forecast',
  position: { x: 500, y: 1300 },
  velocity: { x: 0, y: -150 },
};
const forecast = planPointRoute({
  ...base,
  ...motion,
  predictionSeconds: 2,
  asteroids: [forecastRock],
});
assert(forecast.compromised, 'a route through a forecast obstruction must be marked risky');
assert(forecast.route.length >= 2, 'a moving forecast must not be a permanent wall');
assert.deepEqual(forecast.route.at(-1), target);

const notices = [];
const player = {
  position: { x: 300, y: 300 },
  velocity: { x: 0, y: 0 },
  headingRadians: 0,
  speed: 0,
};
const instance = { ship: player, asteroids: [], width: 2400, height: 2000 };
const hazards = new LocalSpaceAutopilotHazards(
  instance,
  { radiusX: 26, radiusY: 26 },
  100,
  { piloting: 0, sensors: 0 },
  () => 1,
  (message) => notices.push(message),
  () => [],
  () => []
);
const destination = { x: 900, y: 300 };
let route = [player.position, { x: 300, y: 700 }, destination];
let index = 1;
for (let frame = 0; frame < 100; frame++) {
  const reviewed = hazards.review(0.1, route, index, undefined, destination);
  route = reviewed.route;
  index = reviewed.index;
}
assert.equal(notices.filter((message) => message.includes('RISIKOFLUG')).length, 1);
assert.deepEqual(route, [player.position, destination]);
assert.equal(index, 1);
assert.equal(routeRecoverySpeedFactor(7.99), 0);
assert.equal(routeRecoverySpeedFactor(8), 0.35);
hazards.reset();
notices.length = 0;
instance.asteroids = [
  {
    ...rock,
    position: { x: 890, y: 300 },
    radius: 25,
    physics: { velocity: { x: 0, y: 0 } },
  },
];
let emptyRoute = [];
let emptyIndex = 0;
for (let frame = 0; frame < 25; frame++) {
  const reviewed = hazards.review(0.1, emptyRoute, emptyIndex, undefined, destination);
  emptyRoute = reviewed.route;
  emptyIndex = reviewed.index;
}
assert.equal(notices.filter((message) => message.includes('RISIKOFLUG')).length, 0);
for (let frame = 0; frame < 75; frame++) {
  const reviewed = hazards.review(0.1, emptyRoute, emptyIndex, undefined, destination);
  emptyRoute = reviewed.route;
  emptyIndex = reviewed.index;
}
assert.equal(notices.filter((message) => message.includes('RISIKOFLUG')).length, 1);
assert.deepEqual(emptyRoute.at(-1), destination);
assert.equal(emptyIndex, 1);

hazards.reset();
notices.length = 0;
instance.asteroids = [];
const recoveredOrder = hazards.review(0.65, [], 0, undefined, destination);
assert.equal(recoveredOrder.index, 1);
assert.deepEqual(recoveredOrder.route.at(-1), destination);
assert.equal(notices.filter((message) => message.includes('RISIKOFLUG')).length, 0);

const fighter = {
  position: start,
  velocity: pose.velocity,
  headingRadians: 0,
  setup: { combatSpeed: 100 },
  trafficProgress: { waiting: 8 },
};
assert.equal(tacticalRouteRecoverySpeed(fighter, { x: -1, y: 0 }, 1, 'intercept', true), 0.35);
for (const kind of ['ram', 'pass', 'escape']) {
  assert.equal(tacticalRouteRecoverySpeed(fighter, { x: -1, y: 0 }, 1, kind, true), 0);
}
assert.equal(tacticalRouteRecoverySpeed(fighter, { x: -1, y: 0 }, 1, 'intercept', false), 1);

const laneStart = { x: 100, y: 100 };
const laneTarget = { x: 700, y: 160 };
const longDetour = [laneStart, { x: 300, y: 400 }, { x: 600, y: 400 }, laneTarget];
const restingPose = { velocity: { x: 0, y: 0 }, headingRadians: 0 };
const laneMotion = routeMotionInputs(restingPose, 30, 0.5, 100);
const offset = preferredOffsetRoute(longDetour, laneMotion.entryMotion, [], 26, 1000, 1000);
assert.notDeepEqual(offset, longDetour, 'the planner evaluates a shorter RCS lane change');
assert.deepEqual(offset[0], laneStart);
assert.deepEqual(offset.at(-1), laneTarget);
assert.deepEqual(
  preferredOffsetRoute(
    longDetour,
    laneMotion.entryMotion,
    [{ id: 'wall', position: { x: 400, y: 130 }, radius: 300, routeBlocking: true }],
    26,
    1000,
    1000
  ),
  longDetour,
  'a time advantage does not permit an obstructed offset'
);

// Execute the selected candidate, rather than only testing the geometry predicate.
function flySelectedOffset(points) {
  const ship = {
    position: { ...points[0] },
    velocity: { x: 0, y: 0 },
    headingRadians: 0,
    speed: 0,
  };
  const performance = {
    combatSpeed: 100,
    accelerationMetersPerSecond2: 30,
    turnRateRadiansPerSecond: 0.5,
  };
  let offsetIndex = 1;
  let lateralFrames = 0;
  let arrived = false;
  for (let frame = 0; frame < 900; frame++) {
    const result = advanceAutopilotRoute(
      ship,
      points,
      offsetIndex,
      100,
      0.08,
      true,
      true,
      1,
      undefined,
      performance
    );
    offsetIndex = result.nextIndex;
    const cos = Math.cos(ship.headingRadians);
    const sin = Math.sin(ship.headingRadians);
    const forward = Math.abs(ship.velocity.x * cos + ship.velocity.y * sin);
    const side = Math.abs(ship.velocity.y * cos - ship.velocity.x * sin);
    const stableBow = Math.abs(ship.turnRateRadiansPerSecond) < 0.05;
    if (side > 5 && forward <= side * 0.65 && stableBow) lateralFrames++;
    if (result.completed) {
      arrived = true;
      break;
    }
  }
  assert(arrived, 'selected offset must reach the actual target');
  assert(lateralFrames >= 5, 'selected offset must execute sustained lateral or diagonal thrust');
}
flySelectedOffset(offset);

const farGoal = { x: 700, y: 900 };
const localDetour = [laneStart, { x: 150, y: 650 }, { x: 650, y: 650 }, laneTarget, farGoal];
const localOffset = preferredOffsetRoute(localDetour, laneMotion.entryMotion, [], 26, 1000, 1000);
assert.notDeepEqual(localOffset, localDetour, 'local lane change need not align with final goal');
assert.deepEqual(localOffset.slice(-2), [laneTarget, farGoal]);

const tacticalWaypoint = { x: 100, y: 140 };
const tacticalContinuation = { x: 500, y: 140 };
const tacticalOffset = {
  ...fighter,
  position: { x: 100, y: 100 },
  velocity: { x: 0, y: 0 },
  setup: { id: 'patrol', shipId: 'patrol-60m-variant-01', combatSpeed: 100 },
  asteroidRouteOrigin: { x: 100, y: 100 },
  asteroidRoute: [tacticalWaypoint, tacticalContinuation],
};
assert(tacticalLateralSpeed(tacticalOffset, { x: 0, y: 1 }, 'intercept') > 0);
assert.equal(tacticalLateralSpeed(tacticalOffset, { x: 1, y: 0 }, 'intercept'), undefined);
assert.equal(tacticalLateralSpeed(tacticalOffset, { x: 0, y: 1 }, 'pass'), undefined);

const cornerPoint = { x: 200, y: 100 };
const cornerContinuation = { x: 200, y: 400 };
const approachingCorner = {
  ...fighter,
  position: { x: 190, y: 100 },
  velocity: { x: 80, y: 0 },
  trafficProgress: { waiting: 0 },
  asteroidRouteOrigin: { x: 100, y: 100 },
  asteroidRoute: [cornerPoint, cornerContinuation],
};
const east = { x: 1, y: 0 };
assert(
  tacticalRouteRecoverySpeed(approachingCorner, east, 1, 'intercept', false) < 1,
  'ordinary tactical corner braking must start before a stall'
);
assert.equal(tacticalRouteRecoverySpeed(approachingCorner, east, 1, 'pass', false), 1);

const visible = remainingNavigationRoute(
  [start, { x: 1500, y: 1000 }, { x: 1000, y: 1100 }, target],
  { x: 1020, y: 1100 },
  1
);
assert.deepEqual(visible[1], { x: 1500, y: 1000 }, 'display must not skip the active waypoint');

console.log('PASS route entry, shield clearance, bounded recovery and active waypoint display');
