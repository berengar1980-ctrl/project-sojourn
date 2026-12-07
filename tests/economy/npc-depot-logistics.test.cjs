'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { createNpcDepotLogistics } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/economy/npc-depot-logistics.ts'
);
const { LOGISTICS_DEPOT_IDS } = loadStandaloneTypeScriptModule(root, 'src/core/logistics-depot.ts');
const { depotStockSource } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/economy/logistics-depot-transactions.ts'
);

const positions = Object.fromEntries(LOGISTICS_DEPOT_IDS.map((id, i) => [id, { x: i, y: 1 }]));
positions.market = { x: 0, y: 0 };
const markets = { snapshot: () => [{ locationId: 'market', entries: {} }] };
const resources = [{ id: 'ore', legality: 'legal' }];
const npcs = Array.from({ length: 11 }, (_, i) => ({
  id: 'freighter-' + i,
  role: 'freighter',
  locationId: 'market',
  credits: 1000,
  cargoCapacity: 20,
  cargo: {},
  workResourceIds: [],
}));
const pools = { ore: { physicalStocks: {}, depotCostBasis: {} } };
const service = createNpcDepotLogistics(pools, npcs, resources, markets, positions);
service.choose(npcs[0], 0);
const first = service.exportState();
assert.equal(npcs[0].autonomy?.pendingDestinationId, undefined);
assert.equal(first.leases.length, 6);
assert.equal(new Set(first.leases.map((lease) => lease.npcId)).size, 6);
for (const id of LOGISTICS_DEPOT_IDS) {
  assert.equal(first.leases.filter((lease) => lease.depotId === id).length, 2);
}
const lease = first.leases[0];
const npc = npcs.find((entry) => entry.id === lease.npcId);
const source = depotStockSource(lease.depotId);
npc.locationId = lease.depotId;
assert(service.choose(npc, 0)); // Empty depot: return to normal trade.
assert.equal(service.exportState().leases[0].remaining, 3);
pools.ore.physicalStocks[source] = 60;
pools.ore.depotCostBasis[source] = 300;
for (let i = 0; i < 3; i++) {
  npc.locationId = lease.depotId;
  assert(service.choose(npc, i));
  assert.equal(npc.cargo.ore, 20);
  assert.equal(service.exportState().leases.find((l) => l.npcId === npc.id).remaining, 2 - i);
  assert.equal(pools.ore.physicalStocks[source], 40 - i * 20);
  assert.equal(npc.credits, 1000 + i * 100);
  // Actual sale at the existing market adds 200; settlement repays the original 100.
  delete npc.cargo.ore;
  npc.credits += 200;
  service.settle(npc, 'ore', 20);
  assert.equal(npc.credits, 1100 + i * 100);
}
assert.equal(pools.ore.depotCostBasis[source], 0);
assert.equal(service.exportState().repaid[lease.depotId], 300);
npc.locationId = 'market';
service.choose(npc, 3);
const rotated = service.exportState();
assert.equal(rotated.leases.length, 6);
assert(!rotated.leases.some((l) => l.npcId === npc.id));
assert(rotated.leases.some((l) => !first.leases.some((old) => old.npcId === l.npcId)));
const restored = createNpcDepotLogistics(
  pools,
  npcs,
  resources,
  markets,
  positions,
  undefined,
  rotated
);
assert.deepEqual(restored.exportState(), rotated);
assert.equal(createNpcDepotLogistics(pools, npcs, resources, markets, {}), undefined);
assert.throws(() =>
  createNpcDepotLogistics(pools, npcs, resources, markets, positions, undefined, {
    ...rotated,
    leases: [...rotated.leases, rotated.leases[0]],
  })
);
console.log('PASS depot concessions, rotation, free pickup and deferred settlement');

