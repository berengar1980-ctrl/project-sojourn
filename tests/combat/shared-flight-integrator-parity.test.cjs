'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const { applyInertialThrust } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-inertial-thrust.ts'
);
const { performCombatThrust } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-movement.ts'
);
const { advanceAutopilotRoute } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/local-space/local-space-autopilot.ts'
);

const flightPerformance = {
  combatSpeed: 120,
  accelerationMetersPerSecond2: 30,
  turnRateRadiansPerSecond: 0.6,
};
const dt = 0.08;

function createCombatant(headingRadians, velocity) {
  return {
    id: 'combatant',
    name: 'combatant',
    position: { x: 10_000, y: 10_000 },
    velocity: { ...velocity },
    headingRadians,
    turnRateRadiansPerSecond: 0,
    angularThrust: 0,
    lateralThrust: 0,
    longitudinalThrust: 0,
    boostActive: false,
    boostRampSeconds: 0,
    shieldHp: 100,
    hullHp: 100,
    subsystems: { engine: 100, tractor: 0 },
    setup: {
      id: 'parity-hull',
      combatSpeed: flightPerformance.combatSpeed,
      accelerationMetersPerSecond2: flightPerformance.accelerationMetersPerSecond2,
      turnRateRadiansPerSecond: flightPerformance.turnRateRadiansPerSecond,
      tractorRangeMeters: 0,
      weapons: [],
      weaponMounts: [],
    },
  };
}

function createLocalShip(headingRadians, velocity) {
  return {
    position: { x: 10_000, y: 10_000 },
    velocity: { ...velocity },
    headingRadians,
    turnRateRadiansPerSecond: 0,
    angularThrust: 0,
    lateralThrust: 0,
    longitudinalThrust: 0,
    get speed() {
      return Math.hypot(this.velocity.x, this.velocity.y);
    },
  };
}

function assertClose(actual, expected, label) {
  assert.ok(Math.abs(actual - expected) < 1e-5, `${label}: ${actual} != ${expected}`);
}

function compareFlight({
  headingRadians,
  speedFactor,
  initialVelocity,
  steps,
  initialPosition = { x: 10_000, y: 10_000 },
  bounds,
  performance = flightPerformance,
}) {
  const arena = {
    width: bounds?.right ?? 1_000_000_000,
    height: bounds?.bottom ?? 1_000_000_000,
    useFieldBounds: true,
  };
  const combatant = createCombatant(headingRadians, initialVelocity);
  combatant.position = { ...initialPosition };
  Object.assign(combatant.setup, performance);
  const localShip = createLocalShip(headingRadians, initialVelocity);
  localShip.position = { ...initialPosition };
  const route = [
    {
      x: localShip.position.x + Math.cos(headingRadians) * 1_000_000,
      y: localShip.position.y + Math.sin(headingRadians) * 1_000_000,
    },
  ];

  for (let frame = 0; frame < steps; frame += 1) {
    // Compare the same explicit physical command, not two different navigation policies.
    applyInertialThrust(
      combatant,
      0,
      speedFactor,
      performance.combatSpeed,
      performance.accelerationMetersPerSecond2,
      false,
      dt,
      arena
    );
    advanceAutopilotRoute(
      localShip,
      route,
      0,
      performance.combatSpeed * speedFactor,
      dt,
      false,
      false,
      1,
      undefined,
      performance,
      bounds
    );

    for (const axis of ['x', 'y']) {
      assertClose(localShip.position[axis], combatant.position[axis], `position.${axis}`);
      assertClose(localShip.velocity[axis], combatant.velocity[axis], `velocity.${axis}`);
    }
    assertClose(localShip.headingRadians, combatant.headingRadians, 'heading');
    assertClose(localShip.longitudinalThrust, combatant.longitudinalThrust, 'main thrust');
    assertClose(localShip.lateralThrust, combatant.lateralThrust, 'lateral thrust');
    assertClose(
      localShip.turnRateRadiansPerSecond,
      combatant.turnRateRadiansPerSecond,
      'turn rate'
    );
  }
}

compareFlight({
  headingRadians: 0,
  speedFactor: 1,
  initialVelocity: { x: 0, y: 0 },
  steps: 50,
});
compareFlight({
  headingRadians: Math.PI / 2,
  speedFactor: 1,
  initialVelocity: { x: 0, y: 0 },
  steps: 25,
});
compareFlight({
  headingRadians: 0,
  speedFactor: 0.25,
  initialVelocity: { x: 80, y: 0 },
  steps: 35,
});
compareFlight({
  headingRadians: 0,
  speedFactor: 1,
  initialVelocity: { x: 20, y: 0 },
  initialPosition: { x: 999.5, y: 500 },
  bounds: { left: 0, top: 0, right: 1000, bottom: 1000 },
  steps: 5,
});

