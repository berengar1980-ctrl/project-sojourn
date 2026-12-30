'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { maybeLaunchTractorAsteroid, advanceThrownAsteroids } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-tractor-asteroid-throw.ts'
);
function ship(x, shieldHp) {
  return {
    position: { x, y: 250 },
    velocity: { x: 0, y: 0 },
    shieldHp,
    hullHp: 300,
    subsystems: { tractor: 100 },
    setup: {
      name: 'Test ship',
      tractorRangeMeters: 500,
      tractorCanManipulateObjects: true,
      shieldGeometry: { radiusX: 25, radiusY: 20 },
    },
    tactic: 'fight',
  };
}
const attacker = ship(200, 100);
const defender = ship(650, 120);
const asteroid = {
  id: 'throwable',
  kind: 'debris',
  radius: 12,
  position: { x: 250, y: 250 },
  velocity: { x: 0, y: 0 },
};
const arena = { asteroids: [asteroid], obstacles: [] };
const runtime = {
  arena,
  attacker,
  defender,
  thrownAsteroids: [],
  elapsedSeconds: 0,
  combatLog: [],
  impactSerial: 0,
};
maybeLaunchTractorAsteroid(runtime, 'attacker', attacker, defender);
assert.equal(runtime.thrownAsteroids.length, 0, 'live own shield prohibits tractor throw');
attacker.shieldHp = 0;
attacker.setup.tractorCanManipulateObjects = false;
maybeLaunchTractorAsteroid(runtime, 'attacker', attacker, defender);
assert.equal(runtime.thrownAsteroids.length, 0, 'non-industrial ships cannot throw field objects');
attacker.setup.tractorCanManipulateObjects = true;
maybeLaunchTractorAsteroid(runtime, 'attacker', attacker, defender);
assert.equal(runtime.thrownAsteroids.length, 1, 'shield down enables nearby tractor throw');
assert.equal(attacker.tractorThrowCooldown, 6, 'tractor asteroid throw recharges in six seconds');
assert.equal(
  arena.asteroids.length,
  0,
  'launched asteroid removed from stationary collision world'
);
assert.equal(runtime.thrownAsteroids[0].phase, 'capture');
for (let i = 0; i < 9; i += 1) advanceThrownAsteroids(runtime, 0.08);
assert.equal(runtime.thrownAsteroids[0].phase, 'charge');
for (let i = 0; i < 11; i += 1) advanceThrownAsteroids(runtime, 0.08);
assert.equal(runtime.thrownAsteroids[0].phase, 'flight');
assert.equal(defender.shieldHp, 120, 'no damage before projectile physically arrives');
for (let i = 0; i < 28; i += 1) advanceThrownAsteroids(runtime, 0.08);
assert.equal(runtime.thrownAsteroids.length, 0, 'asteroid hit or left field');
assert(Math.abs(defender.shieldHp - (120 - 130 / 3)) < 1e-8, 'throw uses one-third shield damage');
assert.equal(defender.hullHp, 300, 'weaker throw does not bypass remaining shields');
const wreck = {
  owner: 'attacker',
  asteroidId: 'wreck-fragment',
  sectionVariant: 'hull',
  position: { ...defender.position },
  origin: { ...attacker.position },
  velocity: { x: 0, y: 0 },
  radius: 12,
  ageSeconds: 1,
  phase: 'flight',
};
defender.shieldHp = 0;
runtime.thrownAsteroids.push(wreck);
advanceThrownAsteroids(runtime, 0.08);
assert(Math.abs(defender.hullHp - (300 - 95 / 3)) < 1e-8, 'wreck throw uses one-third hull damage');
console.log('PASS shield-gated tractor asteroid projectile and dual-layer impact');

// A moving opponent during charge must be aimed at using the final rock position.
const movingOwner = ship(200, 0);
const movingTarget = ship(650, 120);
const movingRuntime = {
  arena: { asteroids: [{ ...asteroid, position: { x: 300, y: 250 } }], obstacles: [] },
  attacker: movingOwner,
  defender: movingTarget,
  thrownAsteroids: [],
  elapsedSeconds: 0,
  combatLog: [],
  impactSerial: 0,
};
movingTarget.velocity.y = 120;
maybeLaunchTractorAsteroid(movingRuntime, 'attacker', movingOwner, movingTarget);
assert.equal(movingRuntime.thrownAsteroids.length, 1);
for (let tick = 0; tick < 60; tick += 1) {
  movingTarget.position.y += movingTarget.velocity.y * 0.08;
  movingOwner.position.x += 2;
  advanceThrownAsteroids(movingRuntime, 0.08);
}
assert(movingTarget.shieldHp < 120, 'release-time intercept hits the moving target');
assert.equal(movingOwner.hullHp, 300, 'throw never damages its own source');
console.log('PASS release-time lead and live tractor anchor');

const blockedOwner = ship(200, 0);
const blockedTarget = ship(650, 120);
const blockedRuntime = {
  arena: { asteroids: [{ ...asteroid, position: { x: 100, y: 250 } }], obstacles: [] },
  attacker: blockedOwner,
  defender: blockedTarget,
  thrownAsteroids: [],
  mines: [],
  elapsedSeconds: 0,
  combatLog: [],
  impactSerial: 0,
};
maybeLaunchTractorAsteroid(blockedRuntime, 'attacker', blockedOwner, blockedTarget);
assert.equal(blockedRuntime.thrownAsteroids.length, 0, 'reject a throw through the owner');
assert.equal(blockedRuntime.arena.asteroids.length, 1, 'unsafe payload stays in the field');
blockedRuntime.arena.asteroids[0].position.x = 300;
maybeLaunchTractorAsteroid(blockedRuntime, 'attacker', blockedOwner, blockedTarget);
assert.equal(blockedRuntime.thrownAsteroids.length, 1);
blockedRuntime.arena.obstacles.push({
  id: 'blocker',
  position: { x: 475, y: 250 },
  radius: 30,
});
for (let tick = 0; tick < 50; tick += 1) advanceThrownAsteroids(blockedRuntime, 0.08);
assert.equal(blockedRuntime.thrownAsteroids.length, 0, 'blocked throw eventually releases payload');
assert.equal(blockedRuntime.arena.asteroids.length, 1, 'aborted capture returns the original rock');
assert.equal(blockedTarget.shieldHp, 120, 'blocked throw deals no damage');
console.log('PASS own-ship clearance and blocked-release recovery');

// Resource-class rocks, tagged salvage targets and larger environmental debris are protected
// even when the object would otherwise fit the tractor's range and aim.
for (const protectedBody of [
  { kind: 'resource' },
  { throwProtected: true, debrisVariant: 'truss' },
  { containerVariant: 'standard' },
  { sectionVariant: 'bridge' },
  { combatWreckVariant: 'miner' },
  { radius: 36 },
  { routeBlocking: true },
]) {
  const source = ship(200, 0);
  const target = ship(650, 120);
  const body = { ...asteroid, position: { x: 300, y: 250 }, ...protectedBody };
  const state = {
    arena: { asteroids: [body], obstacles: [] },
    attacker: source,
    defender: target,
    thrownAsteroids: [],
    mines: [],
    combatLog: [],
  };
  maybeLaunchTractorAsteroid(state, 'attacker', source, target);
  assert.equal(state.thrownAsteroids.length, 0, JSON.stringify(protectedBody));
  assert.deepEqual(state.arena.asteroids, [body]);
  assert.equal(source.tractorThrowCooldown, undefined);
}
console.log('PASS protected resource bodies and large debris cannot be captured');
