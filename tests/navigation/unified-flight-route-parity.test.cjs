'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const navigation = loadStandaloneTypeScriptModule(
  root,
  'src/systems/local-space/local-space-navigation.ts'
);
const { fieldRouteTarget } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/navigation/field-ship-routing.ts'
);
const { combatRouteHeading } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-asteroid-routing.ts',
  { 'src/systems/local-space/local-space-navigation.ts': navigation }
);

const start = { x: 160, y: 700 };
const target = { x: 1040, y: 700 };
const obstacle = {
  id: 'shared-rock',
  position: { x: 600, y: 700 },
  radius: 100,
  collisionRadius: 100,
  routeBlocking: true,
  velocity: { x: 0, y: 0 },
};
const civilian = navigation.planPointRoute({
  start,
  target,
  asteroids: [obstacle],
  clearance: 55,
  width: 1200,
  height: 1400,
});
assert.equal(civilian.compromised, false, 'civil route keeps full collider clearance');

const combatShip = {
  position: start,
  velocity: { x: 0, y: 0 },
  tactic: 'fight',
  setup: { shieldGeometry: { radiusX: 35, radiusY: 41 } },
  asteroidRoute: [],
  nextAsteroidRouteAt: 0,
};
const combatArena = {
  useFieldBounds: true,
  width: 1200,
  height: 1400,
  obstacles: [{ id: obstacle.id, position: obstacle.position, radius: obstacle.radius }],
  asteroids: [{ id: obstacle.id, position: obstacle.position, velocity: obstacle.velocity }],
};
const heading = combatRouteHeading(combatShip, target, combatArena, 0.08);
assert(heading, 'combat obtains a waypoint from the shared planner');
assert.deepEqual(
  combatShip.asteroidRoute,
  civilian.route.slice(1),
  'combat and civilian callers receive the same production route for identical geometry'
);

const moving = {
  ...obstacle,
  position: { x: 600, y: 600 },
  velocity: { x: 0, y: 80 },
  radius: 55,
  collisionRadius: 55,
};
const unpredicted = navigation.planPointRoute({
  start,
  target,
  asteroids: [moving],
  clearance: 10,
  width: 1200,
  height: 1400,
});
const predicted = navigation.planPointRoute({
  start,
  target,
  asteroids: [moving],
  clearance: 10,
  predictionSeconds: 1.25,
  width: 1200,
  height: 1400,
});
assert.equal(unpredicted.route.length, 2, 'static geometry leaves the path open');
assert(predicted.route.length > 2, 'actual obstacle velocity predicts the crossing');

const blocked = navigation.planPointRoute({
  start,
  target: { x: 600, y: 700 },
  asteroids: [obstacle],
  clearance: 55,
  width: 1200,
  height: 1400,
});
assert.equal(blocked.compromised, true);
assert.deepEqual(
  blocked.route,
  [],
  'unreachable blocked destinations do not return a straight route'
);

// A committed escape must repair a route when traffic blocks its next leg.
const gate = { x: 160, y: 700 };
const escapeStart = { x: 1040, y: 700 };
const runner = {
  position: escapeStart,
  velocity: { x: 0, y: 0 },
  tactic: 'flee',
  setup: { shieldGeometry: { radiusX: 35, radiusY: 41 } },
};
const escapeArena = {
  ...combatArena,
  exitPoint: gate,
  obstacles: [],
  asteroids: [],
};
combatRouteHeading(runner, gate, escapeArena, 0.08);
assert.deepEqual(runner.asteroidRoute.at(-1), gate);
escapeArena.obstacles.push(obstacle);
const detour = combatRouteHeading(runner, gate, escapeArena, 0.08);
assert(detour && Math.abs(detour.y) > 0, 'a stale escape route must be repaired');
assert.deepEqual(runner.asteroidRoute.at(-1), gate);

const gateBlocker = { id: 'gate-blocker', position: gate, radius: 10 };
const regionRunner = { ...runner, asteroidRoute: [], asteroidRouteOrigin: undefined };
const regionArena = { ...escapeArena, obstacles: [gateBlocker] };
combatRouteHeading(regionRunner, gate, regionArena, 0.08);
const endpoint = regionRunner.asteroidRoute.at(-1);
assert(endpoint, 'a blocked gate center may still have a reachable arrival region');
assert(Math.hypot(endpoint.x - gate.x, endpoint.y - gate.y) <= 90);
assert(Math.hypot(endpoint.x - gate.x, endpoint.y - gate.y) >= 65);
assert.deepEqual(regionArena.exitPoint, gate, 'navigation must never move the visible gate');

