'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const { advanceNpcCombatMovement, createNpcCombatMovementState } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/npcs/npc-sector-combat-movement.ts'
);
const { npcOperationalSpeed } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/npcs/npc-upgrade-service.ts'
);
const { performCombatThrust } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-movement.ts'
);

const dt = 0.08;
const turnRateRadiansPerSecond = 1.15;
const arena = { width: 100_000, height: 100_000, useFieldBounds: true };

function createNpc(mode, headingRadians, velocity) {
  const npc = {
    id: 'campaign-npc',
    name: 'campaign-npc',
    job: 'patrol',
    shipId: 'patrol-60m-variant-01',
    hullHp: 100,
    hullMaxHp: 100,
    fuel: 10_000,
    fuelUse: 1,
    installedComponents: {},
  };
  const speed = npcOperationalSpeed(npc);
  npc.combatMovement = createNpcCombatMovementState(
    mode,
    'player',
    'target',
    { x: 10_000, y: 10_000 },
    velocity,
    headingRadians
  );
  return { npc, speed };
}

function createCombatant(id, speed, acceleration, headingRadians, velocity) {
  return {
    id,
    name: id,
    position: { x: 10_000, y: 10_000 },
    velocity: { ...velocity },
    headingRadians,
    turnRateRadiansPerSecond: 0,
    angularThrust: 0,
    lateralThrust: 0,
    longitudinalThrust: 0,
    boostActive: false,
    shieldHp: 100,
    hullHp: 100,
    subsystems: { engine: 100, tractor: 0 },
    setup: {
      id: 'campaign-parity-hull',
      combatSpeed: speed,
      accelerationMetersPerSecond2: acceleration,
      turnRateRadiansPerSecond,
      tractorRangeMeters: 0,
      weapons: [],
      weaponMounts: [],
    },
  };
}

function assertPoseParity(actual, expected, label) {
  for (const axis of ['x', 'y']) {
    assert.ok(
      Math.abs(actual.position[axis] - expected.position[axis]) < 1e-8,
      `${label} position.${axis}`
    );
    assert.ok(
      Math.abs(actual.velocity[axis] - expected.velocity[axis]) < 1e-8,
      `${label} velocity.${axis}`
    );
  }
  assert.ok(Math.abs(actual.headingRadians - expected.headingRadians) < 1e-8, `${label} heading`);
  assert.ok(
    Math.abs(actual.turnRateRadiansPerSecond - expected.turnRateRadiansPerSecond) < 1e-8,
    `${label} turn rate`
  );
}

for (const scenario of [
  {
    mode: 'pursue',
    heading: 0,
    velocity: { x: 20, y: 0 },
    direction: { x: 1, y: 0 },
    factor: 1.08,
  },
  {
    mode: 'flee',
    heading: Math.PI,
    velocity: { x: -35, y: 0 },
    direction: { x: -1, y: 0 },
    factor: 1.05,
  },
]) {
  const { npc, speed } = createNpc(scenario.mode, scenario.heading, scenario.velocity);
  const targetSpeed = speed * scenario.factor;
  const acceleration = Math.max(15, speed * 0.85);
  const combatant = createCombatant(
    'comparison',
    targetSpeed,
    acceleration,
    scenario.heading,
    scenario.velocity
  );
  const enemy = {
    position: { x: 20_000, y: 10_000 },
    velocity: { x: 0, y: 0 },
    headingRadians: 0,
    shieldHp: 100,
    hullHp: 100,
    subsystems: { engine: 100, tractor: 0 },
    setup: { tractorRangeMeters: 0 },
  };
  const target = { x: 20_000, y: 10_000 };

  for (let frame = 0; frame < 40; frame += 1) {
    advanceNpcCombatMovement({ width: arena.width, height: arena.height }, npc, target, dt);
    performCombatThrust(combatant, enemy, dt, arena, scenario.direction, 1);
    assertPoseParity(npc.combatMovement, combatant, `${scenario.mode} frame ${frame}`);
  }
}

// A JSON roundtrip reconstructs the actor and drops its transient runtime cache.
for (const mode of ['pursue', 'flee']) {
  const { npc } = createNpc(mode, 0.6, { x: 15, y: 7 });
  const target = { x: 20_000, y: 13_000 };
  for (let frame = 0; frame < 17; frame++) {
    advanceNpcCombatMovement(arena, npc, target, dt);
  }
  assert(npc.combatMovement.navigationCheckpoint?.plan, 'active maneuver is checkpointed');
  const restored = JSON.parse(JSON.stringify(npc));
  for (let frame = 0; frame < 40; frame++) {
    advanceNpcCombatMovement(arena, npc, target, dt);
    advanceNpcCombatMovement(arena, restored, target, dt);
    assertPoseParity(restored.combatMovement, npc.combatMovement, mode + ' restored ' + frame);
    assert.equal(restored.fuel, npc.fuel, 'fuel consumption survives reconstruction');
  }
  npc.combatMovement.mode = mode === 'pursue' ? 'flee' : 'pursue';
  restored.combatMovement.mode = npc.combatMovement.mode;
  advanceNpcCombatMovement(arena, npc, target, dt);
  advanceNpcCombatMovement(arena, restored, target, dt);
  assertPoseParity(restored.combatMovement, npc.combatMovement, 'mode switch after restore');
  assert.equal(restored.combatMovement.navigationMode, restored.combatMovement.mode);
}
console.log('PASS campaign NPC pursuit and escape match the shared PvP flight integrator');

const { moveFieldShip } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/navigation/field-ship-routing.ts'
);

function assertForwardCruise(ship, direction, label) {
  const speed = Math.hypot(ship.velocity.x, ship.velocity.y);
  const alignment =
    (Math.cos(ship.headingRadians) * ship.velocity.x +
      Math.sin(ship.headingRadians) * ship.velocity.y) /
    speed;
  assert(speed > 10, label + ': keeps travelling');
  assert(alignment > 0.7, label + ': turns into the travel direction');
  assert(ship.velocity.x * direction > 10, label + ': proceeds toward the destination');
}

// Enter a travel order already drifting stern-first, as after a turn or collision.
const worker = {
  position: { x: 1000, y: 1000 },
  velocity: { x: 45, y: 0 },
  headingRadians: Math.PI,
  turnRateRadiansPerSecond: 0,
  angularThrust: 0,
  lateralThrust: 0,
  longitudinalThrust: 0,
  get speed() {
    return Math.hypot(this.velocity.x, this.velocity.y);
  },
};
const destination = { x: 4000, y: 1000 };
for (let frame = 0; frame < 80; frame++) {
  moveFieldShip(worker, destination, 100, 0.1, [], 30);
}
assertForwardCruise(worker, 1, 'civilian field route');

for (const mode of ['pursue', 'flee']) {
  const direction = mode === 'pursue' ? 1 : -1;
  const { npc } = createNpc(mode, direction > 0 ? Math.PI : 0, {
    x: direction * 45,
    y: 0,
  });
  const target = { x: 20_000, y: 10_000 };
  for (let frame = 0; frame < 80; frame++) {
    advanceNpcCombatMovement(arena, npc, target, 0.1);
  }
  assertForwardCruise(npc.combatMovement, direction, mode);
}
console.log('PASS field travel, NPC pursuit and escape recover from stern-first drift');
