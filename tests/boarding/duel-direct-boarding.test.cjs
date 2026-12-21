'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { createDuelBoardingEncounter } = load('src/ui/start/duel-boarding.ts');
const { createDefaultDuelDrafts, duelCombatant } = load('src/ui/start/duel-combatant-setup.ts');
const { crewDefinitions } = load('src/data/crew/crew-definitions.ts');
const { getShipDefinition } = load('src/systems/ships/index.ts');

const drafts = createDefaultDuelDrafts([crewDefinitions[0].id, crewDefinitions[0].id]);
const setups = drafts.map((draft, index) =>
  duelCombatant(index, draft, getShipDefinition(draft.shipId))
);
const encounter = createDuelBoardingEncounter(setups[0], setups[1], 17);
const snapshot = encounter.tactical.getSnapshot();
assert.equal(snapshot.outcome, 'active');
assert.equal(snapshot.activeTeam, 'player');
assert.equal(new Set(snapshot.units.map((unit) => unit.id)).size, snapshot.units.length);
for (const [index, team] of ['player', 'enemy'].entries()) {
  const units = snapshot.units.filter((unit) => unit.team === team);
  assert.equal(units.length, setups[index].boardingCrew.length);
  for (const [i, unit] of units.entries()) {
    const template = setups[index].boardingCrew[i];
    assert.equal(unit.name, template.name);
    assert.equal(unit.rangedSkill, template.rangedSkill);
    assert.equal(unit.weapon.id, template.weapon.id);
    assert(unit.q >= 0 && unit.r >= 0);
  }
}
assert.equal(encounter.tactical.restoreCheckpoint(snapshot), false);
const own = snapshot.units.filter((entry) => entry.team === 'player');
assert(own.length > 0);
assert.equal(encounter.tactical.retreat().units[0].withdrawn, true);
assert.equal(encounter.settle().outcome, own.length === 1 ? 'retreat' : 'active');
console.log('PASS direct duel boarding uses selected crews and isolated tactical state');

const defending = createDuelBoardingEncounter(setups[0], setups[1], 17, {
  mapId: 'wreck-reactor',
  playerAttacks: false,
});
const defense = defending.tactical.getSnapshot();
assert.equal(defense.map.id, 'wreck-reactor');
assert.equal(defense.allowRetreat, false);
assert.equal(defending.tactical.retreat().outcome, 'active');
assert(defense.map.extraction && defense.map.enemyEntry);

const soldier = setups[0].boardingCrew[0];
const other = setups[1].boardingCrew[0];
const draftsForFight = [
  { [soldier.id]: { rangedId: 'shotgun', meleeId: 'power_sword', armorColor: '#2255aa' } },
  { [other.id]: { rangedId: 'flamer', meleeId: 'chainsword_short', armorColor: '#993322' } },
];
const customized = createDuelBoardingEncounter(setups[0], setups[1], 17, {
  loadouts: draftsForFight,
});
const customUnits = customized.tactical.getSnapshot().units;
for (const [index, team] of ['player', 'enemy'].entries()) {
  const actual = customUnits.find((unit) => unit.team === team);
  const original = setups[index].boardingCrew[0];
  const choice = draftsForFight[index][original.id];
  assert.equal(actual.weapon.id, choice.rangedId);
  assert.equal(actual.meleeWeapon.id, choice.meleeId);
  assert.equal(actual.armorColor, choice.armorColor);
  assert.equal(actual.armor, original.armor);
  assert.equal(actual.rangedSkill, original.rangedSkill);
  assert.equal(setups[index].boardingCrew[0].armorColor, undefined);
  const unchanged = customUnits.find((unit) => unit.team === team && unit.id.endsWith(':crew-1'));
  assert.equal(unchanged.weapon.id, setups[index].boardingCrew[1].weapon.id);
}
draftsForFight[0][soldier.id].armorColor = '#ffffff';
assert.equal(customized.tactical.getSnapshot().units[0].armorColor, '#2255aa');
const invalid = createDuelBoardingEncounter(setups[0], setups[1], 17, {
  loadouts: [
    { [soldier.id]: { rangedId: 'bolt_pistol', meleeId: 'toString', armorColor: 'bad' } },
    {},
  ],
}).tactical.getSnapshot().units[0];
assert.equal(invalid.weapon.id, soldier.weapon.id);
assert.equal(invalid.meleeWeapon.id, soldier.meleeWeapon.id);
assert.equal(invalid.armorColor, undefined);
console.log('PASS individual PvP loadouts, color, isolation and validation');
