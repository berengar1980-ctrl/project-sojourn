'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { createPlayerTradeService } = load('src/systems/economy/player-trade-service.ts');
const { createEconomyMarketService } = load('src/systems/economy/market-service.ts');
const { createEconomySimulationService } = load(
  'src/systems/economy/economy-simulation-service.ts'
);
const { depotTransferReady } = load('src/core/logistics-depot.ts');
const { quoteDepotDelivery, deliverPlayerDepotCargo, depotStockSource } = load(
  'src/systems/economy/logistics-depot-transactions.ts'
);
const resources = [
  { id: 'ore', name: 'Ore', categoryId: 'raw', category: 'Raw', basePrice: 100, legality: 'legal' },
  {
    id: 'illegal',
    name: 'Illegal',
    categoryId: 'contraband',
    category: 'Illegal',
    basePrice: 100,
    legality: 'illegal',
  },
];
const markets = createEconomyMarketService([], resources);
const trade = createPlayerTradeService(markets, 1000);
trade.player.cargo.ore = { qty: 100, totalCost: 400, hiddenQty: 10 };
trade.player.cargo.illegal = { qty: 20, totalCost: 0 };
const simulation = createEconomySimulationService(markets, trade.player, resources, 7);
const options = {
  depotId: 'logistics-depot-alpha',
  role: 'mining',
  trade,
  markets,
  pools: simulation.pools,
  resources,
};
const before = simulation.getResourceTotal('ore');
const target = simulation.pools.ore.target;
const reserve = simulation.pools.ore.reserve;
const quote = quoteDepotDelivery(options);
assert.equal(quote.quantity, 90);
assert.equal(quote.payout, 90 * 90);
assert.deepEqual(deliverPlayerDepotCargo(options), quote);
assert.equal(trade.player.credits, 1000 + quote.payout);
assert.equal(trade.player.cargo.ore.qty, 10);
assert.equal(trade.player.cargo.ore.hiddenQty, 10);
assert.equal(trade.player.cargo.illegal.qty, 20);
assert.equal(simulation.getPhysicalStock('ore', depotStockSource(options.depotId)), 90);
assert.equal(simulation.getResourceTotal('ore'), before);
assert.equal(simulation.pools.ore.target, target);
assert.equal(simulation.pools.ore.reserve, reserve);
assert.equal(deliverPlayerDepotCargo(options), null);
assert.equal(deliverPlayerDepotCargo({ ...options, role: 'freighter' }), null);
assert.equal(deliverPlayerDepotCargo({ ...options, depotId: 'morrow-depot' }), null);
const checkpoint = JSON.parse(JSON.stringify(simulation.exportState()));
const restored = createEconomySimulationService(
  markets,
  trade.player,
  resources,
  7,
  [],
  checkpoint
);
assert.equal(restored.getPhysicalStock('ore', depotStockSource(options.depotId)), 90);
assert.equal(restored.pools.ore.depotCostBasis[depotStockSource(options.depotId)], quote.payout);
assert.equal(restored.getResourceTotal('ore'), before);
trade.player.cargo.ore = { qty: 100, totalCost: 0, hiddenQty: 10 };
assert.equal(quoteDepotDelivery(options).payout, quote.payout);
assert.equal(quoteDepotDelivery({ ...options, depotId: 'logistics-depot-beta' }).stock, 0);
const depot = { position: { x: 0, y: 0 }, radius: 110 };
assert(depotTransferReady({ position: { x: 215, y: 0 }, speed: 0 }, depot));
assert(!depotTransferReady({ position: { x: 500, y: 0 }, speed: 0 }, depot));
assert(!depotTransferReady({ position: { x: 215, y: 0 }, speed: 20 }, depot));
console.log(
  'PASS depot delivery preserves cargo accounting, stock-independent price, and restored stock'
);
