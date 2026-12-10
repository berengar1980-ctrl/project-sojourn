'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../tests/ts-module-loader.cjs');

const root = path.resolve(process.argv[2] ?? path.join(__dirname, '..'));
const duration = Number(process.env.SOJOURN_NAV_AUDIT_SECONDS ?? 600);
const orderSeconds = Number(process.env.SOJOURN_NAV_ORDER_SECONDS ?? 20);
const seeds = (process.env.SOJOURN_NAV_AUDIT_SEEDS ?? '868725394').split(',').map(Number);
assert(Number.isFinite(duration) && duration > 0 && duration <= 600);
assert(seeds.every(Number.isSafeInteger));
assert(Number.isFinite(orderSeconds) && orderSeconds >= 1 && orderSeconds <= duration);
const load = (file, replacements) => loadStandaloneTypeScriptModule(root, file, replacements);
const { generateMiningSpace } = load('src/systems/local-space/local-space-generator.ts');
const { planPointRoute } = load('src/systems/local-space/local-space-navigation.ts');
const previewModule = 'src/systems/local-space/local-space-route-preview.ts';
const planOrder = fs.existsSync(path.join(root, previewModule))
  ? load(previewModule).planPointRouteWithPreview
  : planPointRoute;
const { playerVariantShips } = load('src/data/ships/player-variant-ships.ts');
const { resolveShipCombatMovementStats, shipHullMaxHp, shipShieldMaxHp } = load(
  'src/systems/ships/ship-stats.ts'
);
const { createXorshiftRandom } = load('src/core/seeded-random.ts');
const { LOCAL_PHYSICS_STEP_SECONDS: dt } = load('src/core/simulation-step.ts');
const { advanceAutopilotRoute } = load('src/systems/local-space/local-space-autopilot.ts');
const contactModule = 'src/systems/local-space/local-space-wreck-contacts.ts';
const original = load(contactModule);
const { distance, pointToSegmentDistanceSquared } = load('src/core/field-geometry.ts');
const { performance } = require('node:perf_hooks');

// Diagnostics run only after an empty order; never feed counterfactual plans into the service.
function obstacleMargin(point, rocks, clearance) {
  return rocks.reduce((minimum, rock) => {
    const gap = distance(point, rock.position) - (rock.collisionRadius ?? rock.radius) - clearance;
    return Math.min(minimum, gap);
  }, Infinity);
}

function diagnoseEmptyOrder(options) {
  const rocks = options.asteroids.filter((rock) => rock.routeBlocking);
  const minimum = options.minimumClearance ?? options.clearance;
  const startMargin = obstacleMargin(options.start, rocks, minimum);
  const targetMargin = obstacleMargin(options.target, rocks, minimum);
  const present = { ...options, predictionSeconds: 0 };
  const stationary = rocks.filter((rock) => {
    const velocity = rock.velocity ?? rock.physics?.velocity;
    return Math.hypot(velocity?.x ?? 0, velocity?.y ?? 0) < 1;
  });
  const presentRoute = planPointRoute(present).route.length >= 2;
  const minimumRoute = planPointRoute({ ...present, clearance: minimum }).route.length >= 2;
  const stationaryRoute =
    planPointRoute({ ...present, asteroids: stationary, clearance: minimum }).route.length >= 2;
  const geometryRoute =
    planPointRoute({ ...present, entryMotion: undefined, clearance: minimum }).route.length >= 2;
  let reason = 'disconnected-or-search';
  if (targetMargin < 0) reason = 'target-overlap';
  else if (presentRoute) reason = 'forecast';
  else if (minimumRoute) reason = 'nominal-margin';
  else if (geometryRoute) reason = 'entry-motion';
  else if (stationaryRoute) reason = 'moving-body';
  else if (startMargin < 0) reason = 'departure-overlap';
  return {
    reason,
    startMargin,
    targetMargin,
    clearance: options.clearance,
    minimum,
    predictionSeconds: options.predictionSeconds ?? 0,
    presentRoute,
    minimumRoute,
    stationaryRoute,
    geometryRoute,
  };
}

function clearGoals(instance) {
  const rocks = instance.asteroids.filter((rock) => rock.routeBlocking);
  const candidates = [[], []];
  for (let y = 180; y < instance.height - 180; y += 180) {
    for (let x = 180; x < instance.width - 180; x += 180) {
      const point = { x, y };
      const occupied = rocks.some(
        (rock) => distance(rock.position, point) < (rock.collisionRadius ?? rock.radius) + 130
      );
      if (occupied) continue;
      if (x < instance.width * 0.4) candidates[0].push(point);
      if (x > instance.width * 0.6) candidates[1].push(point);
    }
  }
  assert(
    candidates.every((side) => side.length),
    'audit needs clear points on both sides'
  );
  const random = createXorshiftRandom(instance.seed ^ 0x7d1e);
  return Array.from({ length: Math.ceil(duration / orderSeconds) }, (_, index) => {
    const side = candidates[index % 2];
    return side[Math.floor(random() * side.length)];
  });
}

