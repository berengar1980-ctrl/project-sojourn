'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
let invalidations = 0;
const functionsPath = 'src/systems/operations/field-debris-replenishment.ts';
const functions = loadStandaloneTypeScriptModule(root, functionsPath, {
  'src/systems/salvage/salvage-container-motion.ts': {
    invalidateSalvagePhysics: () => invalidations++,
  },
});
const {
  rememberMiningDebrisTemplate,
  rememberSalvageDebrisTemplate,
  replenishMiningDebris,
  replenishSalvageDebris,
} = functions;
const geometry = { seed: 42, width: 4000, height: 3000 };
const asteroid = (id, x, extra = {}) => ({
  id,
  kind: 'debris',
  routeBlocking: false,
  position: { x, y: 1200 },
  radius: 10,
  rotation: 0.3,
  physics: { velocity: { x: 2, y: -3 }, angularVelocity: 0.1 },
  deposits: [],
  scanLevel: 'analyzed',
  ...extra,
});
const missing = asteroid('used-asteroid', 1200);
const other = asteroid('live-debris', 1400);
const ore = asteroid('ore', 1700, {
  kind: 'resource',
  routeBlocking: true,
  deposits: [{ oreRemaining: 3 }],
});
const emptyResource = asteroid('empty-resource', 1900, { kind: 'resource' });
const protectedRock = asteroid('protected', 2200, { deposits: [{ oreRemaining: 0 }] });
const oversized = asteroid('large-ambient', 2500, { radius: 36 });
const instance = {
  ...geometry,
  sourceLocationId: 'mine',
  asteroids: [missing, other, ore, emptyResource, protectedRock, oversized],
  chunks: [{ id: 'existing-chunk', amount: 3 }],
};
rememberMiningDebrisTemplate(instance);
const original = structuredClone(missing);
instance.asteroids.splice(0, instance.asteroids.length, other, ore);
other.position = { ...missing.position }; // Force safe relocation away from current geometry.
ore.deposits[0].oreRemaining = 1;
const before = structuredClone([other, ore, instance.chunks]);
assert.equal(replenishMiningDebris(instance), 1);
const returned = instance.asteroids.find((part) => part.id === missing.id);
assert(returned);
assert.notEqual(returned, missing);
assert.deepEqual(returned.physics, original.physics);
assert(
  Math.hypot(returned.position.x - other.position.x, returned.position.y - other.position.y) > 20
);
assert.deepEqual([other, ore, instance.chunks], before);
assert.equal(replenishMiningDebris(instance), 0);
assert(
  !instance.asteroids.some((rock) =>
    [emptyResource.id, protectedRock.id, oversized.id].includes(rock.id)
  )
);
assert.equal(ore.deposits[0].oreRemaining, 1);

const fragment = (id, radius, x) => ({
  id,
  radius,
  position: { x, y: 1700 },
  variant: 'deck',
  driftVelocity: { x: 1, y: -1 },
  rotation3d: { x: 0, y: 0, z: 1 },
  spin3d: { x: 0.1, y: 0.2, z: 0.3 },
  effectSeed: 12,
});
const scrap = fragment('thrown-fragment', 19, 1100);
const tooLarge = fragment('not-payload', 45, 1300);
const remaining = fragment('remaining-fragment', 15, 1500);
const wreck = {
  id: 'lootable-wreck',
  radius: 20,
  position: { x: 1900, y: 1700 },
  resources: [{ remainingAmount: 2 }],
  componentStatus: 'recovered',
};
const field = {
  ...geometry,
  sourceLocationId: 'salvage',
  debris: [scrap, tooLarge, remaining],
  wrecks: [wreck],
};
rememberSalvageDebrisTemplate(field);
field.debris.splice(0, 2);
const world = {
  field: () => ({ instance }),
  replenishAmbientDebris: () => replenishMiningDebris(instance),
};
const { replenishMiningVisit, replenishSalvageVisit, replenishDepartedField } =
  loadStandaloneTypeScriptModule(root, 'src/app/game-controller-field-debris-reset.ts', {
    [functionsPath]: functions,
    'src/app/game-controller-field-world-bridge.ts': { fieldWorldFor: () => world },
  });
let combatActive = true;
const context = { engagements: { hasFieldCombat: () => combatActive } };
instance.asteroids.splice(instance.asteroids.indexOf(returned), 1);
replenishMiningVisit(context, 'mine');
replenishSalvageVisit(context, field, false, undefined, null);
assert.equal(instance.asteroids.length, 2);
assert.equal(field.debris.length, 1);
combatActive = false;
replenishSalvageVisit(context, field, true, undefined, null);
replenishSalvageVisit(context, field, false, field, null);
replenishSalvageVisit(context, field, false, undefined, {});
assert.equal(field.debris.length, 1, 'same-scene returns and event fields must not refill');
replenishSalvageVisit(context, field, false, undefined, null);
assert.equal(field.debris.length, 2);
assert.equal(invalidations, 1);
assert.deepEqual(
  field.debris.find((part) => part.id === scrap.id),
  scrap
);
assert.deepEqual(field.wrecks, [wreck]);
assert.equal(replenishSalvageDebris(field), 0);
assert.equal(invalidations, 1, 'no unnecessary cache rebuild');
replenishMiningVisit(context, 'mine');
assert.equal(instance.asteroids.length, 3);
assert.equal(ore.deposits[0].oreRemaining, 1);
const thrownAgain = instance.asteroids.find((part) => part.id === missing.id);
instance.asteroids.splice(instance.asteroids.indexOf(thrownAgain), 1);
context.state = { mode: 'local-space', localSpace: { getSnapshot: () => ({ instance }) } };
combatActive = true;
replenishDepartedField(context);
assert.equal(
  instance.asteroids.length,
  2,
  'leaving while combat owns the field cannot reinsert objects'
);
combatActive = false;
replenishDepartedField(context);
assert.equal(
  instance.asteroids.length,
  3,
  'leaving the native map safely restores its spent debris'
);
field.debris.splice(
  field.debris.findIndex((part) => part.id === scrap.id),
  1
);
context.state = { mode: 'salvage-space', salvageScene: { getField: () => field } };
replenishDepartedField(context);
assert.equal(field.debris.length, 2);
assert.equal(invalidations, 2);
console.log(
  'PASS safe field re-entry replenishes only expendable debris without refilling loot or mutating live combat'
);