// Civilian and combat callers resolve the same region goal with equal inputs.
const civilianRunner = { position: escapeStart, speed: 0 };
fieldRouteTarget(
  civilianRunner,
  gate,
  [gateBlocker],
  55,
  { left: 0, top: 0, right: 1200, bottom: 1400 },
  { radius: 90, predictionSeconds: 0.4 }
);
assert.deepEqual(
  civilianRunner.routeState.points.slice(civilianRunner.routeState.index),
  regionRunner.asteroidRoute
);
// A failed search is throttled even if the obstacle disappears on the next tick.
const retrying = { position: start, speed: 0 };
const blockedTarget = obstacle.position;
assert.equal(
  fieldRouteTarget(retrying, blockedTarget, [obstacle], 55, undefined, {
    deltaSeconds: 0.1,
  }),
  null
);
assert.equal(
  fieldRouteTarget(retrying, blockedTarget, [], 55, undefined, {
    deltaSeconds: 0.1,
  }),
  null
);
assert.deepEqual(
  fieldRouteTarget(retrying, blockedTarget, [], 55, undefined, {
    deltaSeconds: 0.65,
  }),
  blockedTarget
);
console.log('PASS unified route geometry, dynamic escape repair and reachable exit regions');

// A new order on the opposite side must discard the previous detour, even
// when that old detour could geometrically connect to the new destination.
const turning = {
  ...combatShip,
  position: { x: 200, y: 700 },
  asteroidRoute: [],
  asteroidRouteGoal: undefined,
  asteroidRouteOrigin: undefined,
};
combatRouteHeading(turning, target, combatArena, 0.08);
assert(turning.asteroidRoute.length > 1, 'initial order commits a rock detour');
const reverse = combatRouteHeading(turning, { x: -300, y: 700 }, combatArena, 0.08);
assert.equal(reverse, null, 'clear reverse course must not retain obsolete obstacle waypoint');
assert.deepEqual(turning.asteroidRoute, [{ x: 0, y: 700 }]);
assert.deepEqual(turning.asteroidRouteGoal, { x: 0, y: 700 }, 'tactical goal remains in bounds');

const turningCivilian = { position: { x: 200, y: 700 }, speed: 0 };
const limits = { left: 0, top: 0, right: 1200, bottom: 1400 };
fieldRouteTarget(turningCivilian, target, [obstacle], 55, limits);
assert(turningCivilian.routeState.points.length > 2);
assert.deepEqual(
  fieldRouteTarget(turningCivilian, { x: 0, y: 700 }, [obstacle], 55, limits),
  { x: 0, y: 700 },
  'same lifecycle replaces the civilian detour when the order reverses'
);
assert.equal(
  fieldRouteTarget(turningCivilian, { x: -300, y: 700 }, [obstacle], 55, limits),
  null,
  'moving-goal update cannot smuggle an out-of-field endpoint into the saved route'
);

const leavingRock = {
  ...obstacle,
  velocity: { x: 0, y: 200 },
};
const departingPlan = navigation.planPointRoute({
  start,
  target,
  asteroids: [leavingRock],
  clearance: 55,
  predictionSeconds: 2,
  width: 1200,
  height: 1400,
});
assert(departingPlan.route.length > 2, 'forecast clearance cannot erase a current obstacle');
const { fieldRouteLegClear, routePhysicalSpeed, routePredictionSeconds } =
  loadStandaloneTypeScriptModule(root, 'src/core/field-geometry.ts');
for (let index = 1; index < departingPlan.route.length; index += 1) {
  assert(
    fieldRouteLegClear(
      departingPlan.route[index - 1],
      departingPlan.route[index],
      leavingRock,
      55,
      2
    ),
    'every planned leg clears current and forecast obstacle positions'
  );
}
const departingShip = { position: start, speed: 0, velocity: { x: 0, y: 0 } };
assert(
  fieldRouteTarget(departingShip, target, [leavingRock], 55, limits, {
    predictionSeconds: 2,
  })
);
assert.deepEqual(departingShip.routeState.points, departingPlan.route);
assert.equal(routePhysicalSpeed({ speed: -40, velocity: { x: -30, y: 40 } }), 50);
assert.equal(routePredictionSeconds(60, 30), 2);
assert.equal(routePredictionSeconds(600, 30), 3);

// Tactical fallback is optional: exact civil and ram destinations stay strict.
const blockedCombat = {
  ...combatShip,
  asteroidRoute: [],
  asteroidRouteGoal: undefined,
  asteroidRouteOrigin: undefined,
};
const alternative = combatRouteHeading(
  blockedCombat,
  obstacle.position,
  combatArena,
  0.08,
  [],
  300
);
assert(alternative && Math.hypot(alternative.x, alternative.y) > 0);
const alternativeEnd = blockedCombat.asteroidRoute.at(-1);
assert(
  Math.hypot(alternativeEnd.x - obstacle.position.x, alternativeEnd.y - obstacle.position.y) >= 155
);
for (const [index, point] of blockedCombat.asteroidRoute.entries()) {
  const previous = index === 0 ? start : blockedCombat.asteroidRoute[index - 1];
  assert(fieldRouteLegClear(previous, point, obstacle, 55, 0.4));
}
blockedCombat.position = alternativeEnd;
blockedCombat.asteroidRoute = [alternativeEnd];
const onward = combatRouteHeading(blockedCombat, obstacle.position, combatArena, 0.08, [], 300);
assert(onward && Math.hypot(onward.x, onward.y) > 0, 'reached fallback is not a permanent stop');
