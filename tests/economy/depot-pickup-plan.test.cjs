'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { planDepotPickup } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/economy/depot-pickup-plan.ts'
);
const depot = 'logistics-depot-alpha';
const source = 'depot-stock:' + depot;
const pools = {
  ore: { physicalStocks: { [source]: 100 }, depotCostBasis: { [source]: 8000 } },
  parts: { physicalStocks: { [source]: 10 }, depotCostBasis: { [source]: 100 } },
};
const resources = [
  { id: 'ore', legality: 'legal' },
  { id: 'parts', legality: 'legal' },
];
const quote = (capacity, credits) => planDepotPickup(pools, resources, depot, capacity, credits);
assert.deepEqual(quote(100, 8000), [{ resourceId: 'ore', quantity: 100, cost: 8000 }]);
assert.deepEqual(quote(100, 4800), [{ resourceId: 'ore', quantity: 60, cost: 4800 }]);
assert.deepEqual(quote(100, 0), []);
assert.deepEqual(quote(20, 8000), [{ resourceId: 'ore', quantity: 20, cost: 1600 }]);
assert.deepEqual(quote(110, 8050), [
  { resourceId: 'ore', quantity: 100, cost: 8000 },
  { resourceId: 'parts', quantity: 5, cost: 50 },
]);
assert.equal(pools.ore.physicalStocks[source], 100);
console.log('PASS affordable partial pickup, capacity and shared budget');
