'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { DUEL_MAPS, createDuelField } = load('src/systems/combat/duel-arena-presets.ts');
const { clearCombatSpawn } = load('src/systems/combat/combat-field-spawns.ts');
const { generateMiningSpace } = load('src/systems/local-space/local-space-generator.ts');
const { salvageFieldPhysicsBodies } = load('src/systems/salvage/salvage-container-motion.ts');
const { planPointRoute } = load('src/systems/local-space/local-space-navigation.ts');
const { LocalSpaceScanClock } = load('src/systems/local-space/local-space-scan-clock.ts');
const { seededLocalGate } = load('src/core/local-space-exit.ts');
const { getPlayerShipDefinition } = load('src/systems/ships/ship-registry.ts');
const { createLocalSpaceShipSystems } = load('src/systems/local-space/local-space-ship-systems.ts');
const { resolveShipShieldCollisions } = load('src/systems/local-space/ship-shield-collision.ts');

assert.equal(DUEL_MAPS.length, 5);
const ship = getPlayerShipDefinition('patrol-60m-player-03');
assert(ship, 'new patrol hull must resolve through the shared registry');
for (const { id } of DUEL_MAPS) {
  const seed = 4217;
  const field = createDuelField(id, seed, 'inspection-test');
  const local = field.mining ?? generateMiningSpace('inspection-test', seed, undefined, 'empty');
  const obstacles = [
    ...local.asteroids,
    ...(field.salvage ? salvageFieldPhysicsBodies(field.salvage) : []),
  ];
  assert.equal(local.width, field.arena.width, id);
  assert.equal(local.height, field.arena.height, id);
  assert.equal(obstacles.length === 0, id === 'empty', id);
  const gate = seededLocalGate(local.width, local.height, seed);
  const start = clearCombatSpawn(field.arena, gate);
  const target = clearCombatSpawn(
    field.arena,
    { x: local.width - gate.x, y: local.height - gate.y },
    start
  );
  assert(Math.hypot(start.x - target.x, start.y - target.y) >= 900, id);
  const route = planPointRoute({
    start,
    target,
    asteroids: obstacles,
    clearance: 30,
    width: local.width,
    height: local.height,
  });
  assert(!route.compromised, id + ': native planner must find a safe route between clear spawns');
  assert(route.route.length >= 2, id);
  const scan = new LocalSpaceScanClock(local);
  assert(!scan.advanceShortTime(4, true), id);
  assert(!scan.advanceShortTime(1, false), id);
  assert.equal(scan.shortProgress(true), 0, id);
  assert(scan.advanceShortTime(5, true), id);
  const a = { position: { x: 500, y: 500 }, headingRadians: 0, velocity: { x: 100, y: 0 } };
  const b = { position: { x: 510, y: 500 }, headingRadians: 0, velocity: { x: -100, y: 0 } };
  const hits = resolveShipShieldCollisions([
    { id: 'player', ship, state: a },
    { id: 'contact', ship, state: b },
  ]);
  assert.equal(hits.length, 1, id);
  for (const impact of [hits[0].firstImpact, hits[0].secondImpact]) {
    assert(impact, id);
    const systems = createLocalSpaceShipSystems(undefined, ship.sprite.hardpoints);
    systems.applyCollision(impact);
    const snapshot = systems.snapshot();
    assert(snapshot.shield.currentHp < snapshot.shield.maxHp, id);
    assert(snapshot.shieldImpacts.length > 0, id);
    systems.advance(10);
    assert.equal(systems.snapshot().shieldImpacts.length, 0, id);
  }
  console.log('PASS patrol field primitives: ' + id);
}

const { advanceScanMeasurement, scanMeasurementProgress } = load(
  'src/systems/scanning/scanner-service.ts'
);
for (const duration of [2.8, 3, 5]) {
  const first = advanceScanMeasurement(0, duration / 2, duration);
  assert.equal(first.complete, false);
  assert.equal(scanMeasurementProgress(first.elapsed, duration), 0.5);
  const last = advanceScanMeasurement(first.elapsed, duration / 2, duration);
  assert.equal(last.complete, true);
  assert.equal(scanMeasurementProgress(last.elapsed, duration), 1);
}
assert.equal(advanceScanMeasurement(4.999999999, 0).complete, false);
assert.equal(advanceScanMeasurement(4.999999999, 0, 5, 1e-8).complete, true);
