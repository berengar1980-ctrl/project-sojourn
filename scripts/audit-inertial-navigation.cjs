'use strict';

const path = require('node:path');
const { performance: clock } = require('node:perf_hooks');
const { loadStandaloneTypeScriptModule } = require('../tests/ts-module-loader.cjs');
const root = path.resolve(__dirname, '..');
const { InertialNavigationRuntime } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/navigation/inertial-navigation-runtime.ts'
);
const { flightStepContactsObstacle } = loadStandaloneTypeScriptModule(
  root,
  'src/core/ship-flight-physics.ts'
);
const { playerVariantShips } = loadStandaloneTypeScriptModule(
  root,
  'src/data/ships/player-variant-ships.ts'
);
const { resolveShipCombatMovementStats } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/ships/ship-stats.ts'
);
const { InertialPlanningBudget, MAX_INERTIAL_FLEET_SHIPS } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/navigation/inertial-planning-budget.ts'
);
const dt = 0.05;
const profiles = [
  {
    id: 'light',
    combatSpeed: 120,
    accelerationMetersPerSecond2: 40,
    turnRateRadiansPerSecond: 1.2,
  },
  {
    id: 'medium',
    combatSpeed: 100,
    accelerationMetersPerSecond2: 30,
    turnRateRadiansPerSecond: 0.8,
  },
  { id: 'heavy', combatSpeed: 75, accelerationMetersPerSecond2: 15, turnRateRadiansPerSecond: 0.4 },
  ...playerVariantShips
    .filter((ship) => ship.id.endsWith('-01'))
    .map((ship) => ({ id: ship.id, ...resolveShipCombatMovementStats(ship) })),
];
const rock = (id, x, y, radius, vx = 0, vy = 0) => ({
  id,
  position: { x, y },
  radius,
  velocity: { x: vx, y: vy },
});
const scenarios = [
  { id: 'open', target: { x: 800, y: 400 }, obstacles: [] },
  { id: 'single', target: { x: 800, y: 400 }, obstacles: [rock('a', 450, 400, 70)] },
  {
    id: 'slalom',
    target: { x: 1000, y: 400 },
    obstacles: [rock('a', 350, 370, 75), rock('b', 560, 470, 80), rock('c', 800, 330, 75)],
  },
  {
    id: 'crossing',
    target: { x: 800, y: 400 },
    obstacles: [rock('a', 430, 180, 55, 0, 40)],
  },
  { id: 'sideways', target: { x: 100, y: 460 }, obstacles: [] },
  { id: 'diagonal', target: { x: 150, y: 450 }, obstacles: [] },
  { id: 'reverse', target: { x: 40, y: 400 }, obstacles: [] },
  {
    id: 'dense',
    target: { x: 1100, y: 400 },
    obstacles: [
      rock('a', 280, 340, 70),
      rock('b', 430, 490, 85),
      rock('c', 580, 350, 70),
      rock('d', 740, 480, 80),
      rock('e', 900, 340, 65),
      rock('f', 500, 140, 70),
      rock('g', 820, 650, 90),
    ],
  },
  { id: 'blocked', target: { x: 600, y: 400 }, obstacles: [rock('a', 600, 400, 80)] },
];
const rounded = (n) => Math.round(n * 1000) / 1000;

