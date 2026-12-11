'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { createStrategicCombatService } = load('src/systems/combat/strategic-combat-service.ts');

const weapon = {
  id: 'career-test-laser',
  type: 'weapon',
  name: 'Laser',
  tier: 1,
  power: 1,
  cost: 0,
  weapon: {
    family: 'pulse_laser',
    role: 'balanced',
    shieldDamage: 12,
    hullDamage: 10,
    rangeMeters: 900,
    cooldownSeconds: 0.5,
    heat: 1,
    ammoPerShot: 0,
  },
};
const setup = (id) => ({
  id,
  name: id,
  shipId: 'patrol-60m-variant-01',
  shieldHp: 120,
  hullHp: 200,
  weapons: [weapon],
  hitChance: 0.8,
  dodgeChance: 0.1,
  damageMultiplier: 1,
  criticalChance: 0,
  cycleTimeMultiplier: 1,
  aiControlled: true,
  preferredTactic: 'fight',
});
const rockPosition = { x: 150, y: 175 };
const arena = {
  width: 1800,
  height: 1200,
  obstacles: [{ id: 'career-rock', position: rockPosition, radius: 28 }],
  asteroids: [
    {
      id: 'career-rock',
      kind: 'resource',
      routeBlocking: true,
      position: rockPosition,
      velocity: { x: 12, y: -4 },
      angularVelocity: 0.2,
      physics: {
        mass: 7200,
        centerOfMassOffset: { x: 3, y: -2 },
        velocity: { x: 12, y: -4 },
        angularVelocity: 0.2,
        momentOfInertia: 1_440_000,
      },
      radius: 32,
      collisionRadius: 28,
      rotation: 0.4,
    },
  ],
};
const attacker = setup('career-player');
const defender = setup('career-pirate');
const initial = createStrategicCombatService(attacker, defender, 431, arena);
for (let i = 0; i < 30; i += 1) initial.tick(0.08);
initial.getParallelActor('attacker').velocity = { x: -17, y: 23 };
initial.getParallelActor('attacker').turnRateRadiansPerSecond = -0.16;
initial.getParallelActor('attacker').angularThrust = 0.38;
initial.getParallelActor('attacker').lateralThrust = -0.54;
const saved = initial.exportCareerState();
assert(saved.randomCalls >= 0);
assert.equal(saved.runtime.arena.asteroids[0].id, 'career-rock');
assert.equal(saved.runtime.arena.asteroids[0].physics.mass, 7200);
assert.deepEqual(
  { ...saved.runtime.arena.asteroids[0].physics.centerOfMassOffset },
  { x: 3, y: -2 }
);
const restored = createStrategicCombatService(
  attacker,
  defender,
  431,
  arena,
  JSON.parse(JSON.stringify(saved))
);
assert.deepEqual(
  JSON.parse(JSON.stringify(restored.getSnapshot())),
  JSON.parse(JSON.stringify(initial.getSnapshot()))
);
assert.deepEqual(JSON.parse(JSON.stringify(restored.getParallelActor('attacker').velocity)), {
  x: -17,
  y: 23,
});
assert.equal(restored.getParallelActor('attacker').turnRateRadiansPerSecond, -0.16);
assert.equal(restored.getParallelActor('attacker').angularThrust, 0.38);
assert.equal(restored.getParallelActor('attacker').lateralThrust, -0.54);
assert.deepEqual(
  JSON.parse(JSON.stringify(restored.exportCareerState())),
  JSON.parse(JSON.stringify(saved))
);
assert(saved.runtime.attacker.navigationCheckpoint, 'active command clock is persisted');
const invalidNavigation = JSON.parse(JSON.stringify(saved));
invalidNavigation.runtime.attacker.navigationCheckpoint.elapsed = -1;
assert.throws(
  () => createStrategicCombatService(attacker, defender, 431, arena, invalidNavigation),
  /combat runtime checkpoint/
);
const legacy = JSON.parse(JSON.stringify(saved));
for (const side of ['attacker', 'defender']) {
  const actor = legacy.runtime[side];
  delete actor.velocity;
  delete actor.navigationCheckpoint;
  delete actor.navigationOrder;
  actor.speed = 27;
}
const migratedLegacy = createStrategicCombatService(attacker, defender, 431, arena, legacy);
const legacyHeading = legacy.runtime.attacker.headingRadians;
assert.deepEqual(
  migratedLegacy.getParallelActor('attacker').velocity,
  { x: Math.cos(legacyHeading) * 27, y: Math.sin(legacyHeading) * 27 },
  'legacy scalar combat saves migrate to the heading-aligned vector'
);
for (let i = 0; i < 100; i += 1) {
  const original = initial.tick(0.08);
  const resumed = restored.tick(0.08);
  assert.deepEqual(
    JSON.parse(JSON.stringify(resumed)),
    JSON.parse(JSON.stringify(original)),
    'saved runtime must resume identical physics and random outcomes'
  );
  if (original.winner) break;
}
const damaged = JSON.parse(JSON.stringify(saved));
damaged.runtime.attacker.hullHp = -10;
assert.throws(
  () => createStrategicCombatService(attacker, defender, 431, arena, damaged),
  /combat runtime checkpoint/
);
const wrongEnemy = { ...saved, defenderId: 'another-ship' };
assert.throws(
  () => createStrategicCombatService(attacker, defender, 431, arena, wrongEnemy),
  /combat runtime checkpoint/
);
const { controllerSettings } = loadStandaloneTypeScriptModule(
  root,
  'src/app/game-controller-career-install.ts',
  {
    'src/ui/settings/settings-menu.ts': {
      createSettingsMenu: (_audio, _exit, _profile, save, loadCareer) => ({
        save,
        load: loadCareer,
      }),
    },
  }
);
let active = true;
let loads = 0;
const settingsContext = {
  state: { mode: 'local-space' },
  engagements: { activePlayerCombat: () => (active ? {} : null) },
};
const controls = controllerSettings(settingsContext, { onLoadCareer: () => loads++ });
assert.throws(controls.save, /während eines Gefechts/);
assert.throws(controls.load, /während eines Gefechts/);
assert.equal(loads, 0);
active = false;
settingsContext.state.mode = 'boarding';
assert.throws(controls.load, /während eines Gefechts/);
settingsContext.state.mode = 'port';
controls.load();
assert.equal(loads, 1);
console.log('PASS combat career runtime: full physics, RNG and damage resume deterministically');
