'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { resolveCombatAsteroidContacts } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-asteroid-contacts.ts'
);
const ship = {
  setup: {
    shieldGeometry: { centerOffset: { x: 0, y: 0 }, radiusX: 50, radiusY: 20, modifier: 1 },
  },
  position: { x: 200, y: 200 },
  velocity: { x: 30, y: 0 },
  headingRadians: 0,
  shieldHp: 100,
  shieldMaxHp: 100,
  hullHp: 100,
  shieldImpacts: [],
  speed: 30,
};
const asteroid = {
  id: 'rock',
  kind: 'resource',
  position: { x: 274, y: 200 },
  velocity: { x: 0, y: 0 },
  radius: 30,
};
resolveCombatAsteroidContacts(ship, { asteroids: [asteroid] });
assert(asteroid.position.x > 274, 'native campaign collision displaces the asteroid');
assert(ship.position.x < 200, 'impact also pushes the ship away from the asteroid');
assert(ship.velocity.x < 30, 'collision applies a counter-impulse to ship velocity');
assert(ship.shieldImpacts.length === 1, 'asteroid contact creates visible shield flash');
assert(ship.shieldHp < 100, 'impact deals shield damage');
const distantShip = {
  ...ship,
  position: { x: 200, y: 200 },
  velocity: { x: 0, y: 0 },
  shieldImpacts: [],
  shieldHp: 100,
};
asteroid.position.y = 270;
resolveCombatAsteroidContacts(distantShip, { asteroids: [asteroid] });
assert.equal(distantShip.position.x, 200, 'no invisible circular wall outside narrow shield axis');
const sideShip = {
  ...ship,
  position: { x: 200, y: 200 },
  velocity: { x: 0, y: 30 },
  speed: 30,
  shieldHp: 100,
  shieldImpacts: [],
};
const sideRock = {
  id: 'side-rock',
  kind: 'resource',
  position: { x: 200, y: 248 },
  velocity: { x: 0, y: 0 },
  radius: 30,
};
resolveCombatAsteroidContacts(sideShip, { asteroids: [sideRock] });
assert(
  sideShip.position.y > 190,
  'narrow shield side does not trigger oversized circular displacement'
);
console.log('PASS elliptical shield asteroid contact and visual impact');

const { claimAsteroidImpactPair } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/field-contact-authority.ts'
);
const claims = new Set();
const claim = (shipId, asteroidId) => claimAsteroidImpactPair(claims, shipId, asteroidId);
const actor = {
  ...ship,
  setup: { ...ship.setup, id: 'chain-contact-ship' },
  position: { x: 200, y: 200 },
  velocity: { x: 30, y: 0 },
  shieldHp: 100,
  shieldImpacts: [],
};
const makeRock = (id) => ({
  id,
  kind: 'resource',
  routeBlocking: true,
  position: { x: 274, y: 200 },
  velocity: { x: 0, y: 0 },
  radius: 30,
});
const firstRock = makeRock('first-rock');
resolveCombatAsteroidContacts(actor, { asteroids: [firstRock] }, claim);
const hpAfterFirst = actor.shieldHp;
assert(hpAfterFirst < 100);
assert.equal(actor.shieldImpacts.length, 1);

// Emulate a chain correction that closes the already processed pair again.
Object.assign(actor.position, { x: 200, y: 200 });
Object.assign(actor.velocity, { x: 30, y: 0 });
Object.assign(firstRock.position, { x: 274, y: 200 });
Object.assign(firstRock.velocity, { x: 0, y: 0 });
resolveCombatAsteroidContacts(actor, { asteroids: [firstRock] }, claim);
assert(actor.position.x < 200, 'repeat contact still separates the bodies');
assert(Math.abs(firstRock.velocity.x - actor.velocity.x) < 1e-8, 'no second restitution kick');
assert.equal(actor.shieldHp, hpAfterFirst, 'one damage event per body pair and step');
assert.equal(actor.shieldImpacts.length, 1);

// A different pair is a real chain collision, not a duplicate.
Object.assign(actor.position, { x: 200, y: 200 });
Object.assign(actor.velocity, { x: 30, y: 0 });
resolveCombatAsteroidContacts(actor, { asteroids: [makeRock('second-rock')] }, claim);
assert(actor.shieldHp < hpAfterFirst);
assert.equal(actor.shieldImpacts.length, 2);

// The next simulation step admits the original pair again.
claims.clear();
Object.assign(actor.position, { x: 200, y: 200 });
Object.assign(actor.velocity, { x: 30, y: 0 });
resolveCombatAsteroidContacts(actor, { asteroids: [makeRock('first-rock')] }, claim);
assert.equal(actor.shieldImpacts.length, 3);
