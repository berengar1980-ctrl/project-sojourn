'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const {
  atlasCell,
  FACTION_INSIGNIAS,
  DEFAULT_PLAYER_INSIGNIA,
  npcInsignia,
  validateInsignia,
  validateTeamInsignias,
} = load('src/core/ship-insignia.ts');
const { createPlayerProfile, snapshotPlayerProfile, withPlayerShipName } = load(
  'src/core/player-profile.ts'
);
const { createSectorNpcEconomyStates } = load('src/data/economy/sector-npc-economy.ts');
const { npcCombatant } = load('src/systems/combat/npc-combatant-setup.ts');
const { newFleetBudgetDraft, prepareBudgetFleet } = load('src/ui/start/fleet-budget-roster.ts');
const { podRecoveryRoster } = load('src/app/pod-recovery-fleet.ts');
const { factionDefinitions } = load('src/data/factions/faction-manifest.ts');
const { createDuelArena } = load('src/systems/combat/duel-arena-presets.ts');
const { createParallelNativeDuels } = load('src/systems/combat/parallel-native-duels.ts');

const asset = fs.readFileSync(path.join(root, 'public/factions/insignias.png'));
assert.equal(asset.toString('hex', 0, 8), '89504e470d0a1a0a');
assert.equal(asset.readUInt32BE(16), 1280);
assert.equal(asset.readUInt32BE(20), 1280);
assert.equal(asset.readUInt8(25), 6, 'atlas has RGBA');
assert.equal(FACTION_INSIGNIAS.pirates.symbol, 0);
assert.equal(FACTION_INSIGNIAS.pirates2.symbol, 1);
assert.deepEqual(atlasCell(FACTION_INSIGNIAS.terran_directorate.symbol), { x: 512, y: 896 });
assert.equal(new Set(Object.values(FACTION_INSIGNIAS).map((mark) => mark.symbol)).size, 7);
for (const faction of factionDefinitions) assert(FACTION_INSIGNIAS[faction.id]);

for (const invalid of [
  null,
  { symbol: -1, color: '#ffffff' },
  { symbol: 100, color: '#ffffff' },
  { symbol: 1.5, color: '#ffffff' },
  { symbol: 24, color: 'red' },
]) {
  assert.throws(() => validateInsignia(invalid));
}
const base = { portraitId: 1, captainName: 'Test', shipName: 'Nebel' };
const choice = { symbol: 49, color: '#aabbcc' };
const profile = createPlayerProfile({ ...base, insignia: choice });
assert.deepEqual(profile.insignia, choice);
assert.deepEqual(createPlayerProfile(base).insignia, DEFAULT_PLAYER_INSIGNIA);
const saved = snapshotPlayerProfile(profile);
assert.notStrictEqual(saved.insignia, profile.insignia);
assert.deepEqual(createPlayerProfile(JSON.parse(JSON.stringify(saved))).insignia, choice);
assert.deepEqual(
  withPlayerShipName({ id: 'later', name: 'Other' }, profile, 'initial').insignia,
  choice
);

const fleet = createSectorNpcEconomyStates();
for (const npc of fleet) {
  const mark = npcInsignia(npc);
  assert.deepEqual(npcCombatant(npc).insignia, mark);
  const expected = npc.pirate
    ? npc.factionId
    : npc.job === 'patrol'
      ? 'terran_directorate'
      : npc.tradeCharter && npc.tradeCharter !== 'independent'
        ? npc.tradeCharter
        : 'free_traders';
  assert.deepEqual(mark, FACTION_INSIGNIAS[expected]);
}
assert.deepEqual(npcInsignia({ job: 'pirate' }), FACTION_INSIGNIAS.corsairs);
assert.throws(() => validateTeamInsignias([choice, { ...choice, color: '#123456' }]));

const marks = [choice, { symbol: 50, color: '#ee6655' }];
const draft = newFleetBudgetDraft();
const roster = prepareBudgetFleet(
  [
    [draft, draft],
    [draft, draft],
  ],
  1e9,
  marks
);
for (const ship of roster) assert.deepEqual(ship.setup.insignia, marks[ship.team === 'a' ? 0 : 1]);
const battle = createParallelNativeDuels(roster, createDuelArena('empty', 123), 123);
const snapshot = battle.getSnapshot();
const actors = [...snapshot.duels, ...snapshot.supporters].flatMap((duel) => [
  duel.attacker,
  duel.defender,
]);
for (const ship of roster) {
  assert(actors.some((actor) => actor.id === ship.id));
  for (const actor of actors.filter((item) => item.id === ship.id))
    assert.deepEqual(actor.insignia, ship.setup.insignia);
}
const reserved = new Set(Object.values(FACTION_INSIGNIAS).map((mark) => mark.symbol));
const rescueSymbols = new Set();
const rescueColors = new Set();
for (let seed = 0; seed < 100; seed++) {
  const rescue = podRecoveryRoster(seed);
  const [first, second] = ['a', 'b'].map((team) => {
    const ships = rescue.filter((ship) => ship.team === team);
    assert.equal(ships.length, team === 'a' ? 5 : 6);
    const mark = validateInsignia(ships[0].setup.insignia);
    assert(!reserved.has(mark.symbol), 'Permanent faction symbols remain exclusive');
    for (const ship of ships) assert.deepEqual(ship.setup.insignia, mark);
    rescueSymbols.add(mark.symbol);
    rescueColors.add(mark.color);
    return mark;
  });
  assert.notEqual(first.symbol, second.symbol);
  assert.notEqual(first.color, second.color);
  assert.deepEqual(rescue, podRecoveryRoster(seed));
}
assert(rescueSymbols.size > 20, 'Mission seeds produce varied symbols');
assert(rescueColors.size > 4, 'Mission seeds produce varied colors');

console.log(
  'PASS faction atlas, validated player profile, NPC affiliation, team and rescue fleet insignia'
);
