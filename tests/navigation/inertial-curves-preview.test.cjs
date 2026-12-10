'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const physics = load('src/core/ship-flight-physics.ts');
const geometry = load('src/core/field-geometry.ts');
const { inertialRoundedRoute, routeSegmentClear } = load(
  'src/systems/local-space/local-space-route-flanks.ts'
);
const { advanceAutopilotRoute } = load('src/systems/local-space/local-space-autopilot.ts');
const { combatForecastSpeed } = load('src/systems/combat/combat-inertial-thrust.ts');
const { mainEngineThrust, ThrusterPresentation } = load(
  'src/systems/ships/ship-maneuver-thrusters.ts'
);

function pose(position, vx = 0) {
  return {
    position: { ...position },
    velocity: { x: vx, y: 0 },
    headingRadians: 0,
    turnRateRadiansPerSecond: 0,
    angularThrust: 0,
    lateralThrust: 0,
    longitudinalThrust: 0,
    speed: vx,
  };
}

const start = { x: 100, y: 100 };
const corner = { x: 500, y: 100 };
const goal = { x: 500, y: 500 };
const raw = [start, corner, goal];
const motion = geometry.routeMotionInputs(pose(start, 65), 30, 0.6, 80).entryMotion;
const curved = inertialRoundedRoute(raw, motion, [], 35, 1000, 1000);
assert(curved.length > 3, 'a wide right-angle route receives actual tangent arc samples');
assert.deepEqual(curved[0], start);
assert.deepEqual(curved.at(-1), goal);
assert(
  curved.slice(1, -1).every((_, index) => !geometry.routeCornerRequiresStop(curved, index + 1)),
  'a feasible arc has no forced intermediate stop'
);
const block = { id: 'inner-rock', position: { x: 452, y: 145 }, radius: 5, routeBlocking: true };
const safeCurve = inertialRoundedRoute(raw, motion, [block], 35, 1000, 1000);
assert(
  safeCurve
    .slice(1)
    .every((point, index) => routeSegmentClear(safeCurve[index], point, [block], 35)),
  'rounding must never cut through the protected obstacle margin'
);
assert.deepEqual(
  inertialRoundedRoute(raw, motion, [], 35, 1000, 1000, true),
  raw,
  'a deliberate braking lead retains its sharp stop'
);

const flight = pose(start, 65);
const flightPerformance = {
  combatSpeed: 80,
  accelerationMetersPerSecond2: 30,
  turnRateRadiansPerSecond: 0.6,
};
let active = 1;
let completed = false;
let minimumIntermediateSpeed = Infinity;
for (let frame = 0; frame < 1000; frame++) {
  const result = advanceAutopilotRoute(
    flight,
    curved,
    active,
    80,
    0.08,
    true,
    true,
    1,
    undefined,
    flightPerformance
  );
  active = result.nextIndex;
  if (active > 1 && active < curved.length - 1) {
    minimumIntermediateSpeed = Math.min(
      minimumIntermediateSpeed,
      Math.hypot(flight.velocity.x, flight.velocity.y)
    );
  }
  if (result.completed) {
    completed = true;
    break;
  }
}
assert(completed, 'rounded route arrives using real acceleration-limited flight');
assert(minimumIntermediateSpeed > 5, 'wide curved traversal does not stop at each sample');

const stationary = pose(start);
const obstacle = { id: 'opening-rock', position: { x: 180, y: 100 }, radius: 15 };
const before = JSON.stringify(stationary);
const forecast = physics.previewFlightContact(stationary, [obstacle], 25, 100, (trial, dt) => {
  physics.applySteeredShipThrust(trial, {
    headingError: 0,
    referenceSpeed: 100,
    targetSpeed: 100,
    acceleration: 30,
    deltaSeconds: dt,
  });
});
assert.equal(
  forecast?.obstacle.id,
  obstacle.id,
  'forecast sees acceleration from a standing start'
);
assert(forecast.timeSeconds > 0 && forecast.timeSeconds <= 2.4);
assert.equal(JSON.stringify(stationary), before, 'forecast may not change the live pose');
const fighter = {
  ...stationary,
  setup: { id: 'test-patrol', shipId: 'patrol-60m-variant-01', combatSpeed: 100 },
  subsystems: { engine: 100, tractor: 0 },
  tactic: 'fight',
};
const arena = {
  width: 1200,
  height: 1000,
  useFieldBounds: true,
  obstacles: [obstacle],
  asteroids: [{ ...obstacle, velocity: { x: 0, y: 0 }, routeBlocking: true }],
};
const order = {
  heading: { x: 1, y: 0 },
  speedFactor: 1,
  baseSpeed: 100,
  acceleration: 30,
  turnRate: 0.6,
  tractorLocked: false,
};
assert(combatForecastSpeed(fighter, arena, order) < 1, 'opening combat contact triggers braking');
assert.equal(combatForecastSpeed({ ...fighter, ramApproach: {} }, arena, order), 1);

const crossing = {
  id: 'moving-crossing',
  position: { x: 160, y: 20 },
  radius: 10,
  velocity: { x: 0, y: 80 },
};
assert(
  physics.flightStepContactsObstacle(start, { x: 220, y: 100 }, crossing, 10, 0, 2),
  'swept forecast detects a rock crossing between sampled endpoints'
);
assert(
  !physics.flightStepContactsObstacle(
    start,
    { x: 80, y: 100 },
    { id: 'near-rock', position: { x: 110, y: 100 }, radius: 15 },
    10,
    0,
    1
  ),
  'a separating ship is not trapped by its current clearance overlap'
);

