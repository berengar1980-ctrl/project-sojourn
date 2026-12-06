'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { buildDepotOverview } = loadStandaloneTypeScriptModule(
  root,
  'src/app/game-controller-depot-overview.ts'
);
const { LOGISTICS_DEPOT_IDS, PLAYER_DEPOT_APPLICANT } = loadStandaloneTypeScriptModule(
  root,
  'src/core/logistics-depot.ts'
);
const { depotSelectionDescription, depotRequestAvailable } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/map/star-map-depot-directory.ts'
);
const [alpha, beta, gamma] = LOGISTICS_DEPOT_IDS;
const locations = [
  { id: alpha, name: 'Alpha' },
  { id: beta, name: 'Beta' },
  { id: gamma, name: 'Gamma' },
  { id: 'ordinary-market', name: 'Market' },
];
const resources = [
  { id: 'ore', name: 'Erz' },
  { id: 'metal', name: 'Metall' },
];
const pools = {
  ore: { physicalStocks: { ['depot-stock:' + alpha]: 20, ['depot-stock:' + beta]: 15 } },
  metal: { physicalStocks: { ['depot-stock:' + alpha]: 35, market: 100 } },
};
const state = {
  serial: 4,
  lastWon: { [PLAYER_DEPOT_APPLICANT]: 4 },
  repaid: {},
  extraSlots: { [beta]: 1 },
  playerRequest: beta,
  leases: [],
};
const before = structuredClone({ pools, state });
let depots = buildDepotOverview(locations, resources, pools, state, 10);
assert.equal(depots.length, 3);
assert.equal(depots[0].stock, 55);
const amounts = depots[0].resources.map((resource) => resource.quantity);
assert.deepEqual(amounts, [20, 35]);
assert.equal(depots[1].stock, 15);
assert.equal(depots[1].slots, 3);
assert.equal(depots[1].playerState, 'waiting');
assert.equal(depotRequestAvailable({ depots, playerShip: { role: 'freighter' } }, alpha), false);
assert.equal(depots[2].stock, 0);
assert.deepEqual({ pools, state }, before, 'overview does not mutate the economic ledger');
delete state.playerRequest;
state.leases.push({
  depotId: beta,
  npcId: PLAYER_DEPOT_APPLICANT,
  remaining: 2,
  lastActivityDay: 8,
  lots: {},
});
depots = buildDepotOverview(locations, resources, pools, state, 10);
assert.equal(depots[1].playerState, 'licensed');
assert.equal(depots[1].remaining, 2);
assert.equal(depots[1].expiresIn, 5);
assert.equal(depots[1].occupiedSlots, 1);
assert.equal(depots[1].grantSerial, 4);
assert(depotSelectionDescription({ depots }, beta).includes('2/3 ENTNAHMEN'));
state.leases[0].lots.ore = { quantity: 5, cost: 50 };
depots = buildDepotOverview(locations, resources, pools, state, 10);
assert.equal(depots[1].outstanding, true);
assert.equal(depots[1].expiresIn, undefined);
assert(depotSelectionDescription({ depots }, beta).includes('OFFENE DEPOTFRACHT'));
state.leases[0].remaining = 0;
state.leases[0].lots = {};
depots = buildDepotOverview(locations, resources, pools, state, 10);
assert(depotRequestAvailable({ depots, playerShip: { role: 'freighter' } }, alpha));
assert(!depotRequestAvailable({ depots, playerShip: { role: 'miner' } }, alpha));
console.log('PASS depot stocks, concession status and remote applications');
