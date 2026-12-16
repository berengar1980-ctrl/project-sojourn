'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { createSectorNpcEconomyStates } = load('src/data/economy/sector-npc-economy.ts');
const { getShipDefinition } = load('src/systems/ships/ship-registry.ts');
const { crewCapacity } = load('src/systems/crew/crew-performance.ts');
const { npcCombatSkill } = load('src/core/npc-types.ts');
const { tryNpcHullUpgrade, ensureNpcInstalledComponents } = load(
  'src/systems/npcs/npc-upgrade-service.ts'
);
const { equipSecurityDroneMk3 } = load('src/systems/ships/security-drone-weapon-loadout.ts');

const roster = createSectorNpcEconomyStates();
for (const npc of roster) {
  const members = npc.npcCrew;
  const captain = members[0];
  assert.equal(members.length, crewCapacity(getShipDefinition(npc.shipId)));
  assert.equal(captain.id, npc.id);
  assert.equal(captain.name, npc.name);
  assert.equal(captain.skills.piloting, npcCombatSkill(npc));
  assert.equal(new Set(members.map((member) => member.id)).size, members.length);
  for (const member of members) {
    assert.deepEqual(member.skills, captain.skills);
    assert.deepEqual(member.combatSkills, captain.combatSkills);
    assert.deepEqual(member.personalEquipment, captain.personalEquipment);
  }
  assert.notStrictEqual(members[1].skills, captain.skills);
}
const npc = roster.find((member) => member.job === 'freighter');
npc.successfulRuns = 30;
npc.credits = 1000000000;
const oldShipId = npc.shipId;
const oldCrew = npc.npcCrew;
assert(tryNpcHullUpgrade(npc));
assert.notEqual(npc.shipId, oldShipId);
assert.strictEqual(npc.npcCrew, oldCrew, 'existing crew stays on the upgraded hull');
assert.equal(npc.npcCrew.length, crewCapacity(getShipDefinition(npc.shipId)));
delete npc.npcCrew;
ensureNpcInstalledComponents(npc);
assert.equal(npc.npcCrew[0].id, npc.id, 'legacy roster repaired before combat');

const drone = roster.find((member) => member.job === 'patrol');
equipSecurityDroneMk3(drone);
assert.deepEqual(drone.npcCrew, [], 'uncrewed drone assignment clears copied crew');
console.log('PASS NPC crew assigned at spawn, hull upgrade, legacy recovery and drone conversion');