function createMeasuredService(instance, hull, stats, metrics) {
  const wrapped = {
    ...original,
    applyFieldShipContacts(
      systems,
      ship,
      velocity,
      rocks,
      additional,
      shield,
      length,
      contact,
      solid
    ) {
      const measured = {
        snapshot: () => systems.snapshot(),
        applyCollision(impact, pose) {
          const before = systems.snapshot();
          const hp = before.shield.currentHp + before.hull.currentHp;
          systems.applyCollision(impact, pose);
          const after = systems.snapshot();
          metrics.damage += hp - after.shield.currentHp - after.hull.currentHp;
          metrics.impacts++;
        },
      };
      original.applyFieldShipContacts(
        measured,
        ship,
        velocity,
        rocks,
        additional,
        shield,
        length,
        contact,
        () => {
          metrics.solidContactEvents++;
          metrics.contactThisTick = true;
          solid?.();
        }
      );
    },
  };
  const { createLocalSpaceService } = load('src/systems/local-space/local-space-service.ts', {
    [contactModule]: wrapped,
  });
  return createLocalSpaceService({
    instance,
    approachSpeed: stats.combatSpeed,
    flightPerformance: stats,
    nominalLengthMeters: hull.nominalLengthMeters,
    hardpoints: hull.sprite.hardpoints,
    mining: { enabled: false, cycleSeconds: 1 },
    hazardCrew: { piloting: 50, sensors: 50 },
    avoidanceRandom: createXorshiftRandom(instance.seed ^ 0x3a11),
    onNavigationNotice(message) {
      if (message.includes('RISIKOFLUG')) metrics.riskCourses++;
    },
    systems: {
      shieldMaxHp: shipShieldMaxHp(hull),
      shieldModifier: hull.sprite.hardpoints.shield.modifier,
      hullMaxHp: shipHullMaxHp(hull),
      scanAvailable: true,
      sensorModifier: 1,
      sensorCrewSkill: 50,
      reactorOutput: 0,
      reactorContinuousUsed: 0,
    },
  });
}

function routeDeviation(position, route) {
  if (route.length < 2) return undefined;
  let best = Infinity;
  for (let index = 1; index < route.length; index++) {
    best = Math.min(best, pointToSegmentDistanceSquared(position, route[index - 1], route[index]));
  }
  return best;
}

// Count actual sustained translation while holding the bow, not RCS flicker or ordinary turning.
function lateralKind(ship) {
  const sin = Math.sin(ship.headingRadians);
  const cos = Math.cos(ship.headingRadians);
  const forward = Math.abs(ship.velocity.x * cos + ship.velocity.y * sin);
  const lateral = Math.abs(-ship.velocity.x * sin + ship.velocity.y * cos);
  if (lateral < 5 || Math.abs(ship.turnRateRadiansPerSecond) > 0.05) return null;
  if (forward <= lateral * 0.18) return 'sideways';
  if (forward <= lateral * 0.65) return 'diagonal';
  return null;
}

function recordLateral(snapshot, ship, state, metrics) {
  const currentKind = snapshot.navigationTarget ? lateralKind(ship) : null;
  if (currentKind !== state.kind) {
    state.kind = currentKind;
    state.seconds = 0;
  }
  if (!state.kind) return;
  state.seconds += dt;
  metrics.lateralSeconds += dt;
  if (state.seconds >= 0.4 && state.seconds - dt < 0.4) {
    if (state.kind === 'sideways') metrics.sidewaysEpisodes++;
    else metrics.diagonalEpisodes++;
  }
}

