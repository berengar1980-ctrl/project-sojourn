'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (filename) => loadStandaloneTypeScriptModule(root, filename);
const { parseFleetBridgeSetup, applyFleetWeaponTuning } = load(
  'src/ui/start/fleet-bridge-config.ts'
);
const { newFleetBudgetDraft, prepareBudgetFleet, fleetTeamCost } = load(
  'src/ui/start/fleet-budget-roster.ts'
);
const { nativeWeaponDamage } = load('src/systems/combat/combat-native-damage.ts');
const draft = {
  ...newFleetBudgetDraft(),
  shipId: 'patrol-60m-player-01',
  weapons: ['weapon-railgun-1'],
};
const proposed = {
  budget: fleetTeamCost([draft]),
  map: 'empty',
  teams: [[draft], [draft]],
  seed: 777,
  weaponTuning: [
    {
      weaponId: 'weapon-railgun-1',
      shieldDamageMultiplier: 1.5,
      hullDamageMultiplier: 2,
      rangeMultiplier: 1.2,
      cooldownMultiplier: 0.5,
    },
  ],
};
const staged = parseFleetBridgeSetup(proposed);
assert.equal(staged.seed, 777);
const original = prepareBudgetFleet(staged.teams, staged.budget);
const old = structuredClone(original);
const tuned = applyFleetWeaponTuning(original, staged.weaponTuning);
assert.deepEqual(original, old);
for (const ship of tuned) {
  const part = ship.setup.weapons[0];
  const base = original[0].setup.weapons[0];
  assert.equal(nativeWeaponDamage(part).hullDamage, nativeWeaponDamage(base).hullDamage * 2);
  assert.equal(part.weapon.cooldownSeconds, base.weapon.cooldownSeconds * 0.5);
  assert.equal(part.weapon.rangeMeters, base.weapon.rangeMeters * 1.2);
  assert.equal(part.cost, base.cost);
}
assert.throws(() => parseFleetBridgeSetup({ ...proposed, budget: proposed.budget - 1 }));
assert.throws(() =>
  parseFleetBridgeSetup({
    ...proposed,
    weaponTuning: [{ weaponId: 'weapon-railgun-1', rangeMultiplier: -1 }],
  })
);
assert.throws(() => parseFleetBridgeSetup({ ...proposed, teams: [[], [draft]] }));
assert.throws(() => parseFleetBridgeSetup({ ...proposed, map: 'bad' }));
assert.throws(() => parseFleetBridgeSetup({ ...proposed, seed: -2 }));
assert.throws(() =>
  parseFleetBridgeSetup({ ...proposed, teams: [[{ ...draft, weapons: [null, 'bad'] }], [draft]] })
);
console.log('PASS staged configuration, validation and sandboxed weapon balance overrides');
