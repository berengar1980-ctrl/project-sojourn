'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const source = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const { addDestroyedShipWreck } = load('src/systems/salvage/combat-destruction-wreck.ts');
const { salvageFieldPhysicsBodies, syncSalvagePhysicsContacts } = load(
  'src/systems/salvage/salvage-container-motion.ts'
);
const { planPointRoute } = load('src/systems/local-space/local-space-navigation.ts');
const { resolveShieldCollisions } = load('src/systems/local-space/local-space-collision.ts');
const { createSalvageFieldService } = load('src/systems/salvage/salvage-field-service.ts');

const field = {
  id: 'wreck-contact-test',
  sourceLocationId: 'wreck-contact-test',
  seed: 100,
  width: 1800,
  height: 1400,
  wrecks: [],
};
const wreck = addDestroyedShipWreck(
  field,
  { id: 'lost-frigate', position: { x: 650, y: 700 }, hullHp: 0 },
  'encounter',
  40,
  () => 0.5
);
assert(wreck, 'combat destruction must produce a recoverable wreck');
const bodies = salvageFieldPhysicsBodies(field);
assert.equal(bodies.length, 1, 'one saved wreck maps to one physical body');
assert.equal(bodies[0].kind, 'resource', 'combat wrecks are heavy solid sections');
assert.equal(bodies[0].routeBlocking, true, 'combat wrecks must block navigation');

const plan = planPointRoute({
  start: { x: 200, y: 700 },
  target: { x: 1100, y: 700 },
  asteroids: bodies,
  clearance: 60,
  width: field.width,
  height: field.height,
});
assert(plan.route.length > 2, 'a route crossing the wreck must detour around its hull');

const startingPosition = { ...wreck.position };
const impacts = resolveShieldCollisions(
  {
    position: { x: wreck.position.x - 8, y: wreck.position.y },
    headingRadians: 0,
    speed: 20,
    turnRateRadiansPerSecond: 0,
    angularThrust: 0,
    lateralThrust: 0,
  },
  { x: 20, y: 0 },
  bodies,
  { centerOffset: { x: 0, y: 0 }, radiusX: 24, radiusY: 18 },
  100000
);
assert(
  impacts.some((hit) => hit.asteroidId === wreck.id),
  'ship shields must collide with saved wreck'
);
syncSalvagePhysicsContacts(field);
assert.notDeepEqual(
  wreck.position,
  startingPosition,
  'wreck collision impulses reach saved position'
);

const { resolveCombatAsteroidContacts } = load('src/systems/combat/combat-asteroid-contacts.ts');
const { createCombatant } = load('src/systems/combat/strategic-combat-geometry.ts');
const { wreckCombatBody } = load('src/systems/combat/field-combat-arena.ts');
const vessel = {
  id: 'npc-contact',
  name: 'NPC',
  shipId: 'patrol-60m-variant-01',
  hullHp: 100,
  shieldHp: 100,
  weapons: [],
  combatSpeed: 120,
};
const nativeWreck = { ...wreckCombatBody(wreck), velocity: { x: 0, y: 0 } };
const start = { x: nativeWreck.position.x - 12, y: nativeWreck.position.y };
const npc = createCombatant(vessel, 'attacker', { ...field, attackerPosition: start });
npc.velocity = { x: 70, y: 0 };
resolveCombatAsteroidContacts(npc, { asteroids: [nativeWreck] });
assert(npc.position.x < start.x, 'combat solver pushes the NPC out of a wreck');
assert(npc.velocity.x > 0 && npc.velocity.x < 70, 'wreck mass slows but does not reverse the NPC');
assert(nativeWreck.velocity.x > 0, 'combat wreck receives the equal-and-opposite momentum');
const stationary = createCombatant(vessel, 'defender', { ...field, defenderPosition: start });
nativeWreck.velocity.x = 0;
resolveCombatAsteroidContacts(stationary, { asteroids: [nativeWreck] });
assert(stationary.position.x < start.x, 'solid wreck resolves overlap without impact speed');
const salvage = createSalvageFieldService({
  field,
  setup: { available: true, cargoCapacityTons: 100, yieldMultiplier: 1 },
  crewSkill: 10,
  collect: (_resource, requested) => requested,
});
salvage.inspectWreck(wreck.id);
const amountBefore = wreck.resources.reduce((sum, entry) => sum + entry.remainingAmount, 0);
const recovery = salvage.recoverResource(wreck.id, 'steel');
assert(recovery?.recovered > 0, 'inspected wreck permits actual resource recovery');
const amountAfter = wreck.resources.reduce((sum, entry) => sum + entry.remainingAmount, 0);
assert(amountAfter < amountBefore, 'recovery consumes finite saved wreck resources');

const local = source('src/systems/local-space/local-space-service.ts');
const wiring = source('src/app/game-controller-mining-runtime.ts');
const world = source('src/systems/operations/asteroid-field-world.ts');
const navigation = source('src/systems/local-space/local-space-wreck-navigation.ts');
const collisions = source('src/systems/local-space/local-space-wreck-contacts.ts');
assert.match(
  local,
  /additionalObstacles\?\.\(\)/,
  'mining local simulation reads dynamic wreck bodies'
);
assert.match(local, /onAdditionalObstacleContact/, 'mining contacts synchronize wreck motion');
assert.match(
  local,
  /pointWreckAwareRouteOptions\(this\.options, target, this\.shield\)/,
  'point navigation uses wreck obstacles'
);
assert.match(local, /applyFieldShipContacts\(/, 'local ship uses shared contact dispatch');
assert.match(collisions, /resolveLocalWreckContacts\(/, 'dispatch retains real wreck contacts');
const { applyFieldShipContacts } = load('src/systems/local-space/local-space-wreck-contacts.ts');
const sharedHits = [];
const liveBody = bodies[0];
const contactPose = {
  position: { x: liveBody.position.x - 8, y: liveBody.position.y },
  headingRadians: 0,
  velocity: { x: 20, y: 0 },
  speed: 20,
  turnRateRadiansPerSecond: 0,
  angularThrust: 0,
  lateralThrust: 0,
};
let synchronized = false;
applyFieldShipContacts(
  {
    snapshot: () => ({ shield: { currentHp: 100 } }),
    applyCollision: (impact) => sharedHits.push(impact),
  },
  contactPose,
  contactPose.velocity,
  [],
  bodies,
  { centerOffset: { x: 0, y: 0 }, radiusX: 24, radiusY: 18 },
  60,
  () => {
    synchronized = true;
  }
);
assert(sharedHits.some((hit) => hit.asteroidId === wreck.id));
assert(synchronized, 'shared contact dispatch synchronizes additional wreck bodies');
assert.match(
  wiring,
  /combatWreckPhysicsBodies\(location\.id\)/,
  'controller shares world wreck colliders'
);
assert.match(world, /syncSalvagePhysicsContacts\(field\)/, 'contact mutations persist to salvage');
assert.match(
  navigation,
  /navigationBodies\(instance, additional\)/,
  'route planner includes physical wrecks'
);
assert.match(collisions, /resolveShieldCollisions\(/, 'native shield collision solver is reused');
console.log('PASS recoverable combat wrecks are solid and route-blocking in local fields');
