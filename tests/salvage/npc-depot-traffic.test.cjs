'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const policyPath = 'src/systems/navigation/field-simulation-lod.ts';
const policy = loadStandaloneTypeScriptModule(root, policyPath);
const load = (file) => loadStandaloneTypeScriptModule(root, file, { [policyPath]: policy });
const { narrowsSector } = load('src/data/maps/narrows-sector.ts');
const { LOGISTICS_DEPOT_IDS, DEPOT_TRANSFER_SECONDS, depotTransferReady } = load(
  'src/core/logistics-depot.ts'
);
const { createLogisticsDepotField } = load('src/systems/salvage/logistics-depot-field.ts');
const { createNpcLocalSalvageService } = load('src/systems/npcs/npc-local-salvage-service.ts');
const { createNpcDepotLogistics } = load('src/systems/economy/npc-depot-logistics.ts');
const { depotStockSource } = load('src/systems/economy/logistics-depot-transactions.ts');
const { depotApproachPoint } = load('src/systems/npcs/npc-local-depot-worker.ts');
const { createSectorNpcEconomyStates } = load('src/data/economy/sector-npc-economy.ts');

const alpha = LOGISTICS_DEPOT_IDS[0];
const source = depotStockSource(alpha);
const location = narrowsSector.locations.find((entry) => entry.id === alpha);
const field = createLogisticsDepotField(location, 25);
const depot = field.wrecks.find((wreck) => wreck.id === alpha);
const positions = Object.fromEntries(LOGISTICS_DEPOT_IDS.map((id, i) => [id, { x: i, y: 1 }]));
positions.market = { x: 10000, y: 0 };
const markets = { snapshot: () => [{ locationId: 'market', entries: { ore: { price: 150 } } }] };
const resources = [{ id: 'ore', legality: 'legal', basePrice: 100 }];
const pools = { ore: { physicalStocks: {}, depotCostBasis: {} } };

function visitor(id, role) {
  return {
    id,
    name: id,
    role,
    job: role,
    shipId: 'salvage-100m-variant-01',
    locationId: alpha,
    credits: 3000000,
    cargoCapacity: 20,
    normalCargoCapacity: 20,
    cargo: {},
    workResourceIds: ['ore'],
    fuel: 155,
    fuelCapacity: 155,
    fuelUse: 0.88,
    hullHp: 82,
    hullMaxHp: 82,
    aggression: 20,
    workRiskPreference: 'safe',
    autonomy: {
      phase: 'working',
      secondsRemaining: 0,
      lastLocationId: alpha,
      wasTravelling: false,
      depotVisit: 'approach',
    },
    activityId: 'dock',
    activity: 'Wartet',
    successfulRuns: 0,
  };
}

const worker = visitor('delivery', 'miner');
const miner = createSectorNpcEconomyStates().find((npc) => npc.job === 'miner');
assert(miner);
worker.shipId = miner.shipId;
worker.hullHp = miner.hullHp;
worker.hullMaxHp = miner.hullMaxHp;
for (const direction of [-1, 1]) {
  const start = { x: depot.position.x + direction * 800, y: depot.position.y };
  assert.deepEqual(depotApproachPoint(start, depot), {
    x: depot.position.x + direction * (depot.radius + 105),
    y: depot.position.y,
  });
}
worker.cargo.ore = 20;
const freighters = Array.from({ length: 11 }, (_, i) => visitor('freighter-' + i, 'freighter'));
for (const npc of freighters) npc.locationId = 'market';
const logistics = createNpcDepotLogistics(
  pools,
  [...freighters, worker],
  resources,
  markets,
  positions
);

function visit(npc) {
  let transfers = 0;
  let departures = 0;
  let service;
  const options = {
    locationId: alpha,
    field,
    salvagers: [npc],
    recover: () => {
      throw new Error('Depot traffic must never salvage scenery');
    },
    depotTransfer: (entry) => {
      assert(depotTransferReady(service.ships[0], depot));
      assert(service.ships[0].workAccumulator >= DEPOT_TRANSFER_SECONDS);
      transfers++;
      return logistics.transferAtDepot(entry, 0);
    },
    depart: (entry) => {
      departures++;
      return logistics.finishDepotVisit(entry);
    },
  };
  service = createNpcLocalSalvageService(options);
  assert.equal(service.ships.length, 1);
  assert.equal(transfers, 0);
  for (let step = 0; step < 4000 && transfers === 0; step++) {
    policy.withFieldSimulationLod('abstract', () => service.tick(0.25));
  }
  assert.equal(transfers, 1, 'transfer must follow physical approach');
  assert.equal(npc.autonomy.depotVisit, 'departing');
  assert.equal(departures, 0);
  // Restore during departure. The persisted visit must not perform another transfer.
  service = createNpcLocalSalvageService({
    ...options,
    initialWorkers: structuredClone(service.ships),
  });
  for (let step = 0; step < 12000 && departures === 0; step++) {
    policy.withFieldSimulationLod('warm', () => service.tick(0.08));
  }
  assert.equal(departures, 1);
  assert.equal(transfers, 1);
  assert.equal(npc.autonomy.depotVisit, 'complete');
  assert.equal(service.ships.length, 0);
}

visit(worker);
assert.equal(worker.cargo.ore, undefined);
assert.equal(pools.ore.physicalStocks[source], 20);
assert(worker.credits > 3000000);
const lease = logistics.exportState().leases.find((entry) => entry.depotId === alpha);
const freighter = freighters.find((entry) => entry.id === lease.npcId);
const purchaseCost = pools.ore.depotCostBasis[source];
freighter.locationId = alpha;
visit(freighter);
assert.equal(freighter.cargo.ore, 20);
assert.equal(freighter.credits, 3000000 - purchaseCost);
assert.equal(pools.ore.physicalStocks[source], 0);
assert.equal(
  logistics.exportState().leases.find((entry) => entry.npcId === freighter.id).remaining,
  2
);
assert.equal(logistics.transferAtDepot(freighter, 0), false);
console.log(
  'PASS depot delivery and pickup use physical approach, transfer once and exit after restore'
);
