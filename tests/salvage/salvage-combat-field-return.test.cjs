'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (name) => loadStandaloneTypeScriptModule(root, name);

const { generateSalvageField } = load('src/systems/salvage/salvage-field-generator.ts');
const { salvageFieldCombatArena } = load('src/systems/combat/field-combat-arena.ts');
const { salvageFieldPhysicsBodies } = load('src/systems/salvage/salvage-container-motion.ts');
const { finishSalvageCombat } = load('src/app/game-controller-salvage-combat-return.ts');

const field = generateSalvageField('wreck-test', 4242, 2);
const original = salvageFieldCombatArena(field);
const container = field.wrecks.find((part) => part.containerVariant);
const section = field.wrecks.find((part) => part.sectionVariant);
const debris = field.debris[0];
assert(container && section && debris, 'campaign generator must supply all native body types');
const sectionResourcesBefore = structuredClone(section.resources);
const sectionPhysicsBefore = structuredClone(
  salvageFieldPhysicsBodies(field).find((body) => body.id === section.id).physics
);

const remaining = original.asteroids
  .filter((part) => part.id !== container.id && part.id !== debris.id)
  .map((part) => ({ ...part, position: { ...part.position }, velocity: { ...part.velocity } }));
const sectionInCombat = remaining.find((part) => part.id === section.id);
assert(sectionInCombat);
sectionInCombat.position.x += 17;
sectionInCombat.position.y += 9;
sectionInCombat.velocity.x += 2.5;
sectionInCombat.rotation += 0.2;
sectionInCombat.rotation3d.x += 0.3;
sectionInCombat.rotation3d.y -= 0.15;

let playerSync;
let npcSynced = false;
const playerService = { syncCombatPose: (...args) => (playerSync = args) };
const npcService = { syncCombatPose: () => (npcSynced = true) };
const snapshot = {
  arena: { ...original, asteroids: remaining },
  attacker: {
    position: { x: 90, y: 200 },
    headingRadians: 0,
    velocity: { x: 20, y: -4 },
    shieldHp: 32,
    hullHp: 71,
  },
  defender: {
    id: 'npc-salvager',
    position: { x: 500, y: 700 },
    headingRadians: 1,
    speed: 12,
  },
};
finishSalvageCombat(field, playerService, npcService, snapshot);
assert(playerSync && npcSynced, 'both ship poses are restored to the local field');
assert.deepEqual(playerSync[4], { shieldHp: 32, hullHp: 71 });
assert.deepEqual(playerSync[5], { preserveWork: true, combatActive: false });
const salvageScene = fs.readFileSync(path.join(root, 'src/app/game-controller-salvage.ts'), 'utf8');
assert(salvageScene.includes('{ preserveWork: true, combatActive: true }'));
assert(!field.wrecks.some((part) => part.id === container.id), 'thrown container stays removed');
assert(!field.debris.some((part) => part.id === debris.id), 'thrown loose fragment stays removed');
const trackedSection = field.wrecks.find((part) => part.id === section.id);
assert(trackedSection, 'large section survives the battle');
assert.deepEqual(trackedSection.position, sectionInCombat.position);
assert.deepEqual(trackedSection.driftVelocity, sectionInCombat.velocity);
assert.deepEqual(trackedSection.resources, sectionResourcesBefore);
const restored = salvageFieldCombatArena(field);
assert(!restored.asteroids.some((part) => part.id === container.id || part.id === debris.id));
const restoredSection = restored.asteroids.find((part) => part.id === section.id);
assert.equal(restoredSection.rotation, sectionInCombat.rotation);
assert.equal(restoredSection.rotation3d.x, sectionInCombat.rotation3d.x);
assert.equal(restoredSection.rotation3d.y, sectionInCombat.rotation3d.y);
const restoredPhysics = salvageFieldPhysicsBodies(field).find(
  (body) => body.id === section.id
).physics;
assert.equal(restoredPhysics.mass, sectionPhysicsBefore.mass);
assert.equal(restoredPhysics.momentOfInertia, sectionPhysicsBefore.momentOfInertia);
assert.deepEqual(restoredPhysics.centerOfMassOffset, sectionPhysicsBefore.centerOfMassOffset);
console.log('PASS native wreck/debris removal and section motion survive combat return');
