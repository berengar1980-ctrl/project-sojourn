'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const playerTradeModule = load('src/systems/economy/player-trade-service.ts');
const { createPlayerTradeService } = playerTradeModule;
const { createNpcDepotLogistics } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/economy/npc-depot-logistics.ts',
  { 'src/systems/economy/player-trade-service.ts': playerTradeModule }
);
const { LOGISTICS_DEPOT_IDS, PLAYER_DEPOT_APPLICANT } = load('src/core/logistics-depot.ts');
const { depotStockSource } = load('src/systems/economy/logistics-depot-transactions.ts');
const positions = Object.fromEntries(LOGISTICS_DEPOT_IDS.map((id, i) => [id, { x: i, y: 1 }]));
positions.market = { x: 0, y: 0 };
const marketEntry = { stock: 100, price: 100, demand: 100, production: 0 };
const markets = {
  snapshot: () => [{ locationId: 'market', entries: { ore: marketEntry } }],
  getEntry: (id, resource) => (id === 'market' && resource === 'ore' ? marketEntry : undefined),
  recalculate() {},
};
const trade = createPlayerTradeService(markets, 1000);
const resources = [{ id: 'ore', legality: 'legal', basePrice: 100 }];
const npcs = Array.from({ length: 11 }, (_, i) => ({
  id: 'freighter-' + i,
  role: 'freighter',
  locationId: 'market',
  credits: 1000,
  cargoCapacity: 20,
  cargo: {},
  workResourceIds: [],
}));
const alpha = LOGISTICS_DEPOT_IDS[0];
const source = depotStockSource(alpha);
const pools = { ore: { physicalStocks: { [source]: 60 }, depotCostBasis: { [source]: 3000 } } };
const service = createNpcDepotLogistics(
  pools,
  npcs,
  resources,
  markets,
  positions,
  undefined,
  undefined,
  trade.player
);
assert.equal(service.player.quote(alpha, 20).action, 'register');
service.choose(npcs[0], 0);
const beforeRequest = service.exportState();
assert(service.player.request(alpha, 0));
let checkpoint = service.exportState();
assert.equal(checkpoint.leases.length, 6);
assert.equal(checkpoint.playerRequest, alpha);
assert.deepEqual(checkpoint.leases, beforeRequest.leases);
assert.equal(service.player.request(LOGISTICS_DEPOT_IDS[1], 0), false);
const day = 7;
service.choose(npcs[0], day);
checkpoint = service.exportState();
const lease = checkpoint.leases.find((entry) => entry.npcId === PLAYER_DEPOT_APPLICANT);
assert(lease, 'player gets the first available slot rather than entering the lottery');
assert.equal(lease.depotId, alpha);
assert.equal(lease.remaining, 3);
assert.equal(checkpoint.leases.length, 6);
assert.equal(service.player.quote(alpha, 20).quantity, 20);
assert.equal(service.player.quote(alpha, 20).cargoCost, 1000);
assert.equal(service.player.execute(alpha, 20, day, trade).action, 'pickup');
assert.equal(trade.player.cargo.ore.qty, 20);
assert.equal(trade.player.credits, 0);
assert.equal(trade.player.cargo.ore.totalCost, 1000);
assert.equal(service.exportState().repaid[alpha], 1000);
assert.equal(pools.ore.physicalStocks[source], 40);
assert.equal(service.player.quote(alpha, 20).eligible, false);
checkpoint = service.exportState();
const restored = createNpcDepotLogistics(
  pools,
  npcs,
  resources,
  markets,
  positions,
  undefined,
  checkpoint,
  trade.player
);
assert.deepEqual(restored.exportState(), checkpoint);
const sale = trade.sell('market', 'ore', 20, 0);
assert.equal(sale.creditsDelta, 2100);
assert.equal(sale.realizedProfit, 1100);
assert.equal(trade.player.credits, 2100);
assert.equal(restored.exportState().repaid[alpha], 1000);
assert.equal(restored.exportState().cash, undefined);
assert.equal(restored.player.quote(alpha, 20).remaining, 2);
assert(restored.player.execute(alpha, 20, day, trade));
assert(trade.removeCargo('ore', 20));
assert.equal(trade.player.credits, 1100);
assert.equal(restored.player.quote(alpha, 20).action, 'pickup');
assert.equal(restored.exportState().repaid[alpha], 2000);
assert.equal(restored.player.hasOutstanding(), false);
assert.equal(restored.player.quote(alpha, 20).remaining, 1);
assert.equal(restored.player.request(alpha, day), false);
assert(restored.player.execute(alpha, 20, day, trade));
assert.equal(restored.player.request(alpha, day), false);
trade.sell('market', 'ore', 20, 0);
assert(restored.player.request(alpha, day));
assert.equal(restored.player.quote(alpha, 20).remaining, 3);
const renewed = restored.exportState();
const legacy = structuredClone(renewed);
legacy.cash = { [alpha]: 12345 };
const migrated = createNpcDepotLogistics(
  pools,
  npcs,
  resources,
  markets,
  positions,
  undefined,
  legacy,
  trade.player
);
assert.equal(migrated.exportState().cash, undefined);
assert.deepEqual(migrated.exportState(), renewed);
pools.ore.physicalStocks[source] = 100;
pools.ore.depotCostBasis[source] = 8000;
trade.player.credits = 480;
assert.equal(migrated.player.quote(alpha, 100).quantity, 6);
assert.equal(migrated.player.quote(alpha, 100).cargoCost, 480);
assert(migrated.player.execute(alpha, 100, day, trade));
assert.equal(trade.player.credits, 0);
assert.equal(trade.player.cargo.ore.qty, 6);
assert.equal(pools.ore.physicalStocks[source], 94);
assert.equal(pools.ore.depotCostBasis[source], 7520);
console.log('PASS priority concession, prepaid cargo, loss, renewal and save/restore');