compareFlight({
  headingRadians: 0,
  speedFactor: 1,
  initialVelocity: { x: 130, y: 0 },
  steps: 20,
});

const rcsShip = createLocalShip(0, { x: 0, y: 0 });
rcsShip.position = { x: 500, y: 500 };
advanceAutopilotRoute(
  rcsShip,
  [{ x: 500, y: 600 }],
  0,
  100,
  dt,
  true,
  false,
  1,
  undefined,
  flightPerformance,
  { left: 0, top: 0, right: 1000, bottom: 1000 }
);
assert(rcsShip.lateralThrust > 0.9, 'RCS indicator must report the active lateral command');
assert(rcsShip.velocity.y > 0, 'RCS command must produce lateral movement');

const reverseShip = createLocalShip(0, { x: 0, y: 0 });
reverseShip.position = { x: 500, y: 500 };
advanceAutopilotRoute(
  reverseShip,
  [{ x: 490, y: 500 }],
  0,
  100,
  dt,
  true,
  true,
  1,
  undefined,
  flightPerformance,
  { left: 0, top: 0, right: 1000, bottom: 1000 }
);
assert(reverseShip.longitudinalThrust < 0, 'reverse correction must command reverse thrust');
assert(reverseShip.velocity.x < 0, 'reverse correction must move toward the close rear waypoint');

const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { getAllShipDefinitions, getShipDefinition } = load('src/systems/ships/ship-registry.ts');
const { resolveShipCombatMovementStats } = load('src/systems/ships/ship-stats.ts');
const { careerMk4Ships } = load('src/data/ships/career-mk4-ships.ts');
const { pirateClassShips } = load('src/data/ships/pirate-class-ships.ts');
const definitions = [
  ...getAllShipDefinitions(),
  ...careerMk4Ships,
  ...pirateClassShips,
  getShipDefinition('24m-security-drone'),
];
for (const definition of definitions) {
  assert(definition);
  const performance = resolveShipCombatMovementStats(definition);
  compareFlight({
    headingRadians: 0,
    speedFactor: 0.75,
    initialVelocity: { x: 18, y: 0 },
    steps: 30,
    performance,
  });
}
// Mining work uses the same production formation controller, not merely
// identical lower-level mathematics.
const { advanceMiningFormation } = load('src/systems/local-space/local-space-mining-formation.ts');
const { holdMinerWorkRange, NPC_MINING_SURFACE_DISTANCE } = load(
  'src/systems/npcs/npc-mining-targets.ts'
);
const { shipShieldGeometry } = load('src/core/ship-contact-geometry.ts');
const minerDefinition = getShipDefinition('miner-80m-variant-01');
const miningPerformance = resolveShipCombatMovementStats(minerDefinition);
const miningBounds = { left: 0, top: 0, right: 20000, bottom: 20000 };
for (const drift of [
  { x: 2, y: 0 },
  { x: -2, y: 0 },
]) {
  const playerMiner = createLocalShip(0, { x: 0, y: 0 });
  const npcMiner = Object.assign(createLocalShip(0, { x: 0, y: 0 }), {
    shipId: minerDefinition.id,
    phase: 'mining',
    targetAsteroidId: 'work-rock',
    scanProgress: 1,
    laserActive: true,
  });
  const rock = {
    id: 'work-rock',
    kind: 'resource',
    radius: 40,
    position: { x: 10000 + 40 + NPC_MINING_SURFACE_DISTANCE, y: 10000 },
    physics: { velocity: drift },
  };
  for (let frame = 0; frame < 60; frame++) {
    rock.position.x += drift.x * dt;
    advanceMiningFormation({
      ship: playerMiner,
      asteroid: rock,
      asteroids: [rock],
      holdOffset: { x: -(40 + NPC_MINING_SURFACE_DISTANCE), y: 0 },
      shieldRadiusX: shipShieldGeometry(minerDefinition).radiusX,
      deltaSeconds: dt,
      performance: miningPerformance,
      bounds: miningBounds,
    });
    holdMinerWorkRange(npcMiner, [rock], dt, miningPerformance, miningBounds);
    for (const axis of ['x', 'y']) {
      assertClose(playerMiner.position[axis], npcMiner.position[axis], 'mining position.' + axis);
      assertClose(playerMiner.velocity[axis], npcMiner.velocity[axis], 'mining velocity.' + axis);
    }
    assertClose(playerMiner.headingRadians, npcMiner.headingRadians, 'mining heading');
    assertClose(playerMiner.longitudinalThrust, npcMiner.longitudinalThrust, 'mining thrust');
  }
  assert(Math.sign(playerMiner.velocity.x) === Math.sign(drift.x), 'follow or back away from ore');
}
// A damaged combat hull and an identical civilian command with the same
// physical authority must drift identically, even with a nonaligned bow.
for (const authority of [
  { powerAvailable: true, engineAvailable: false },
  { powerAvailable: false, engineAvailable: true },
]) {
  const fighter = createCombatant(Math.PI / 2, { x: 4, y: 6 });
  const civilian = createLocalShip(Math.PI / 2, { x: 4, y: 6 });
  fighter.subsystems.engine = authority.engineAvailable ? 100 : 0;
  if (!authority.powerAvailable) fighter.powerFault = 'total';
  const arena = { width: 20000, height: 20000, useFieldBounds: true };
  const course = [{ x: 15000, y: 10000 }];
  for (let frame = 0; frame < 20; frame++) {
    const direction = {
      x: course[0].x - fighter.position.x,
      y: course[0].y - fighter.position.y,
    };
    performCombatThrust(fighter, fighter, dt, arena, direction, 1);
    advanceAutopilotRoute(civilian, course, 0, 120, dt, false, false, 1, undefined, {
      ...flightPerformance,
      authority,
    });
    for (const axis of ['x', 'y']) {
      assertClose(civilian.position[axis], fighter.position[axis], 'disabled position.' + axis);
      assertClose(civilian.velocity[axis], fighter.velocity[axis], 'disabled velocity.' + axis);
    }
    assertClose(civilian.headingRadians, fighter.headingRadians, 'disabled heading');
    if (authority.powerAvailable) {
      assert.equal(fighter.rcsOnly, true);
      assert.equal(civilian.rcsOnly, true);
      continue;
    }
    assertClose(civilian.longitudinalThrust, 0, 'disabled main thrust');
    assertClose(civilian.lateralThrust, 0, 'disabled RCS translation');
  }
}
console.log('PASS PvP and local autopilot share acceleration, turn and braking trajectories');

