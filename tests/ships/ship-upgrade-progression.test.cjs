'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { getPlayerShipDefinitions } = load('src/systems/ships/ship-registry.ts');
const { shipWithUpgradeStage, shipModuleTierLimit, shipMineSlots } = load(
  'src/data/ships/ship-upgrade-rules.ts'
);
const { SHIP_COMPONENT_CATALOG } = load('src/data/ships/ship-component-catalog.ts');
const { createShipOwnershipService, shipUpgradePrice, stageCareerShipOwnership } = load(
  'src/systems/ships/ship-ownership-service.ts'
);
const { createShipLoadoutService, stageCareerShipLoadouts } = load(
  'src/systems/ships/ship-loadout-service.ts'
);
const { resolveShipGameplayStats } = load('src/systems/ships/ship-stats.ts');
const { fleetTeamError, fleetDraftCost, newFleetBudgetDraft } = load(
  'src/ui/start/fleet-budget-roster.ts'
);
for (const [type, catalog] of Object.entries(SHIP_COMPONENT_CATALOG)) {
  assert.deepEqual(
    [...new Set(catalog.map((part) => part.tier))].sort((a, b) => a - b),
    [1, 2, 3, 4, 5, 6, 7, 8, 9],
    type
  );
}
for (const role of ['patrol', 'mining', 'salvage', 'freighter']) {
  const ship = getPlayerShipDefinitions(role)[0];
  const loads = createShipLoadoutService();
  let credits = 0;
  const wallet = {
    takeCredits(amount) {
      if (credits < amount) return false;
      credits -= amount;
      return true;
    },
  };
  const owner = createShipOwnershipService(ship.id, wallet);
  const before = owner.snapshot();
  assert.equal(owner.upgrade(ship.id), null);
  assert.deepEqual(owner.snapshot(), before);
  const fitted = structuredClone(loads.get(ship));
  for (const stage of [1, 2, 3]) {
    const next = owner.resolve(ship.id);
    assert.equal(next.id, ship.id);
    assert.equal(next.sprite.assetUrl, ship.sprite.assetUrl);
    assert.equal(shipMineSlots(next), stage);
    assert.equal(shipModuleTierLimit(next), stage * 3);
    assert.equal(loads.canSetSlot(next, 'engine', 0, 'engine' + stage * 3), true);
    assert.equal(loads.canSetSlot(next, 'engine', 0, 'engine' + (stage * 3 + 1)), false);
    assert.equal(loads.canSetSlot(next, 'mine', stage - 1, 'mine-ion-1'), true);
    assert.equal(loads.canSetSlot(next, 'mine', stage, 'mine-ion-1'), false);
    assert.equal(loads.canSetSlot(next, 'hull', 0, 'hull1'), stage >= 2);
    assert.equal(loads.canSetSlot(next, 'armor', 0, 'armor-all-1'), stage === 3);
    assert.deepEqual(loads.get(next), fitted);
    if (stage < 3) {
      const price = shipUpgradePrice(next);
      credits = price;
      assert.equal(owner.upgrade(ship.id), price);
      assert.equal(credits, 0);
    }
  }
  assert.equal(owner.upgrade(ship.id), null);
  const final = owner.resolve(ship.id);
  assert(resolveShipGameplayStats(final).hullPoints > resolveShipGameplayStats(ship).hullPoints);
  assert(loads.setSlot(final, 'engine', 0, 'engine9'));
  assert(loads.setSlot(final, 'mine', 2, 'mine-ion-9'));
  const design = getPlayerShipDefinitions(role).find(
    (candidate) =>
      candidate.id !== ship.id && candidate.nominalLengthMeters === ship.nominalLengthMeters
  );
  if (design) {
    assert.equal(owner.changeDesign(ship.id, design.id, loads), true);
    assert.equal(owner.resolve(ship.id).id, ship.id);
    assert.equal(owner.resolve(ship.id).sprite.assetUrl, design.sprite.assetUrl);
    assert.equal(owner.resolve(ship.id).upgradeStage, 3);
    const beforeInvalid = owner.snapshot();
    assert.equal(owner.changeDesign(ship.id, 'missing-design', loads), false);
    assert.deepEqual(owner.snapshot(), beforeInvalid);
  }
  const restored = stageCareerShipOwnership(
    JSON.parse(JSON.stringify(owner.snapshot())),
    ship.id,
    wallet
  );
  const restoredLoads = stageCareerShipLoadouts(loads.snapshot(), [ship.id], restored.resolve);
  assert.deepEqual(restoredLoads.snapshot(), loads.snapshot());
  assert.equal(restored.resolve(ship.id).upgradeStage, 3);
  assert.equal(credits, 0);
}
const draft = newFleetBudgetDraft();
const budget = 1e9;
assert(fleetTeamError([{ ...draft, engineId: 'engine4' }], budget));
assert(fleetTeamError([{ ...draft, mines: ['', 'mine-ion-1'] }], budget));
assert(fleetTeamError([{ ...draft, armorId: 'armor-all-1', upgradeStage: 2 }], budget));
const refit = { ...draft, upgradeStage: 2, engineId: 'engine4', hullId: 'hull4' };
assert.equal(fleetTeamError([refit], budget), null);
assert(fleetDraftCost(refit) > fleetDraftCost(draft));
const stage3 = {
  ...draft,
  upgradeStage: 3,
  engineId: 'engine9',
  armorId: 'armor-all-9',
  mines: ['mine-ion-9', 'mine-ion-9', 'mine-ion-9'],
};
assert.equal(fleetTeamError([stage3], budget), null);
assert.equal(shipWithUpgradeStage(getPlayerShipDefinitions()[0], 3).upgradeStage, 3);
console.log(
  'PASS three-stage refit, slot gates, funds, loadout preservation, checkpoint and fleet validation'
);
