'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const data = loadStandaloneTypeScriptModule(root, 'src/data/economy/sector-npc-economy.ts');
const mapModule = loadStandaloneTypeScriptModule(root, 'src/data/maps/narrows-sector.ts');
const navigationModule = loadStandaloneTypeScriptModule(
  root,
  'src/systems/navigation/navigation-service.ts'
);
const sectorModule = loadStandaloneTypeScriptModule(root, 'src/systems/npcs/npc-sector-service.ts');
const ai = loadStandaloneTypeScriptModule(root, 'src/systems/npcs/npc-combat-ai.ts');
const engagementsModule = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/star-map-engagement-service.ts'
);
const components = loadStandaloneTypeScriptModule(
  root,
  'src/systems/ships/ship-component-service.ts'
);
const ships = loadStandaloneTypeScriptModule(root, 'src/systems/ships/ship-registry.ts');

const playerShip = ships.getShipDefinition('patrol-60m-variant-01');
assert(playerShip);
const navigation = navigationModule.createNavigationService(
  mapModule.narrowsSector,
  mapModule.narrowsSector.startLocationId,
  playerShip.navigation.cruiseSpeed * 1.4
);

const npcs = data.createSectorNpcEconomyStates();
const target = npcs.find((npc) => npc.job === 'freighter');
assert(target);
target.locationId = mapModule.narrowsSector.startLocationId;
target.aggression = 100;

const sector = sectorModule.createNpcSectorService(mapModule.narrowsSector, npcs, {
  getPlayerPosition: () => navigation.getSnapshot().currentPosition,
});

assert.equal(ai.npcDefenseReaction(target), 'flee');
target.aggression = 5;
assert.equal(ai.npcDefenseReaction(target), 'flee');
target.aggression = 100;

const weapon = components.getShipComponent('weapon', 'weapon1');
assert(weapon?.weapon);

const logs = [];
const engagements = engagementsModule.createStarMapEngagementService({
  navigation,
  sectorNpcs: sector,
  getPlayerShip: () => playerShip,
  getPlayerCombatant: () => ({
    id: 'player',
    name: playerShip.name,
    shipId: playerShip.id,
    shieldHp: 120,
    hullHp: 120,
    weapons: [weapon, weapon, weapon],
    hitChance: 0.95,
    dodgeChance: 0,
    damageMultiplier: 1.2,
    criticalChance: 0,
    cycleTimeMultiplier: 0.8,
  }),
  log: (message) => logs.push(message),
});

assert.equal(engagements.attackNpc(target.id), true);
assert.equal(navigation.getSnapshot().isPursuing, true);
assert.equal(sector.combatMode(target), 'flee');

for (let step = 0; step < 800 && !engagements.activePlayerCombat(); step += 1) {
  sector.tick(0.1);
  engagements.syncPlayerPursuitTarget();
  navigation.tick(0.1);
  engagements.tick(0.1);
}

assert(engagements.activePlayerCombat(), 'interception must transition into strategic combat');
assert.equal(sector.combatMode(target), 'engaged');
assert(logs.some((entry) => entry.includes('KAMPF BEGINNT')));

const combat = engagements.activePlayerCombat();
for (let step = 0; step < 1000 && !combat.getSnapshot().winner; step += 1) {
  engagements.tick(0.1);
}
assert(combat.getSnapshot().winner, 'strategic combat must resolve using mounted ship weapons');

engagements.finishPlayerCombat();
const localTarget = npcs.find((npc) => npc.id !== target.id && npc.hullHp > 0);
assert(localTarget, 'test requires a second live NPC for direct local-space engagement');
assert.equal(
  engagements.engageNpcNow(localTarget.id),
  true,
  'local-space attack must enter combat immediately without a star-map pursuit'
);
assert(engagements.activePlayerCombat(), 'direct local-space engagement must create combat');

console.log('PASS pursuit, direct local engagement, NPC reaction and strategic combat start');

// After the player's first duel, intervene in a second, still-running NPC fight.
const fieldNpcs = data
  .createSectorNpcEconomyStates()
  .filter((npc) => !npc.travel)
  .slice(0, 3);
