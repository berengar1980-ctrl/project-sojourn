'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { priceForDelivery } = load('src/systems/economy/logistics-depot-transactions.ts');
const { npcNetSaleUnitPrice } = load('src/systems/economy/npc-market-transactions.ts');
const { chooseWorkerDepotDelivery } = load('src/systems/economy/npc-depot-worker-delivery.ts');
const { LOGISTICS_DEPOT_IDS } = load('src/core/logistics-depot.ts');
const [alpha, beta, gamma] = LOGISTICS_DEPOT_IDS;
const resources = [{ id: 'ore', legality: 'legal', basePrice: 100 }];
const marketEntries = [
  { locationId: 'market', entries: { ore: { price: 120 } } },
  { locationId: 'other', entries: { ore: { price: 80 } } },
];
const markets = { snapshot: () => marketEntries };
const pools = { ore: { physicalStocks: { ['depot-stock:' + alpha]: 10000 } } };
const positions = {
  field: { x: 0, y: 0 },
  [alpha]: { x: 100, y: 0 },
  [beta]: { x: 2000, y: 0 },
  [gamma]: { x: 3000, y: 0 },
  market: { x: 1000, y: 0 },
};
const decision = [];
const options = { resources, markets, pools, positions, onDecision: (row) => decision.push(row) };
assert.equal(priceForDelivery({ ...options, depotId: alpha }, resources[0]), 90);
assert.equal(priceForDelivery({ ...options, depotId: beta }, resources[0]), 90);
marketEntries[1].entries.ore.price = 100;
assert.equal(priceForDelivery({ ...options, depotId: alpha }, resources[0]), 99);
marketEntries[1].entries.ore.price = 80;
function worker(role) {
  return {
    id: role,
    role,
    credits: 10000,
    cargoCapacity: 100,
    cargo: { ore: 100 },
    locationId: 'field',
    lastWorkLocationId: 'field',
    workResourceIds: ['ore'],
    marketIntel: {
      market: { locationId: 'market', observedDay: 0, entries: { ore: { price: 120 } } },
    },
  };
}
for (const role of ['miner', 'salvager', 'patrol']) {
  assert.equal(npcNetSaleUnitPrice({ role }, 100), 90);
  const near = worker(role);
  positions.market.x = 1000;
  assert(chooseWorkerDepotDelivery(near, options, 0));
  assert.equal(near.autonomy.pendingDestinationId, alpha);
  assert.equal(decision.at(-1).outcome, 'depot');
  positions.market.x = 100;
  const direct = worker(role);
  assert.equal(chooseWorkerDepotDelivery(direct, options, 0), false);
  assert.equal(decision.at(-1).outcome, 'market');
}
assert.equal(npcNetSaleUnitPrice({ role: 'freighter' }, 100), 100);
console.log('PASS sector-average depot margin and voluntary worker route decisions');