function simulate(hull, seed) {
  const instance = generateMiningSpace('navigation-audit', seed);
  const goals = clearGoals(instance);
  const stats = resolveShipCombatMovementStats(hull, undefined, 50);
  const metrics = {
    orders: 0,
    movingRetargets: 0,
    emptyPlans: 0,
    emptyReasons: {},
    planningMilliseconds: 0,
    maximumPlanningMilliseconds: 0,
    compromisedPlans: 0,
    arrivals: 0,
    riskCourses: 0,
    impacts: 0,
    damage: 0,
    solidContactEvents: 0,
    solidContactEpisodes: 0,
    contactThisTick: false,
    sidewaysEpisodes: 0,
    diagonalEpisodes: 0,
    lateralSeconds: 0,
    movingSeconds: 0,
    elapsedSeconds: 0,
  };
  const service = createMeasuredService(instance, hull, stats, metrics);
  let snapshot = service.getSnapshot();
  let activeGoal;
  let goalIndex = 0;
  let wasContact = false;
  const lateralState = { kind: null, seconds: 0 };
  let deviationSum = 0;
  let deviationSamples = 0;
  const orderFrames = Math.round(orderSeconds / dt);

  for (let frame = 0; frame < Math.round(duration / dt); frame++) {
    const ship = instance.ship;
    if (frame % orderFrames === 0) {
      activeGoal = goals[goalIndex++];
      metrics.orders++;
      if (Math.hypot(ship.velocity.x, ship.velocity.y) > 5) metrics.movingRetargets++;
      const options = service.getPointRouteOptions(activeGoal);
      const started = performance.now();
      const plan = planOrder(options);
      const elapsed = performance.now() - started;
      metrics.planningMilliseconds += elapsed;
      metrics.maximumPlanningMilliseconds = Math.max(metrics.maximumPlanningMilliseconds, elapsed);
      if (plan.compromised) metrics.compromisedPlans++;
      if (plan.route.length < 2) {
        metrics.emptyPlans++;
        const diagnostic = diagnoseEmptyOrder(options);
        metrics.emptyReasons[diagnostic.reason] = (metrics.emptyReasons[diagnostic.reason] ?? 0) + 1;
        console.log(
          'EMPTY ROUTE DIAGNOSTIC ' +
            JSON.stringify({
              ship: hull.id,
              seed,
              orderSeconds,
              order: metrics.orders,
              start: { ...options.start },
              target: { ...options.target },
              velocity: { ...ship.velocity },
              heading: ship.headingRadians,
              ...diagnostic,
            })
        );
      }
      service.startNavigation(activeGoal, plan.route);
    }
    const before = service.getSnapshot();
    metrics.contactThisTick = false;
    snapshot = service.tick(dt);
    metrics.elapsedSeconds += dt;
    assert(Number.isFinite(ship.position.x) && Number.isFinite(ship.position.y));
    assert(Number.isFinite(ship.velocity.x) && Number.isFinite(ship.velocity.y));

    if (metrics.contactThisTick && !wasContact) metrics.solidContactEpisodes++;
    wasContact = metrics.contactThisTick;
    const arrived = before.navigationTarget && !snapshot.navigationTarget;
    if (arrived && distance(ship.position, activeGoal) <= 2) metrics.arrivals++;
    if (Math.hypot(ship.velocity.x, ship.velocity.y) > 5) metrics.movingSeconds += dt;

    recordLateral(snapshot, ship, lateralState, metrics);

    // Same nearest-segment metric for the historical base and the candidate.
    const squared = routeDeviation(ship.position, snapshot.navigationRoute);
    if (squared !== undefined) {
      deviationSum += squared;
      deviationSamples++;
    }
    if (snapshot.hull.currentHp <= 0) break;
  }
  delete metrics.contactThisTick;
  return {
    ship: hull.id,
    seed,
    orderSeconds,
    ...metrics,
    elapsedSeconds: Math.round(metrics.elapsedSeconds * 10) / 10,
    damage: Math.round(metrics.damage * 100) / 100,
    lateralSeconds: Math.round(metrics.lateralSeconds * 10) / 10,
    movingSeconds: Math.round(metrics.movingSeconds * 10) / 10,
    routeDeviationRmsMeters: deviationSamples ? Math.sqrt(deviationSum / deviationSamples) : null,
    hullRemaining: snapshot.hull.currentHp,
    shieldRemaining: snapshot.shield.currentHp,
  };
}

for (const seed of seeds) {
  for (const role of ['patrol', 'mining', 'salvage', 'freighter']) {
    const hull = playerVariantShips.find((ship) => ship.role === role);
    assert(hull, 'missing hull for ' + role);
    console.log('NAVIGATION AUDIT ' + JSON.stringify(simulate(hull, seed)));
  }
}

/** Measure short maneuver opportunities separately from the long cross-field orders. */
function auditShortRcs(hull) {
  const stats = resolveShipCombatMovementStats(hull, undefined, 50);
  for (const offset of [
    { x: 0, y: 40 },
    { x: 20, y: 35 },
  ]) {
    const start = { x: 500, y: 500 };
    const target = { x: start.x + offset.x, y: start.y + offset.y };
    const ship = {
      position: { ...start },
      velocity: { x: 0, y: 0 },
      headingRadians: 0,
      speed: 0,
    };
    let index = 1;
    let lateralSeconds = 0;
    let completed = false;
    let elapsed = 0;
    let maxYaw = 0;
    for (let frame = 0; frame < 20 / dt; frame++) {
      const result = advanceAutopilotRoute(
        ship,
        [start, target],
        index,
        stats.combatSpeed,
        dt,
        true,
        true,
        1,
        undefined,
        stats
      );
      index = result.nextIndex;
      elapsed += dt;
      if (lateralKind(ship)) lateralSeconds += dt;
      maxYaw = Math.max(maxYaw, Math.abs(ship.headingRadians));
      if (result.completed) {
        completed = true;
        break;
      }
    }
    console.log(
      'RCS AUDIT ' +
        JSON.stringify({
          ship: hull.id,
          offset,
          completed,
          seconds: Math.round(elapsed * 100) / 100,
          lateralSeconds: Math.round(lateralSeconds * 100) / 100,
          maxYaw,
        })
    );
  }
}
for (const role of ['patrol', 'mining', 'salvage', 'freighter']) {
  auditShortRcs(playerVariantShips.find((ship) => ship.role === role));
}
