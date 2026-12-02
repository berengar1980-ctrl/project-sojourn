'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);

const { getShipDefinition } = load('src/systems/ships/index.ts');
const { shipShieldGeometry } = load('src/core/ship-contact-geometry.ts');
const { shipContactMassProperties } = load('src/core/ship-contact-mass.ts');
const { generateMiningSpace } = load('src/systems/local-space/local-space-generator.ts');
const { resolveLocalWreckContacts } = load('src/systems/local-space/local-space-wreck-contacts.ts');
const { resolveCombatAsteroidContacts } = load('src/systems/combat/combat-asteroid-contacts.ts');
const { resolveContactImpulse } = load('src/core/contact-impulse.ts');

const definition = getShipDefinition('miner-80m-variant-01');
assert(definition);
const shield = shipShieldGeometry(definition);
const nominalLengthMeters = definition.nominalLengthMeters;
const mass = shipContactMassProperties(nominalLengthMeters, shield).mass;
const source = generateMiningSpace('shared-contact-parity', 127).asteroids.find(
  (body) => body.kind === 'resource'
);
assert(source);

function rockCopy(id) {
  return {
    ...source,
    id,
    position: { x: 500 + shield.radiusX + source.collisionRadius * 0.4, y: 500 },
    physics: { ...source.physics, velocity: { x: 0, y: 0 } },
    deposits: source.deposits.map((deposit) => ({ ...deposit })),
  };
}

const localRock = rockCopy('shared-rock');
const localShip = {
  position: { x: 500, y: 500 },
  velocity: { x: 5, y: 3 },
  headingRadians: 0,
  speed: 5,
  turnRateRadiansPerSecond: 0,
  angularThrust: 0,
  lateralThrust: 0,
  longitudinalThrust: 0,
};
const localImpacts = resolveLocalWreckContacts(
  localShip,
  localShip.velocity,
  [],
  [localRock],
  shield,
  nominalLengthMeters
);

const combatRock = {
  ...rockCopy('shared-rock'),
  velocity: { x: 0, y: 0 },
};
const combatShip = {
  setup: {
    id: 'contact-test',
    shipId: definition.id,
    nominalLengthMeters,
    shieldGeometry: { ...shield, modifier: 1 },
  },
  position: { x: 500, y: 500 },
  velocity: { x: 5, y: 3 },
  headingRadians: 0,
  turnRateRadiansPerSecond: 0,
  angularThrust: 0,
  shieldHp: 100,
  shieldMaxHp: 100,
  hullHp: 100,
  shieldImpacts: [],
};
resolveCombatAsteroidContacts(combatShip, { asteroids: [combatRock] });

for (const [key, localValue, combatValue] of [
  ['ship x', localShip.position.x, combatShip.position.x],
  ['ship y', localShip.position.y, combatShip.position.y],
  ['ship vx', localShip.velocity.x, combatShip.velocity.x],
  ['ship vy', localShip.velocity.y, combatShip.velocity.y],
  ['rock x', localRock.position.x, combatRock.position.x],
  ['rock y', localRock.position.y, combatRock.position.y],
  ['rock vx', localRock.physics.velocity.x, combatRock.physics.velocity.x],
  ['rock vy', localRock.physics.velocity.y, combatRock.physics.velocity.y],
]) {
  assert(Math.abs(localValue - combatValue) < 1e-8, `${key} matches across campaign and combat`);
}
assert.equal(combatShip.shieldHp, 100, 'low-speed contact does not add combat damage');
const tangent = { x: -localImpacts[0].normal.y, y: localImpacts[0].normal.x };
assert(
  Math.abs(
    localShip.velocity.x * tangent.x +
      localShip.velocity.y * tangent.y -
      (5 * tangent.x + 3 * tangent.y)
  ) < 1e-8,
  'normal impulse preserves tangential velocity at the actual contour contact'
);

function rockSpeedAfterContact(rockMass) {
  const ship = { position: { x: 0, y: 0 }, velocity: { x: 8, y: 6 }, mass };
  const rock = { position: { x: 1, y: 0 }, velocity: { x: 0, y: 0 }, mass: rockMass };
  resolveContactImpulse(ship, rock, { x: 1, y: 0 }, 2);
  assert.equal(ship.velocity.y, 6, 'tangential velocity remains unchanged');
  assert.equal(rock.velocity.y, 0, 'normal contact does not invent tangent velocity');
  return rock.velocity.x;
}

assert(
  rockSpeedAfterContact(10) > rockSpeedAfterContact(100000),
  'lighter bodies receive more velocity from the same contact impulse'
);

console.log(
  'PASS campaign/combat asteroid contacts match with shared mass and tangent preservation'
);

const first = { position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, mass: 2 };
const second = { position: { x: 1, y: 0 }, velocity: { x: 0, y: 0 }, mass: 2 };
const impulse = resolveContactImpulse(first, second, { x: 1, y: 0 }, 1, 0.5, -3);
assert(Math.abs(impulse - 4 / 1.5) < 1e-10, 'use closing speed at the rotating contact point');
assert.equal(first.velocity.x + second.velocity.x, 0, 'linear momentum remains reciprocal');

