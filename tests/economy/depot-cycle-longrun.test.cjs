'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { createNpcDepotLogistics } = load('src/systems/economy/npc-depot-logistics.ts');
const { LOGISTICS_DEPOT_IDS } = load('src/core/logistics-depot.ts');
const { depotStockSource } = load('src/systems/economy/logistics-depot-transactions.ts');
const { buyFromMarket, sellToMarket, npcNetSaleUnitPrice } = load(
  'src/systems/economy/npc-market-transactions.ts'
);

const alpha = LOGISTICS_DEPOT_IDS[0];
const source = depotStockSource(alpha);
const positions = Object.fromEntries(
  LOGISTICS_DEPOT_IDS.map((id, i) => [id, { x: 0, y: i * 2000 }])
);
positions.producer = { x: 10000, y: 0 };
positions.consumer = { x: 11000, y: 0 };
const market = (locationId, price, stock) => ({
  locationId,
  entries: { ore: { resourceId: 'ore', price, stock, demand: 0.5 } },
});
const entries = [market('producer', 100, 100000), market('consumer', 160, 0)];
const markets = {
  snapshot: () => entries,
  getMarket: (id) => entries.find((entry) => entry.locationId === id),
  getEntry: (id, resource) => markets.getMarket(id)?.entries[resource],
  recalculate: () => {},
};
const resources = [{ id: 'ore', legality: 'legal', basePrice: 100 }];
const pools = { ore: { physicalStocks: {}, depotCostBasis: {} } };
const npc = (id, role) => ({
  id,
  role,
  locationId: 'producer',
  credits: 100000,
  cargoCapacity: 40,
  normalCargoCapacity: 40,
  cargo: {},
  workResourceIds: ['ore'],
});
const freighters = Array.from({ length: 11 }, (_, i) => npc('freighter-' + i, 'freighter'));
const workers = Array.from({ length: 9 }, (_, i) =>
  npc('worker-' + i, i < 5 ? 'miner' : 'salvager')
);
const all = [...freighters, ...workers];
let logistics = createNpcDepotLogistics(pools, all, resources, markets, positions);
let extracted = 0;
let deliveries = 0;
let direct = 0;
let pickups = 0;
let ordinary = 0;
let peakSlots = 0;
let peakStock = 0;
let normalized = false;
const pickupIds = new Set();

function depotStock() {
  return Object.values(pools.ore.physicalStocks).reduce((sum, units) => sum + units, 0);
}

function validate() {
  const state = logistics.exportState();
  assert(state.leases.length <= 8);
  assert(freighters.length - state.leases.length >= 3);
  assert.equal(new Set(state.leases.map((lease) => lease.npcId)).size, state.leases.length);
  for (const id of LOGISTICS_DEPOT_IDS) {
    assert(state.leases.filter((lease) => lease.depotId === id).length <= 4);
    assert((pools.ore.depotCostBasis[depotStockSource(id)] ?? 0) >= 0);
  }
  assert(state.leases.every((lease) => lease.remaining >= 0 && lease.remaining <= 3));
  assert.equal(state.cash, undefined);
  assert(all.every((entry) => entry.credits >= 0));
  const aboard = all.reduce((sum, entry) => sum + (entry.cargo.ore ?? 0), 0);
  const onMarkets = entries.reduce((sum, entry) => sum + entry.entries.ore.stock, 0);
  assert.equal(depotStock() + aboard + onMarkets, 100000 + extracted);
  peakSlots = Math.max(peakSlots, state.leases.length);
  peakStock = Math.max(peakStock, depotStock());
  return state;
}

for (let day = 0; day < 180; day++) {
  // Repeated supply shocks followed by quiet periods. Travel is abstracted here;
  // the separate local-traffic test covers physical arrival and departure.
  if (day % 30 === 0) {
    for (const [i, worker] of workers.entries()) {
      worker.locationId = i === 8 ? 'consumer' : alpha;
      worker.lastWorkLocationId = worker.locationId;
      worker.cargo.ore = i === 8 ? 40 : 60;
      worker.cargoCapacity = 60;
      worker.marketIntel = {
        consumer: { locationId: 'consumer', observedDay: day, entries: { ore: { price: 160 } } },
      };
      extracted += worker.cargo.ore;
      const before = worker.cargo.ore;
      if (logistics.deliverWorker(worker, day)) {
        deliveries += before - (worker.cargo.ore ?? 0);
      } else {
        direct += sellToMarket(worker, markets, 'consumer', 'ore', day);
      }
      assert.equal(worker.cargo.ore, undefined);
    }
  }
  logistics.choose(freighters[0], day);
  validate();
  for (const ship of freighters) {
    ship.locationId = 'producer';
    logistics.choose(ship, day);
    const lease = logistics.exportState().leases.find((entry) => entry.npcId === ship.id);
    if (lease && (pools.ore.physicalStocks[depotStockSource(lease.depotId)] ?? 0) > 0) {
      ship.locationId = lease.depotId;
      logistics.choose(ship, day);
      const aboard = ship.cargo.ore ?? 0;
      if (aboard) {
        const gross = aboard * npcNetSaleUnitPrice(ship, 160);
        const moved = sellToMarket(ship, markets, 'consumer', 'ore', day);
        logistics.settle(ship, 'ore', moved, gross);
        pickups += moved;
        pickupIds.add(ship.id);
        continue;
      }
    }
    const bought = buyFromMarket(ship, markets, 'producer', 'ore', 40, day);
    ordinary += sellToMarket(ship, markets, 'consumer', 'ore', day);
    assert(bought >= 0);
  }
  const state = validate();
  if (day > 0 && day % 30 === 29) {
    assert.equal(depotStock(), 0, 'temporary backlog must clear in the quiet interval');
    assert.equal(state.leases.length, 6);
    normalized = true;
    logistics = createNpcDepotLogistics(
      pools,
      all,
      resources,
      markets,
      positions,
      undefined,
      state
    );
    assert.deepEqual(logistics.exportState(), state);
  }
}

assert(deliveries > 0 && direct > 0 && pickups > 0 && ordinary > 0);
assert.equal(deliveries, pickups);
assert.equal(extracted, deliveries + direct);
assert(peakSlots > 6 && peakSlots <= 8);
assert(normalized);
assert.equal(pools.ore.physicalStocks[source], 0);
console.log(
  'PASS controlled 180-day depot cycle',
  JSON.stringify({
    extracted,
    deliveries,
    direct,
    pickups,
    ordinary,
    peakSlots,
    peakStock,
    pickupShips: pickupIds.size,
  })
);
