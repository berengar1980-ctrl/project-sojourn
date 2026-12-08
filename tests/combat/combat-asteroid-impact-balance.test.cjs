'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { asteroidCollisionDamage } = load('src/core/asteroid-collision-damage.ts');
const { createLocalSpaceShipSystems } = load('src/systems/local-space/local-space-ship-systems.ts');
const { resolveCombatAsteroidContacts } = load('src/systems/combat/combat-asteroid-contacts.ts');
const { resolveShieldCollisions } = load('src/systems/local-space/local-space-collision.ts');
const { shipContactMassProperties } = load('src/core/ship-contact-mass.ts');

function close(actual, expected) {
  assert(Math.abs(actual - expected) < 1e-8, actual + ' != ' + expected);
}

for (const [ratio, expected] of [
  [0.01, 0.14],
  [0.05, 0.7],
  [0.1, 1.4],
  [0.5, 7],
  [1, 14],
  [100, 14],
]) {
  close(asteroidCollisionDamage(75, ratio), expected);
}
assert.equal(asteroidCollisionDamage(7, 100), 0);
assert.equal(asteroidCollisionDamage(100, 0), 0);
assert(asteroidCollisionDamage(30, 0.1) < asteroidCollisionDamage(50, 0.1));

const geometry = {
  centerOffset: { x: 0, y: 0 },
  radiusX: 50,
  radiusY: 20,
  modifier: 2,
};
const length = 100;
const mass = shipContactMassProperties(length, geometry).mass;
function pose() {
  return {
    position: { x: 200, y: 200 },
    velocity: { x: 75, y: 0 },
    headingRadians: 0,
  };
}
function rock(ratio) {
  return {
    id: 'rock',
    kind: 'resource',
    routeBlocking: true,
    radius: 5,
    position: { x: 253, y: 200 },
    velocity: { x: 0, y: 0 },
    rotation: 0,
    physics: {
      mass: mass * ratio,
      centerOfMassOffset: { x: 0, y: 0 },
      velocity: { x: 0, y: 0 },
      angularVelocity: 0,
      momentOfInertia: mass * ratio * 12.5,
    },
    deposits: [],
    scanLevel: 'unscanned',
  };
}
for (const ratio of [0.01, 0.1, 1, 100]) {
  const local = pose();
  const impacts = resolveShieldCollisions(local, local.velocity, [rock(ratio)], geometry, mass);
  assert.equal(impacts.length, 1);
  close(impacts[0].asteroidMassRatio, ratio);
  const systems = createLocalSpaceShipSystems(undefined, {
    shield: { maxHp: 100, modifier: 2 },
  });
  systems.applyCollision(impacts[0], local);

  const combat = {
    ...pose(),
    setup: { nominalLengthMeters: length, shieldGeometry: geometry },
    shieldHp: 100,
    shieldMaxHp: 100,
    hullHp: 100,
    shieldImpacts: [],
  };
  resolveCombatAsteroidContacts(combat, { asteroids: [rock(ratio)] });
  close(combat.shieldHp, systems.snapshot().shield.currentHp);
  close(combat.shieldHp, 100 - asteroidCollisionDamage(75, ratio) / 2);
  assert.equal(combat.shieldImpacts.length, 1);
  assert.equal(systems.snapshot().hull.currentHp, 100);

  systems.syncCombatCondition(0, 100);
  const impactCount = systems.snapshot().shieldImpacts.length;
  systems.applyCollision(impacts[0], local);
  close(systems.snapshot().hull.currentHp, combat.shieldHp);
  assert.equal(systems.snapshot().shieldImpacts.length, impactCount);
}
console.log('PASS mass-scaled field-body damage and local/combat shield parity');