const { npcCombatant } = load('src/systems/combat/npc-combatant-setup.ts');
const { localNpcFlightPerformance, securityDroneFlightPerformance } = load(
  'src/systems/npcs/npc-local-physical-pose.ts'
);
const { createSectorNpcEconomyStates } = load('src/data/economy/sector-npc-economy.ts');
for (const npc of createSectorNpcEconomyStates()) {
  const combat = npcCombatant(npc);
  if (!combat) continue;
  const local = localNpcFlightPerformance(npc, 100);
  for (const key of ['combatSpeed', 'turnRateRadiansPerSecond', 'accelerationMetersPerSecond2'])
    assertClose(local[key], combat[key], npc.id + ' ' + key);
}
assert(securityDroneFlightPerformance().combatSpeed > 0);

// Supply the same explicit boost/tractor order to both existing flight paths.
const anchor = { kind: 'resource', radius: 50, position: { x: 9700, y: 10000 } };
const maneuver = {
  boostActive: true,
  boostRampSeconds: 1,
  tractorAvailable: true,
  tractorRangeMeters: 500,
  anchors: [anchor],
};
const fighter = createCombatant(0, { x: 0, y: 0 });
const boostedWorker = createLocalShip(0, { x: 0, y: 0 });
fighter.boostActive = true;
fighter.boostRampSeconds = 1;
fighter.subsystems.tractor = 100;
fighter.setup.tractorRangeMeters = 500;
for (let frame = 0; frame < 20; frame++) {
  applyInertialThrust(fighter, 0, 1, 120, 30, false, dt, {
    width: 100000,
    height: 100000,
    useFieldBounds: true,
    asteroids: [anchor],
  });
  advanceAutopilotRoute(
    boostedWorker,
    [{ x: 90000, y: 10000 }],
    0,
    120,
    dt,
    false,
    false,
    1,
    undefined,
    { ...flightPerformance, maneuver }
  );
  for (const axis of ['x', 'y']) {
    assertClose(boostedWorker.position[axis], fighter.position[axis], 'boost position.' + axis);
    assertClose(boostedWorker.velocity[axis], fighter.velocity[axis], 'boost velocity.' + axis);
  }
  assertClose(boostedWorker.longitudinalThrust, fighter.longitudinalThrust, 'boost thrust');
}

const disabled = createLocalShip(0, { x: 0, y: 0 });
const corners = [
  { x: 10100, y: 10000 },
  { x: 10100, y: 10100 },
];
let next = 0;
for (let frame = 0; frame < 3000 && next < 2; frame++) {
  next = advanceAutopilotRoute(disabled, corners, next, 120, 0.05, true, false, 1, undefined, {
    ...flightPerformance,
    authority: { powerAvailable: true, engineAvailable: false },
  }).nextIndex;
}
assert.equal(next, 2);
assert.ok(Math.hypot(disabled.velocity.x, disabled.velocity.y) < 1);