assert.equal(fieldNpcs.length, 3);
const [pirate, civilian, firstEnemy] = fieldNpcs;
const fieldSector = sectorModule.createNpcSectorService(mapModule.narrowsSector, fieldNpcs, {
  getPlayerPosition: () => navigation.getSnapshot().currentPosition,
});
const field = engagementsModule.createStarMapEngagementService({
  navigation,
  sectorNpcs: fieldSector,
  getPlayerShip: () => playerShip,
  getPlayerCombatant: () => ({
    id: 'player',
    name: 'Player',
    shipId: playerShip.id,
    shieldHp: 120,
    hullHp: 120,
    weapons: [weapon],
    hitChance: 1,
    dodgeChance: 0,
    damageMultiplier: 1,
    criticalChance: 0,
    cycleTimeMultiplier: 1,
  }),
  fieldWitness: () => null,
  log: () => {},
});
const arena = {
  width: 4200,
  height: 2600,
  backdropSeed: 40,
  attackerPosition: { x: 1200, y: 1100 },
  defenderPosition: { x: 1500, y: 1100 },
  obstacles: [],
  asteroids: [],
};
assert(field.engageNpcsInArena(pirate.id, civilian.id, arena));
assert(field.engageNpcInArena(firstEnemy.id, arena));
field.activePlayerFleet().getActor(firstEnemy.id).hullHp = 0;
field.tick(0.08);
field.finishPlayerCombat();
const previous = field.activeNpcCombatSnapshots()[0];
assert(previous.elapsedSeconds > 0);
assert.equal(field.engageNpcInArena(pirate.id, { ...arena, backdropSeed: 41 }), false);
const entry = { ...arena, attackerPosition: { x: 2000, y: 1500 } };
assert(field.engageNpcInArena(pirate.id, entry));
assert.equal(field.activeNpcCombatSnapshots().length, 0);
const joined = field.activePlayerCombat();
const original = field.activePlayerFleet().duels[0];
assert.equal(joined.getParallelActor('defender'), original.getParallelActor('attacker'));
assert.equal(original.getSnapshot().elapsedSeconds, previous.elapsedSeconds);
assert.deepEqual(joined.getSnapshot().attacker.position, entry.attackerPosition);
assert.equal(joined.getSnapshot().defender.id, pirate.id);
field.tick(0.08);
assert(Math.abs(original.getSnapshot().elapsedSeconds - previous.elapsedSeconds - 0.08) < 1e-6);
assert(joined.getSnapshot().elapsedSeconds > 0);

original.getParallelActor('attacker').hullHp = 0;
field.tick(0.08);
assert.equal(joined.getSnapshot().winner, 'attacker');
assert.equal(joined.getSnapshot().outcomeReason, 'destruction');
field.finishPlayerCombat();
assert.equal(field.activePlayerCombat(), null);
assert.notEqual(fieldSector.combatMode(civilian), 'engaged');

// Two battles on the same local map must share one moving asteroid array.
const fieldLocation = mapModule.narrowsSector.locations[0].id;
const sharedNpcs = data
  .createSectorNpcEconomyStates()
  .filter((npc) => !npc.travel)
  .slice(0, 4);
for (const npc of sharedNpcs) npc.locationId = fieldLocation;
const sharedSector = sectorModule.createNpcSectorService(mapModule.narrowsSector, sharedNpcs, {
  getPlayerPosition: () => navigation.getSnapshot().currentPosition,
});
const sharedEngagements = engagementsModule.createStarMapEngagementService({
  navigation,
  sectorNpcs: sharedSector,
  fieldWitness: () => null,
  log: () => {},
});
const movingRock = {
  id: 'shared-motion-rock',
  kind: 'debris',
  position: { x: 3000, y: 1900 },
  velocity: { x: 100, y: 0 },
  radius: 12,
};
const sameField = () => ({ ...arena, asteroids: [structuredClone(movingRock)] });
assert(sharedEngagements.engageNpcsInArena(sharedNpcs[0].id, sharedNpcs[1].id, sameField()));
assert(sharedEngagements.engageNpcsInArena(sharedNpcs[2].id, sharedNpcs[3].id, sameField()));
sharedEngagements.tick(0.08);
const [one, two] = sharedEngagements.activeNpcCombatSnapshots();
assert.notStrictEqual(one.arena.asteroids, two.arena.asteroids);
assert.notStrictEqual(one.arena.asteroids[0], two.arena.asteroids[0]);
assert.deepEqual(one.arena.asteroids[0], two.arena.asteroids[0]);
assert(
  one.arena.asteroids[0].position.x > 3006 && one.arena.asteroids[0].position.x < 3009,
  'both engagements together integrate the asteroid exactly once'
);
const fieldView = sharedEngagements.fieldCombat(fieldLocation, arena.backdropSeed);
assert.notStrictEqual(fieldView.arena.asteroids, one.arena.asteroids);
assert.deepEqual(fieldView.arena.asteroids[0], one.arena.asteroids[0]);
