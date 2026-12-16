'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { fleetDraftCost, fleetTeamCost, fleetBudgetError, prepareBudgetFleet, newFleetBudgetDraft } =
  load('src/ui/start/fleet-budget-roster.ts');
const { getPlayerShipDefinition } = load('src/systems/ships/ship-registry.ts');
const { shipPurchasePrice } = load('src/systems/ships/ship-ownership-service.ts');
const { getShipComponent } = load('src/systems/ships/ship-component-service.ts');
const { createParallelNativeDuels } = load('src/systems/combat/parallel-native-duels.ts');
const { teamFleetStartPositions } = load('src/systems/combat/combat-field-spawns.ts');
const { createDuelArena, DUEL_MAPS } = load('src/systems/combat/duel-arena-presets.ts');
const draft = {
  ...newFleetBudgetDraft(),
  shipId: 'patrol-60m-player-01',
  weapons: ['weapon-railgun-1'],
};
const cost = fleetDraftCost(draft);
assert(cost > shipPurchasePrice(getPlayerShipDefinition(draft.shipId)));
const upgraded = { ...draft, weapons: ['weapon-railgun-2'] };
assert.equal(
  fleetDraftCost(upgraded) - cost,
  getShipComponent('weapon', 'weapon-railgun-2').cost -
    getShipComponent('weapon', 'weapon-railgun-1').cost
);
assert.equal(fleetTeamCost([draft, draft]), 2 * cost);
assert.equal(fleetBudgetError([[draft], [draft]], cost), null);
assert(fleetBudgetError([[draft], [draft]], cost - 1));
assert(fleetBudgetError([[draft], []], cost));
assert(fleetBudgetError([[draft], [draft]], Infinity));
assert(fleetBudgetError([[draft], Array(7).fill(draft)], 7 * cost));
assert.throws(() => prepareBudgetFleet([[draft], [draft]], cost - 1));
assert(fleetBudgetError([[draft], [{ ...draft, engineId: 'not-a-component' }]], cost));

function assertDistinctSpawns(roster) {
  for (const map of DUEL_MAPS) {
    const field = createDuelArena(map.id, 901);
    const placed = teamFleetStartPositions(field, roster);
    for (const [index, ship] of placed.entries()) {
      for (const other of placed.slice(index + 1)) {
        assert(
          Math.hypot(ship.position.x - other.position.x, ship.position.y - other.position.y) >= 70
        );
      }
    }
  }
}

for (const [a, b] of [
  [1, 1],
  [1, 6],
  [6, 1],
  [6, 6],
]) {
  const teams = [Array(a).fill(draft), Array(b).fill(upgraded)];
  const budget = Math.max(...teams.map(fleetTeamCost));
  const roster = prepareBudgetFleet(teams, budget);
  assert.equal(roster.length, a + b);
  assert.equal(new Set(roster.map((ship) => ship.id)).size, a + b);
  assert(roster.every((ship) => ship.id === ship.setup.id));
  const membership = new Map(roster.map((ship) => [ship.id, ship.team]));
  const arena = createDuelArena('empty', 901);
  const fleet = createParallelNativeDuels(teamFleetStartPositions(arena, roster), arena, 901);
  if (a === 6 && b === 6) assertDistinctSpawns(roster);
  assert.equal(fleet.fieldActors().length, a + b);
  for (const ship of roster) {
    const targets = fleet.hostileTargets(ship.id);
    assert(targets.length > 0);
    assert(targets.every((id) => membership.get(id) !== ship.team));
  }
  for (let step = 0; step < 12; step++) {
    fleet.advance(0.08);
    for (const link of fleet.getSnapshot().engagements) {
      assert.notEqual(membership.get(link.sourceId), membership.get(link.targetId));
    }
  }
  assert.equal(fleet.fieldActors().length, a + b);
}
console.log(
  'PASS canonical prices, budget limits, unique instances and native team hostility through 6v6'
);
