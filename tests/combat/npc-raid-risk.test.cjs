'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { raidOpportunity } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/npcs/npc-raid-risk.ts'
);
const { createConflictManager } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/fleet-conflict-manager.ts'
);
const pirate = {
  id: 'pirate',
  pirate: true,
  factionId: 'pirates',
  job: 'pirate',
  aggression: 75,
  hullHp: 200,
  locationId: 'field',
  cargo: {},
};
const miner = {
  id: 'miner',
  job: 'miner',
  hullHp: 60,
  locationId: 'field',
  cargo: { ferrite: 100 },
};
const drone = {
  id: 'security-drone:field',
  job: 'patrol',
  hullHp: 300,
  locationId: 'field',
  cargo: {},
};
assert(raidOpportunity(pirate, miner, []) > 0);
assert.equal(raidOpportunity(pirate, miner, [drone]), 0);
assert(raidOpportunity(pirate, miner, [{ ...drone, combatMovement: { mode: 'engaged' } }]) > 0);
assert(raidOpportunity(pirate, miner, [{ ...drone, locationId: 'other' }]) > 0);
assert.equal(raidOpportunity({ ...pirate, hullHp: 5 }, miner, []), 0);
assert(raidOpportunity(pirate, miner, []) > raidOpportunity(pirate, { ...miner, cargo: {} }, []));
const conflict = createConflictManager([
  { id: 'pirate', role: 'pirate', pirateGroup: 'pirates' },
  { id: 'miner', role: 'npc', civilianRole: 'miner' },
  { id: 'drone', role: 'drone' },
]);
assert.equal(conflict.isHostile('drone', 'pirate'), false);
assert.equal(conflict.isHostile('pirate', 'drone'), false);
conflict.recordAttack({ attackerId: 'pirate', victimId: 'miner', witnessedBy: [] });
assert.equal(conflict.isHostile('drone', 'pirate'), false);
conflict.recordAttack({ attackerId: 'pirate', victimId: 'miner', witnessedBy: ['drone'] });
assert.equal(conflict.isHostile('drone', 'pirate'), true);
assert.equal(conflict.isHostile('pirate', 'drone'), true);