const { generateSalvageField } = load('src/systems/salvage/salvage-field-generator.ts');
const salvagePhysicsPath = 'src/systems/salvage/salvage-container-motion.ts';
const salvagePhysics = load(salvagePhysicsPath);
const { salvageFieldPhysicsBodies, syncSalvagePhysicsContacts, invalidateSalvagePhysics } =
  salvagePhysics;
// Share the actual cache owner, as in the production module graph.
const { salvageFieldCombatArena, syncSalvageCombatField } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/field-combat-arena.ts',
  { [salvagePhysicsPath]: salvagePhysics }
);
const generatedField = generateSalvageField('contact-spin-parity', 17, 2);
const section = {
  id: 'legacy-standalone-section',
  variant: 'engine-room',
  radius: 90,
  position: { x: 1000, y: 1000 },
  driftVelocity: { x: 1, y: 2 },
  rotation3d: { x: 0, y: 0, z: 0 },
  spin3d: { x: 0, y: 0, z: 0.2 },
  effectSeed: 17,
};
const field = { ...generatedField, sections: [section] };
const bodies = salvageFieldPhysicsBodies(field);
const sectionBody = bodies.find((body) => body.id === section.id);
assert.equal(sectionBody.routeBlocking, true);
sectionBody.physics.angularVelocity = 0.73;
syncSalvagePhysicsContacts(field);
invalidateSalvagePhysics(field);
assert.equal(
  salvageFieldPhysicsBodies(field).find((body) => body.id === section.id).physics.angularVelocity,
  0.73,
  'local rebuild preserves the new spin'
);
const arena = salvageFieldCombatArena(field);
const live = arena.asteroids.find((body) => body.id === section.id);
assert.equal(live.physics.mass, sectionBody.physics.mass);
assert.equal(live.routeBlocking, sectionBody.routeBlocking);
assert.equal(live.physics.angularVelocity, 0.73);
live.physics.angularVelocity = -0.41;
syncSalvageCombatField(field, { arena });
assert.equal(
  salvageFieldPhysicsBodies(field).find((body) => body.id === section.id).physics.angularVelocity,
  -0.41,
  'combat return preserves the actual angular impulse'
);

const { shipPhysicalContactGeometry } = load('src/core/ship-contact-geometry.ts');
const hull = shipPhysicalContactGeometry(nominalLengthMeters, shield, false);
assert(hull.radiusX < shield.radiusX && hull.radiusY < shield.radiusY);
const unshieldedShip = structuredClone(combatShip);
unshieldedShip.position = { x: 500, y: 500 };
unshieldedShip.velocity = { x: 5, y: 3 };
unshieldedShip.shieldHp = 0;
const unshieldedLocal = structuredClone(localShip);
unshieldedLocal.position = { x: 500, y: 500 };
unshieldedLocal.velocity = { x: 5, y: 3 };
const unshieldedRock = rockCopy('unshielded-rock');
const unshieldedCombatRock = { ...rockCopy('unshielded-rock'), velocity: { x: 0, y: 0 } };
unshieldedRock.position.x = 500 + hull.radiusX * 0.6;
unshieldedCombatRock.position.x = unshieldedRock.position.x;
resolveLocalWreckContacts(
  unshieldedLocal,
  unshieldedLocal.velocity,
  [],
  [unshieldedRock],
  shield,
  nominalLengthMeters,
  undefined,
  undefined,
  false
);
resolveCombatAsteroidContacts(unshieldedShip, { asteroids: [unshieldedCombatRock] });
assert.deepEqual(unshieldedShip.position, unshieldedLocal.position);
assert.deepEqual(unshieldedShip.velocity, unshieldedLocal.velocity);
assert.notDeepEqual(unshieldedLocal.position, { x: 500, y: 500 }, 'hull contact actually occurs');

const motionPath = 'src/systems/combat/combat-asteroid-motion.ts';
const motion = load(motionPath);
const fieldAdapter = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/field-combat-arena.ts',
  {
    [motionPath]: motion,
  }
);
const actualRock = rockCopy('live-owner');
actualRock.position = { x: 800, y: 800 };
actualRock.physics.velocity = { x: 25, y: -3 };
const liveArena = fieldAdapter.miningFieldCombatArena(
  { width: 2000, height: 1600, seed: 33, ship: localShip, asteroids: [actualRock] },
  localShip.velocity
);
assert.strictEqual(motion.nativeCombatAsteroids(liveArena)[0], actualRock);
motion.advanceCombatAsteroids(liveArena, 0.08);
assert.deepEqual(actualRock.position, { x: 802, y: 799.76 });
assert.deepEqual(liveArena.asteroids[0].position, actualRock.position);
actualRock.physics.velocity = { x: -30, y: 12 };
fieldAdapter.syncFieldTrafficImpulses([actualRock], liveArena);
assert.deepEqual(liveArena.asteroids[0].velocity, actualRock.physics.velocity);
assert.strictEqual(motion.nativeCombatAsteroids(liveArena)[0], actualRock);