function run(profile, scenario) {
  const ship = {
    position: { x: 100, y: 400 },
    velocity: { x: 0, y: 0 },
    headingRadians: 0,
    turnRateRadiansPerSecond: 0,
    angularThrust: 0,
    lateralThrust: 0,
    longitudinalThrust: 0,
  };
  const runtime = new InertialNavigationRuntime();
  const obstacles = structuredClone(scenario.obstacles);
  const input = {
    ship,
    target: scenario.target,
    performance: profile,
    obstacles,
    clearance: 20,
    adaptiveSearch: true,
    bounds: { left: 0, top: 0, right: 1200, bottom: 800 },
  };
  let elapsed = 0;
  let arrived = false;
  let contactFrames = 0;
  let lateralSeconds = 0;
  let brakingSeconds = 0;
  let peakSpeed = 0;
  let distanceFlown = 0;
  let totalMs = 0;
  let maxMs = 0;
  let steps = 0;
  let stallSeconds = 0;
  let longestStallSeconds = 0;
  const commands = {};
  for (let frame = 0; frame < 1800; frame++) {
    const before = { ...ship.position };
    const start = clock.now();
    runtime.advance(input, dt);
    const kind = runtime.diagnostics().kind;
    commands[kind] = (commands[kind] ?? 0) + 1;
    const ms = clock.now() - start;
    totalMs += ms;
    maxMs = Math.max(maxMs, ms);
    steps++;
    elapsed += dt;
    if (
      obstacles.some((body) =>
        flightStepContactsObstacle(before, ship.position, body, input.clearance, 0, dt)
      )
    ) {
      contactFrames++;
    }
    for (const body of obstacles) {
      body.position.x += body.velocity.x * dt;
      body.position.y += body.velocity.y * dt;
    }
    const speed = Math.hypot(ship.velocity.x, ship.velocity.y);
    const gap = Math.hypot(ship.position.x - input.target.x, ship.position.y - input.target.y);
    distanceFlown += Math.hypot(ship.position.x - before.x, ship.position.y - before.y);
    peakSpeed = Math.max(peakSpeed, speed);
    if (Math.abs(ship.lateralThrust) > 0.1) lateralSeconds += dt;
    if (ship.longitudinalThrust < -0.1) brakingSeconds += dt;
    stallSeconds = speed < 1 && gap > 2 ? stallSeconds + dt : 0;
    longestStallSeconds = Math.max(longestStallSeconds, stallSeconds);
    if (gap <= 0.5 && speed <= 0.1) {
      arrived = true;
      break;
    }
  }
  return {
    profile: profile.id,
    scenario: scenario.id,
    arrived,
    seconds: rounded(elapsed),
    finalGap: rounded(
      Math.hypot(ship.position.x - input.target.x, ship.position.y - input.target.y)
    ),
    finalSpeed: rounded(Math.hypot(ship.velocity.x, ship.velocity.y)),
    contactFrames,
    ...runtime.diagnostics(),
    commands,
    peakSpeed: rounded(peakSpeed),
    distanceFlown: rounded(distanceFlown),
    lateralSeconds: rounded(lateralSeconds),
    brakingSeconds: rounded(brakingSeconds),
    longestStallSeconds: rounded(longestStallSeconds),
    meanTickMs: rounded(totalMs / steps),
    maxTickMs: rounded(maxMs),
  };
}

const results = profiles.flatMap((profile) => scenarios.map((scenario) => run(profile, scenario)));
console.log(JSON.stringify(results, null, 2));
console.log(
  'INERTIAL AUDIT ' +
    JSON.stringify({
      cases: results.length,
      arrived: results.filter((r) => r.arrived).length,
      unexpectedContacts: results.filter((r) => r.contactFrames > 0).length,
      unresolved: results.filter((r) => !r.arrived && r.scenario !== 'blocked').length,
    })
);

// Independent concurrent command clocks; this is a CPU stress test, not fleet combat.
function concurrent(count) {
  const budget = new InertialPlanningBudget(3);
  const fleet = Array.from({ length: count }, (_, index) => ({
    runtime: new InertialNavigationRuntime(((index % 10) / 10) * 0.15),
    input: {
      ship: {
        position: { x: 100, y: 100 + index * 10 },
        velocity: { x: 0, y: 0 },
        headingRadians: 0,
        turnRateRadiansPerSecond: 0,
        angularThrust: 0,
        lateralThrust: 0,
        longitudinalThrust: 0,
      },
      target: { x: 1000, y: 100 + index * 10 },
      performance: profiles[index % profiles.length],
      obstacles: [],
      clearance: 20,
      adaptiveSearch: true,
    },
  }));
  const samples = [];
  for (let frame = 0; frame < 200; frame++) {
    const start = clock.now();
    budget.beginTick();
    for (let offset = 0; offset < count; offset++) {
      const actor = fleet[(frame + offset) % count];
      actor.runtime.advance(actor.input, dt, budget);
    }
    samples.push(clock.now() - start);
  }
  samples.sort((a, b) => a - b);
  return {
    count,
    meanMs: rounded(samples.reduce((sum, ms) => sum + ms, 0) / samples.length),
    p95Ms: rounded(samples[Math.floor(samples.length * 0.95)]),
    maxMs: rounded(samples.at(-1)),
  };
}
console.log(
  'INERTIAL CONCURRENT ' + JSON.stringify([2, 5, 10, MAX_INERTIAL_FLEET_SHIPS].map(concurrent))
);
