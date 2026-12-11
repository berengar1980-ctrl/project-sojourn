'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { nearestRaidPrey } = load('src/systems/npcs/npc-local-raid-target.ts');
const { rivalPirateGroups } = load('src/systems/npcs/npc-combat-ai.ts');
const actor = {
  id: 'actor',
  pirate: true,
  job: 'pirate',
  factionId: 'pirates',
  hullHp: 200,
  aggression: 90,
  locationId: 'field',
  cargo: {},
};
const rival = { ...actor, id: 'rival', factionId: 'pirates2', hullHp: 150 };
const freighter = {
  id: 'freighter',
  job: 'freighter',
  cargo: { ore: 200 },
  hullHp: 50,
  locationId: 'field',
};
const worker = { ...freighter, id: 'worker', job: 'miner', cargo: { ore: 10 } };
const npcs = [actor, rival, freighter, worker];
const ships = new Map(
  [actor, rival, freighter].map((npc) => [
    npc.id,
    { npcId: npc.id, position: { x: npc === actor ? 0 : 100, y: 0 } },
  ])
);
const pirate = ships.get(actor.id);
const miners = [{ npcId: worker.id, position: { x: 100, y: 0 } }];
const player = { x: 100, y: 0 };
const select = () =>
  nearestRaidPrey(ships, pirate, actor, npcs, miners, player, {
    strength: 100,
    cargoValue: 0,
  })?.id;
assert.equal(select(), 'freighter', 'valuable cargo outranks a rival at equal distance');
freighter.smugglingProtectionFaction = 'pirates';
assert.equal(select(), 'worker', 'paid protection excludes the freighter');
miners[0].inCombat = true;
assert.equal(select(), 'player');
actor.hullHp = 5;
assert.equal(select(), undefined, 'damaged raider declines unsafe targets');
actor.hullHp = 200;
console.log('PASS risk-aware local prey selection and target eligibility');

const { protectedFromPirate, npcAvailableForCombat } = load('src/systems/npcs/npc-combat-ai.ts');
const marked = { ...actor, factionId: undefined, pirateMark: 'black-tide' };
const canonical = { ...rival, factionId: 'pirates2' };
assert.equal(rivalPirateGroups(marked, canonical), false);
assert.equal(protectedFromPirate(marked, { smugglingProtectionFaction: 'pirates2' }), true);
assert.equal(protectedFromPirate(marked, {}), false);
assert.equal(npcAvailableForCombat({ hullHp: 100, combatMovement: {} }), false);
assert.equal(npcAvailableForCombat({ hullHp: 100, combatMovement: {} }, true), true);
