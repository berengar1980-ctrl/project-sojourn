'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const authorityPath = 'src/systems/combat/field-contact-authority.ts';
const authority = loadStandaloneTypeScriptModule(root, authorityPath);
const { createParallelNativeDuels } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/parallel-native-duels.ts',
  { [authorityPath]: authority }
);

function entry(id, team, x, y) {
  return {
    id,
    team,
    position: { x, y },
    setup: {
      id,
      name: id,
      shipId: 'patrol-60m-variant-01',
      shieldHp: 3000,
      hullHp: 3000,
      weapons: [],
      hitChance: 0.7,
      dodgeChance: 0.1,
      damageMultiplier: 1,
      criticalChance: 0,
      cycleTimeMultiplier: 1,
      combatSpeed: 100,
    },
  };
}

const field = {
  asteroids: [
    {
      id: 'shared-rock',
      kind: 'resource',
      routeBlocking: true,
      position: { x: 3500, y: 2200 },
      velocity: { x: 20, y: 0 },
      angularVelocity: 0,
      physics: {
        mass: 100,
        centerOfMassOffset: { x: 0, y: 0 },
        velocity: { x: 20, y: 0 },
        angularVelocity: 0,
        momentOfInertia: 5000,
      },
      radius: 10,
      rotation: 0,
    },
  ],
  removedIds: new Set(),
  advanced: false,
};
const arena = { width: 4200, height: 2600, fieldWorld: field, obstacles: [] };
const first = createParallelNativeDuels(
  [entry('a', 'a', 1000, 1000), entry('b', 'b', 2200, 1000)],
  arena,
  101
);
const second = createParallelNativeDuels(
  [entry('c', 'a', 1010, 1000), entry('d', 'b', 2800, 1500)],
  arena,
  102
);
const a = first.getActor('a');
const c = second.getActor('c');
a.position = { x: 1000, y: 1000 };
c.position = { x: 1010, y: 1000 };
const before = { ...c.position };
authority.beginFieldCombatStep(field);
authority.registerFieldCombatActors(field, first.fieldActors(), (id) => first.hasEscaped(id));
authority.registerFieldCombatActors(field, second.fieldActors(), (id) => second.hasEscaped(id));
assert.equal(authority.fieldCombatActors(field).size, 4);
assert.strictEqual(authority.fieldCombatActors(field).get('c'), c);
const cached = second.getSnapshot();
first.advance(0.01);
assert.notDeepEqual(
  c.position,
  before,
  'first fleet resolves contact against the live foreign actor'
);
assert.equal(
  second.getSnapshot().elapsedSeconds,
  0,
  'foreign contact does not tick the other fleet'
);
assert.notStrictEqual(
  second.getSnapshot(),
  cached,
  'foreign correction invalidates stale snapshots'
);
assert.equal(
  authority.claimFieldContact(field, 'c', 'a'),
  false,
  'same unordered pair already claimed'
);
const aAfter = { ...a.position };
c.position = { x: a.position.x + 1, y: a.position.y };
second.advance(0.01);
assert.deepEqual(a.position, aAfter, 'second fleet must not correct the same pair twice');
assert.equal(first.getSnapshot().elapsedSeconds, 0.01);
assert.equal(second.getSnapshot().elapsedSeconds, 0.01);
c.hullHp = 0;
assert(!authority.fieldCombatActors(field).has('c'));
assert(authority.fieldCombatOwnedIds(field).has('c'), 'stale field mirrors must stay excluded');
authority.beginFieldCombatStep(field);
assert.equal(authority.fieldCombatActors(field).size, 0);
assert(authority.claimFieldContact(field, 'a', 'c'));
const other = { ...field };
assert(!authority.hasFieldContactStep(other));
authority.beginFieldCombatStep(other);
assert(authority.claimFieldContact(other, 'a', 'c'));
// Repeated contested pairs in both scheduler orders must still have a single
// contact claim per step. Every new step admits the same physical pair again.
for (let index = 0; index < 20; index++) {
  authority.beginFieldCombatStep(field);
  c.hullHp = 3000;
  a.position = { x: 1000, y: 1000 };
  c.position = { x: 1010, y: 1000 };
  authority.registerFieldCombatActors(field, first.fieldActors(), (id) => first.hasEscaped(id));
  authority.registerFieldCombatActors(field, second.fieldActors(), (id) => second.hasEscaped(id));
  const order = index % 2 === 0 ? [first, second] : [second, first];
  const rockXBefore = field.asteroids[0].position.x;
  for (const fleet of order) fleet.advance(0.01);
  assert.equal(field.asteroids[0].position.x, rockXBefore + 0.2);
  assert.equal(field.advanced, true, 'shared field body advances once per combat step');
  assert.equal(authority.claimFieldContact(field, 'a', 'c'), false);
  assert(Math.abs(first.getSnapshot().elapsedSeconds - (index + 2) * 0.01) < 1e-9);
  assert(Math.abs(second.getSnapshot().elapsedSeconds - (index + 2) * 0.01) < 1e-9);
  for (const actor of [a, c]) {
    assert(Number.isFinite(actor.position.x));
    assert(Number.isFinite(actor.position.y));
  }
}
console.log('PASS independent fleets share live contact authority and unordered pair claims');

authority.beginFieldCombatStep(field);
assert(authority.claimFieldAsteroidImpact(field, 'a', 'shared-rock'));
assert(!authority.claimFieldAsteroidImpact(field, 'a', 'shared-rock'));
assert(authority.claimFieldAsteroidImpact(field, 'c', 'shared-rock'));
assert(authority.claimFieldAsteroidImpact(field, 'a', 'another-rock'));
assert(authority.claimFieldContact(field, 'a', 'shared-rock'), 'ship-pair namespace independent');
assert(authority.claimFieldAsteroidImpact(other, 'a', 'shared-rock'), 'separate world independent');
authority.beginFieldCombatStep(field);
assert(authority.claimFieldAsteroidImpact(field, 'a', 'shared-rock'), 'new tick resets claim');

authority.beginFieldCombatStep(field);
assert(authority.claimFieldActorTick(field, 'a'));
assert(!authority.claimFieldActorTick(field, 'a'));
assert(authority.claimFieldActorTick(field, 'c'));
assert(authority.claimFieldActorTick(other, 'a'));
assert(authority.claimFieldRamImpact(field, 'a', 'c'));
assert(!authority.claimFieldRamImpact(field, 'c', 'a'));
assert(authority.claimFieldGrapple(field, 'a', 'c'));
assert(!authority.claimFieldGrapple(field, 'c', 'a'));
assert(authority.claimFieldContact(field, 'a', 'c'), 'separate contact phase');
authority.beginFieldCombatStep(field);
const beforeTick = first.getSnapshot().elapsedSeconds;
first.advance(0.01);
const once = first.getSnapshot();
first.advance(0.01);
assert.equal(first.duels[0].getSnapshot().elapsedSeconds, beforeTick + 0.01);
assert.deepEqual(first.getSnapshot().duels[0].attacker.position, once.duels[0].attacker.position);