const { depotSlotTargets } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/economy/npc-depot-capacity.ts'
);
const alpha = LOGISTICS_DEPOT_IDS[0];
const beta = LOGISTICS_DEPOT_IDS[1];
const alphaSource = depotStockSource(alpha);
const betaSource = depotStockSource(beta);
pools.ore.physicalStocks[alphaSource] = 200;
pools.ore.physicalStocks[betaSource] = 100;
let targets = depotSlotTargets(pools, npcs, {});
assert.equal(targets.extra[alpha], 2);
assert.equal(targets.extra[beta], 0);
service.choose(npcs[0], 4);
assert.equal(service.exportState().leases.length, 8);
assert.equal(service.exportState().leases.filter((l) => l.depotId === alpha).length, 4);
pools.ore.physicalStocks[alphaSource] = 130;
targets = depotSlotTargets(pools, npcs, targets.extra);
assert.equal(targets.extra[alpha], 2);
pools.ore.physicalStocks[alphaSource] = 0;
pools.ore.physicalStocks[betaSource] = 0;
service.choose(npcs[0], 5);
// Existing concessions remain until their normal completion.
assert.equal(service.exportState().leases.length, 8);

const worker = {
  id: 'miner',
  role: 'miner',
  locationId: alpha,
  credits: 100,
  cargoCapacity: 20,
  cargo: { ore: 20 },
  workResourceIds: ['ore'],
  lastWorkLocationId: alpha,
  marketIntel: {
    market: { locationId: 'market', observedDay: 0, entries: { ore: { price: 150 } } },
  },
};
const workerPools = { ore: { physicalStocks: {}, depotCostBasis: {} } };
const workerResources = [{ id: 'ore', legality: 'legal', basePrice: 100 }];
const workerPositions = { ...positions, market: { x: 10000, y: 0 } };
const workerMarket = {
  snapshot: () => [{ locationId: 'market', entries: { ore: { price: 150 } } }],
};
const workerService = createNpcDepotLogistics(
  workerPools,
  [...npcs, worker],
  workerResources,
  workerMarket,
  workerPositions
);
const startingCash = workerService.funds(alpha);
assert(workerService.deliverWorker(worker, 0));
const paid = worker.credits - 100;
assert(paid > 0);
assert.equal(workerService.funds(alpha), startingCash - paid);
assert.equal(workerPools.ore.physicalStocks[alphaSource], 20);
assert.equal(workerPools.ore.depotCostBasis[alphaSource], paid);
assert.equal(worker.cargo.ore, undefined);
assert.equal(workerService.deliverWorker(worker, 0), false);
assert.equal(workerService.debit(alpha, startingCash), false);
worker.cargo.ore = 20;
workerPositions.market = { x: 0, y: 1 };
assert.equal(workerService.deliverWorker(worker, 0), false);
assert.equal(worker.cargo.ore, 20);
console.log('PASS adaptive concession ceiling, hysteresis, funded NPC delivery and self-sale');

const travelFleet = Array.from({ length: 11 }, (_, i) => ({
  id: 'travel-' + i,
  role: 'freighter',
  locationId: 'market',
  credits: 1000,
  cargoCapacity: 20,
  cargo: {},
  workResourceIds: [],
}));
const travelPools = { ore: { physicalStocks: {}, depotCostBasis: {} } };
const travelService = createNpcDepotLogistics(
  travelPools,
  travelFleet,
  resources,
  markets,
  positions
);
travelService.choose(travelFleet[0], 0);
const firstLease = travelService.exportState().leases[0];
const traveller = travelFleet.find((ship) => ship.id === firstLease.npcId);
const travelSource = depotStockSource(firstLease.depotId);
travelPools.ore.physicalStocks[travelSource] = 20;
travelPools.ore.depotCostBasis[travelSource] = 100;
assert(travelService.choose(traveller, 6));
traveller.travel = { finalTargetId: firstLease.depotId };
const unlicensed = travelFleet.find(
  (ship) => !travelService.exportState().leases.some((entry) => entry.npcId === ship.id)
);
travelService.choose(unlicensed, 20);
assert(
  travelService
    .exportState()
    .leases.some((entry) => entry.npcId === traveller.id && entry.depotId === firstLease.depotId)
);
delete traveller.travel;
traveller.locationId = firstLease.depotId;
traveller.autonomy = {
  ...traveller.autonomy,
  phase: 'working',
  lastLocationId: firstLease.depotId,
  depotVisit: 'approach',
};
assert(travelService.transferAtDepot(traveller, 21));
assert.equal(traveller.cargo.ore, 20);
assert.equal(
  travelService.exportState().leases.find((entry) => entry.npcId === traveller.id).remaining,
  2
);
assert(travelService.finishDepotVisit(traveller));
console.log('PASS active pickup survives expiry during travel and local arrival');