const cruising = pose(start, 80);
const points = { engines: [{ id: 'main' }], maneuverThrusters: [], pivot: { x: 0, y: 0 } };
const presentation = new ThrusterPresentation();
for (let frame = 0; frame < 120; frame++) {
  physics.applySteeredShipThrust(cruising, {
    headingError: 0,
    referenceSpeed: 80,
    targetSpeed: 80,
    acceleration: 30,
    deltaSeconds: 0.08,
  });
  assert.equal(cruising.longitudinalThrust, 0, 'cruise changes presentation, not acceleration');
  assert.equal(cruising.cruiseThrust, true);
  assert(mainEngineThrust(presentation.update(points, cruising, frame * 0.08)) >= 0.4);
}
physics.brakeShip(cruising, 0.08, flightPerformance);
assert.equal(cruising.cruiseThrust, undefined);
assert.equal(mainEngineThrust(presentation.update(points, cruising, 9.6)), 0);
physics.advanceUnpoweredShip(cruising, 0.08, undefined, {
  engineAvailable: false,
  powerAvailable: false,
});
assert.equal(cruising.cruiseThrust, undefined);

const { traceRouteFlight, planPointRouteWithPreview, previewAutopilotContact } = load(
  'src/systems/local-space/local-space-route-preview.ts'
);
const previewOptions = {
  start,
  target: goal,
  asteroids: [],
  width: 1000,
  height: 1000,
  clearance: 50,
  minimumClearance: 25,
  entryMotion: motion,
};
const trace = traceRouteFlight(previewOptions, curved);
assert(trace.completed, 'the full route preview reaches the destination');
assert(trace.samples.length > 10);
assert(trace.samples.at(-1).seconds > 2.4);
assert(Math.hypot(trace.samples.at(-1).velocity.x, trace.samples.at(-1).velocity.y) < 0.11);
const { planPointRoute } = load('src/systems/local-space/local-space-navigation.ts');
const curvedEntry = planPointRoute({ ...previewOptions, previewEntryLead: true });
assert(curvedEntry.route.length > 2, 'moderate live drift has a curved entry candidate');
const retarget = planPointRouteWithPreview(previewOptions);
assert(!retarget.compromised);
const chosenTrace = traceRouteFlight(previewOptions, retarget.route);
const entryTrace = traceRouteFlight(previewOptions, curvedEntry.route);
assert(chosenTrace.completed);
assert(retarget.flightPreview?.completed, 'the selected route transports its verified trace');
const { rememberRouteFlight, remainingFlightPreview } = load('src/core/route-flight-preview.ts');
rememberRouteFlight(retarget.route, retarget.flightPreview);
const firstSample = retarget.flightPreview.samples[0];
const displayed = remainingFlightPreview(
  retarget.route,
  firstSample.position,
  firstSample.routeIndex
);
assert(displayed.length > retarget.route.length, 'display uses actual flight samples');
assert.equal(remainingFlightPreview([...retarget.route], firstSample.position), undefined);
assert.equal(remainingFlightPreview(retarget.route, { x: 9000, y: 9000 }), undefined);
assert.equal(remainingFlightPreview(retarget.route, firstSample.position), undefined);
if (entryTrace.completed) {
  assert(chosenTrace.samples.at(-1).seconds <= entryTrace.samples.at(-1).seconds);
}
const collisionTrace = traceRouteFlight(
  {
    ...previewOptions,
    target: { x: 500, y: 100 },
    asteroids: [{ ...obstacle, routeBlocking: true }],
  },
  [start, { x: 500, y: 100 }]
);
assert.equal(collisionTrace.contactId, obstacle.id);
assert(!collisionTrace.completed);
const reverseOptions = {
  ...previewOptions,
  start: { x: 500, y: 500 },
  target: { x: 100, y: 500 },
};
const reversePlan = planPointRouteWithPreview(reverseOptions);
const reverseTrace = traceRouteFlight(reverseOptions, reversePlan.route);
assert(reverseTrace.completed, 'a moving reversal selects a traversable departure');
const normalReverse = traceRouteFlight(reverseOptions, planPointRoute(reverseOptions).route);
if (normalReverse.completed) {
  assert(reverseTrace.samples.at(-1).seconds <= normalReverse.samples.at(-1).seconds);
}
const longOptions = { ...previewOptions, width: 15000, target: { x: 14000, y: 100 } };
const longPlan = planPointRouteWithPreview(longOptions);
assert(longPlan.route.length >= 2);
assert(!longPlan.compromised, 'an unfinished but contact-free forecast is not a collision');
const departing = pose(start);
const departureBefore = JSON.stringify(departing);
assert.equal(
  previewAutopilotContact(departing, [start, { x: 500, y: 100 }], 1, [obstacle], 25, 100, {
    ...flightPerformance,
    combatSpeed: 100,
  })?.obstacle.id,
  obstacle.id
);
assert.equal(
  JSON.stringify(departing),
  departureBefore,
  'NPC departure forecast cannot mutate pose'
);

for (const shortTarget of [
  { x: 100, y: 140 },
  { x: 120, y: 135 },
]) {
  const shortOptions = {
    ...previewOptions,
    target: shortTarget,
    entryMotion: geometry.routeMotionInputs(pose(start), 30, 0.4, 80).entryMotion,
  };
  const shortTrace = traceRouteFlight(shortOptions, [start, shortTarget]);
  assert(shortTrace.completed, 'short RCS arrival reaches the destination');
  assert(shortTrace.samples.every((entry) => Math.abs(entry.headingRadians) < 0.01));
  assert(
    shortTrace.samples.some((entry) => Math.abs(entry.velocity.y) > 5),
    'short direct order can use sustained lateral or diagonal translation'
  );
}

console.log('PASS inertial fillets, continuous cruise presentation and opening contact prediction');
