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
const restored = createNpcDepotLogistics(pools, npcs, resources, markets, positions, undefined, rotated);
assert.deepEqual(restored.exportState(), rotated);
assert.equal(createNpcDepotLogistics(pools, npcs, resources, markets, {}), undefined);
assert.throws(() =>
  createNpcDepotLogistics(pools, npcs, resources, markets, positions, undefined, {
    ...rotated,
    leases: [...rotated.leases, rotated.leases[0]],
  })
);
console.log('PASS depot concessions, rotation, free pickup and deferred settlement');
