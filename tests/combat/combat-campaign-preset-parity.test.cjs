'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const presets = load('src/ui/start/campaign-combat-preset.ts');
const { scenarioArrivals } = load('src/ui/start/fleet-scenario-npcs.ts');
const { npcCombatant } = load('src/systems/combat/npc-combatant-setup.ts');
const { createFleetScenarioRoster } = load('src/ui/start/fleet-scenario-roster.ts');

function combatValues(setup) {
  const { id, name, boardingCrew, radioCrew, ...values } = setup;
  assert(id && name);
  return {
    ...values,
    boardingCrew: boardingCrew?.map((unit) => ({ ...unit, id: '', name: '' })),
    radioCrew: radioCrew?.map((member) => ({ ...member, id: '' })),
  };
}

for (const template of presets.campaignCombatPresets()) {
  const npc = presets.campaignCombatPreset(template.id);
  const expected = npcCombatant(npc);
  assert(expected, template.id);
  const draft = presets.campaignPresetDraft(template.id);
  const group =
    template.id === presets.SECURITY_DRONE_PRESET_ID
      ? 'drone'
      : template.pirate
        ? template.factionId === 'pirates'
          ? 'pirates-yellow'
          : 'pirates-red'
        : 'npc';
  const [arrival] = scenarioArrivals(
    [{ id: 'test-' + template.id, name: template.name, group, draft, arrivalSeconds: 0 }],
    'greyrock-belt'
  );
  const assignedCrew = arrival.npc.npcCrew;
  assert(Array.isArray(assignedCrew), 'FleetCombat roster assigned before combat');
  if (group === 'drone') assert.equal(assignedCrew.length, 0);
  else assert.equal(assignedCrew[0].id, arrival.npc.id);
  const fleet = npcCombatant(arrival.npc);
  if (group !== 'drone') {
    assert.equal(fleet.radioCrew[0].id, arrival.npc.id);
    assert.equal(fleet.radioCrew[0].captain, true);
    assert(
      fleet.radioCrew.every((member) =>
        assignedCrew.some((crewMember) => crewMember.id === member.id)
      )
    );
  }
  assert.deepEqual(combatValues(fleet), combatValues(expected), template.id + ' FleetCombat');
}
const roster = createFleetScenarioRoster([
  { group: 'drone', initial: 2, joining: 1, afterSeconds: 20 },
  { group: 'pirates-yellow', initial: 4, joining: 0, afterSeconds: 0 },
  { group: 'pirates-red', initial: 4, joining: 0, afterSeconds: 0 },
  { group: 'npc', initial: 3, joining: 0, afterSeconds: 0 },
]);
assert(roster.filter((ship) => ship.group !== 'player').every((ship) => ship.draft.campaignNpcId));
for (const ship of roster.filter((entry) => entry.group === 'drone')) {
  assert.equal(ship.draft.shipId, '24m-security-drone');
  assert.equal(ship.draft.armorId, 'armor-all-3');
  assert.equal(ship.draft.engineId, 'engine3');
  assert.equal(ship.draft.sensorId, 'sensor3');
}
for (const ship of roster.filter((entry) => entry.group === 'pirates-yellow')) {
  assert.notEqual(presets.campaignCombatPreset(ship.draft.campaignNpcId).pirateClass, 'marauder');
}
console.log('PASS campaign combat presets are identical in FleetCombat');

const { createCombatant } = load('src/systems/combat/strategic-combat-geometry.ts');
const damagedNpc = presets.campaignCombatPreset(presets.campaignCombatPresets()[0].id);
const healthy = npcCombatant(damagedNpc);
damagedNpc.hullHp = Math.max(1, Math.floor(healthy.hullHp * 0.4));
const damaged = npcCombatant(damagedNpc);
assert.equal(damaged.hullMaxHp, healthy.hullMaxHp, 'damage cannot shrink the hull definition');
assert.equal(damaged.hullHp, damagedNpc.hullHp);
const actor = createCombatant(damaged, 'attacker', { width: 1800, height: 1200 });
assert.equal(actor.hullMaxHp, healthy.hullMaxHp);
assert.equal(actor.hullHp, damagedNpc.hullHp);
assert.equal(actor.subsystems.maximum, healthy.hullMaxHp);
