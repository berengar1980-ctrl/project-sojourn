'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const tradeModule = load('src/systems/economy/player-trade-service.ts');
const { createPlayerTradeService } = tradeModule;
const freightPath = 'src/systems/operations/freight-contract-service.ts';
const transferPath = 'src/systems/economy/player-resource-transfer.ts';
const replacements = {
  [transferPath]: load(transferPath),
  'src/systems/economy/player-trade-service.ts': tradeModule,
};
const { FreightContractService } = loadStandaloneTypeScriptModule(root, freightPath, replacements);
const reputationModule = load('src/systems/reputation/faction-reputation-service.ts');
const { createFactionReputationService } = reputationModule;
const { createEconomyMarketService } = load('src/systems/economy/market-service.ts');
const { economyResources } = load('src/data/economy/economy-resources.ts');
const { sectorPorts } = load('src/data/ports/sector-ports.ts');
const { narrowsSector } = load('src/data/maps/narrows-sector.ts');
const { freightMarkup } = load('src/ui/operations/freight-contract-markup.ts');

function fixture() {
  const markets = createEconomyMarketService(sectorPorts, economyResources);
  const trade = createPlayerTradeService(markets);
  const reputation = createFactionReputationService(['veylan', 'mercator']);
  const candidates = markets.snapshot().filter((market) => market.entries.medical);
  const [source, target] = candidates;
  const offer = {
    id: 'test',
    sourceId: source.locationId,
    targetId: target.locationId,
    resourceId: 'medical',
    tons: 8,
    reward: 300,
    faction: 'veylan',
    kind: 'contract',
  };
  const saved = {
    version: 1,
    day: 0,
    offers: [offer],
    active: null,
    closed: [],
    trackedId: null,
    lastOutcome: null,
  };
  const options = {
    markets,
    trade,
    reputation,
    npcs: [],
    civilianPorts: new Set([source.locationId, target.locationId]),
    pirateAvailable: () => false,
    notice() {},
  };
  return { options, offer, saved, source, target };
}

{
  const { options, offer, saved, source, target } = fixture();
  const freight = new FreightContractService(options, saved);
  const before = source.entries.medical.stock + target.entries.medical.stock;
  assert.equal(freight.accept(offer.id, source.locationId, 7), false);
  assert(freight.accept(offer.id, source.locationId, 100));
  assert.equal(freight.accept(offer.id, source.locationId, 100), false);
  assert.equal(source.entries.medical.stock + target.entries.medical.stock + 8, before);
  const credits = options.trade.player.credits;
  const checkpoint = JSON.parse(JSON.stringify(freight.exportState()));
  const restored = new FreightContractService(options, checkpoint);
  assert.equal(restored.deliver(source.locationId), false);
  assert(restored.deliver(target.locationId));
  assert.equal(restored.deliver(target.locationId), false);
  assert.equal(options.trade.player.credits, credits + 300);
  assert.equal(options.reputation.score('veylan'), 5);
  assert.equal(options.reputation.score('mercator'), -5);
  assert.equal(source.entries.medical.stock + target.entries.medical.stock, before);
}
{
  const { options, offer, saved, source, target } = fixture();
  const freight = new FreightContractService(options, saved);
  assert(freight.accept(offer.id, source.locationId, 100));
  assert(options.trade.sell(target.locationId, 'medical', 1));
  assert.equal(freight.snapshot().lastOutcome, 'stolen');
  assert.equal(options.reputation.score('veylan'), -10);
  assert.equal(options.reputation.score('mercator'), 10);
  assert(options.trade.buy(target.locationId, 'medical', 1, 100));
  assert.equal(freight.deliver(target.locationId), false);
  assert(options.trade.sell(target.locationId, 'medical', 1));
  assert.equal(options.reputation.score('veylan'), -10);
}
{
  const { options, offer, saved, source, target } = fixture();
  const npc = { id: 'merchant', locationId: source.locationId, cargo: { medical: 10 }, hullHp: 10 };
  options.npcs.push(npc);
  saved.offers = [{ ...offer, kind: 'distress', npcId: npc.id, faction: 'independent' }];
  const freight = new FreightContractService(options, saved);
  assert.equal(freight.snapshot().offers[0].faction, null);
  assert(freight.accept(offer.id, source.locationId, 100));
  assert.equal(npc.cargo.medical, 2);
  assert(freight.deliver(target.locationId));
  assert.equal(options.reputation.score('veylan'), 0);
  assert.equal(options.reputation.score('mercator'), 0);
}
{
  const { options, offer, saved, source } = fixture();
  const pirates = ['p1', 'p2', 'p3'].map((id) => ({ id, locationId: source.locationId }));
  options.npcs.push(...pirates);
  options.pirateAvailable = () => true;
  saved.offers = [{ ...offer, kind: 'trap', pirateIds: pirates.map((npc) => npc.id) }];
  const freight = new FreightContractService(options, saved);
  assert(freight.managesNpc('p1'));
  assert.equal(freight.snapshot().offers[0].faction, null);
  assert.equal(freight.accept(offer.id, source.locationId, 100), false);
  assert(freight.resolveAmbush(offer.id, source.locationId, (ids) => ids.length === 3));
  assert.equal(freight.snapshot().lastOutcome, 'ambush');
  assert.equal(freight.managesNpc('p1'), false);
  assert.equal(
    freight.resolveAmbush(offer.id, source.locationId, () => true),
    false
  );
  assert.deepEqual(options.trade.player.cargo, {});
}
{
  const { options, offer, saved, source, target } = fixture();
  saved.offers = [{ ...offer, faction: 'mercator' }];
  const freight = new FreightContractService(options, saved);
  assert(options.trade.buy(source.locationId, 'medical', 3, 100));
  assert(freight.accept(offer.id, source.locationId, 100));
  assert(options.trade.sell(target.locationId, 'medical', 3));
  assert.equal(freight.snapshot().active.id, offer.id);
  assert.equal(options.reputation.score('mercator'), 0);
  assert(options.trade.sell(target.locationId, 'medical', 1));
  assert.equal(freight.snapshot().lastOutcome, 'stolen');
  assert.equal(options.reputation.score('mercator'), -10);
  assert.equal(options.reputation.score('veylan'), 10);
}
{
  const { options } = fixture();
  options.civilianPorts = new Set(
    narrowsSector.locations
      .filter((location) => location.activities.dock && location.stationType !== 'pirate')
      .map((location) => location.id)
  );
  const freight = new FreightContractService(options);
  freight.refresh(0);
  const fresh = freight.snapshot();
  assert(fresh.offers.length > 0, 'real sector markets must produce offers on day zero');
  assert(fresh.offers.some((offer) => offer.sourceId === narrowsSector.startLocationId));
  assert(fresh.offers.some((offer) => offer.faction === 'veylan'));
  assert(fresh.offers.some((offer) => offer.faction === 'mercator'));
  const markup = freightMarkup(
    { freight: fresh, names: {}, locationId: narrowsSector.startLocationId, port: true },
    (value) => value,
    (action, label) => action + ':' + label
  );
  assert(markup.includes('freight-accept:Fracht übernehmen'));
  assert(markup.includes('Veylan'));
  assert(markup.includes('Mercator'));
}
console.log('PASS freight contracts, physical cargo, irreversible partial theft and reputation');

for (const role of ['mining', 'salvage']) {
  const { options } = fixture();
  options.civilianPorts = new Set(
    narrowsSector.locations
      .filter((l) => l.activities.dock && l.stationType !== 'pirate')
      .map((l) => l.id)
  );
  const { trade, markets } = options;
  const board = new FreightContractService(options);
  board.refresh(0);
  const order = board.supplyBoard(role).offers[0];
  assert(order, role + ' needs real market offers');
  const { id, resourceId, tons, targetId, reward } = order;
  assert(!board.acceptSupply(role, id, reward + 1));
  assert(board.acceptSupply(role, id, reward));
  trade.receiveCargo(resourceId, tons, 500);
  assert(!board.deliverSupply(role, id, targetId), 'existing stock cannot satisfy extraction');
  const allocator = { createMinedResource: (_, n) => n, allocatePhysicalResource: (_, n) => n };
  const service = loadStandaloneTypeScriptModule(
    root,
    'src/systems/economy/' + role + '-economy-service.ts',
    replacements
  );
  const collect =
    role === 'mining'
      ? service.createMiningEconomyService(allocator, trade).collect
      : service.createSalvageEconomyService(allocator, trade).recover;
  collect(resourceId, tons - 1, 500);
  const checkpoint = JSON.parse(JSON.stringify(board.exportState()));
  assert.throws(
    () =>
      new FreightContractService(options, {
        ...checkpoint,
        supply: { ...checkpoint.supply, collected: tons + 1 },
      })
  );
  const resumed = new FreightContractService(options, checkpoint);
  assert.equal(resumed.supplyBoard('patrol').active.collected, tons - 1);
  collect(resourceId, 1, 500);
  assert(!resumed.deliverSupply(role, id, 'wrong'));
  assert(!resumed.deliverSupply('patrol', id, targetId));
  const credits = trade.player.credits;
  const stock = markets.getEntry(targetId, resourceId).stock;
  assert(resumed.deliverSupply(role, id, targetId));
  assert(!resumed.deliverSupply(role, id, targetId));
  assert.equal(trade.player.credits, credits + reward);
  assert.equal(trade.player.cargo[resourceId].qty, tons);
  assert.equal(markets.getEntry(targetId, resourceId).stock, stock + tons);
  assert(!resumed.acceptSupply(role, id, reward));
  resumed.refresh(3);
  const next = resumed.supplyBoard(role).offers[0];
  assert(resumed.acceptSupply(role, next.id, next.reward));
  resumed.refresh(next.deadline + 1);
  assert.equal(resumed.supplyBoard(role).active, null);
  const last = resumed.supplyBoard(role).offers[0];
  assert(resumed.acceptSupply(role, last.id, last.reward));
  assert(resumed.cancelSupply(last.id));
  assert(!resumed.cancelSupply(last.id));
  assert.equal(trade.player.credits, credits + reward);
}
console.log('PASS field collection, supply delivery, reload, expiry and cancellation');

for (const outcome of ['returned', 'late', 'delivered']) {
  const { options, offer, saved, source, target } = fixture();
  saved.offers = [{ ...offer, deadline: 5 }];
  const freight = new FreightContractService(options, saved);
  const credits = options.trade.player.credits;
  const stock = options.markets.getEntry(source.locationId, offer.resourceId).stock;
  assert(freight.accept(offer.id, source.locationId, 100));
  const resumed = new FreightContractService(
    options,
    JSON.parse(JSON.stringify(freight.exportState()))
  );
  assert(!resumed.returnFreight(target.locationId));
  if (outcome === 'returned') {
    assert(resumed.returnFreight(source.locationId));
    assert.equal(options.markets.getEntry(source.locationId, offer.resourceId).stock, stock);
  } else assert(resumed.deliver(target.locationId, outcome === 'late' ? 6 : 5));
  assert.equal(resumed.snapshot().lastOutcome, outcome);
  assert(!resumed.deliver(target.locationId, 5));
  assert.equal(
    options.trade.player.credits,
    credits + { late: 150, delivered: 300, returned: 0 }[outcome]
  );
}

{
  const { options, offer, saved, source, target } = fixture();
  const board = new FreightContractService(options, saved);
  assert.ok(board.accept(offer.id, source.locationId, 100, true));
  const restored = new FreightContractService(options, board.exportState());
  assert.equal(restored.snapshot().active.reward, 360);
  assert.ok(restored.deliver(target.locationId));
  assert.equal(options.reputation.score('veylan'), 10);
  assert.equal(options.reputation.score('mercator'), -10);
  assert.equal(restored.deliver(target.locationId), false);
}
{
  const { options } = fixture();
  options.civilianPorts = new Set(
    narrowsSector.locations
      .filter((l) => l.activities.dock && l.stationType !== 'pirate')
      .map((l) => l.id)
  );
  const board = new FreightContractService(options);
  board.refresh(0);
  const credits = options.trade.player.credits;
  assert.ok(board.buyIntel());
  assert.equal(options.trade.player.credits, credits - 200);
  const restored = new FreightContractService(options, board.exportState());
  assert.equal(restored.buyIntel(), false);
  assert.equal(restored.supplyBoard('freighter', 5).offers.length, 0);
  const route = restored.snapshot(true).intel.route;
  assert.ok(route);
  const order = restored
    .supplyBoard('freighter', 6)
    .offers.find((o) => o.resourceId === route.resourceId && o.targetId === route.to);
  assert.ok(order);
  assert.equal(restored.acceptSupply('freighter', order.id, order.reward, 5), false);
  assert.ok(restored.acceptSupply('freighter', order.id, order.reward, 6));
  assert.equal(restored.deliverSupply('freighter', order.id, order.targetId), false);
  assert.ok(options.trade.grantCargo(order.resourceId, order.tons, 500));
  assert.ok(restored.deliverSupply('freighter', order.id, order.targetId));
  assert.equal(restored.deliverSupply('freighter', order.id, order.targetId), false);
  restored.refresh(3);
  assert.equal(restored.snapshot(true).intel, null);
}
for (const [level, kind] of [
  [4, 'prospecting'],
  [5, 'deep-mining'],
  [6, 'claim-strategy'],
]) {
  const { options } = fixture();
  const b = new FreightContractService(options);
  b.refresh(0);
  const job = b.supplyBoard('mining', level).offers.find((o) => o.work?.kind === kind);
  assert.ok(job, kind);
  assert.equal(b.acceptSupply('mining', job.id, job.reward, level - 1), false);
  assert.ok(b.acceptSupply('mining', job.id, job.reward, level));
  const rock = {
    id: 'a',
    scanLevel: 'analyzed',
    deposits: [{ resourceId: 'iron', oreRemaining: 80, oreCapacity: 100 }],
  };
  const evidence = { fieldId: job.work.fieldId, rock, owner: null };
  b.recordField({ ...evidence, fieldId: 'elsewhere' });
  assert.equal(b.exportState().supply.collected, 0);
  b.recordField(evidence);
  b.recordField(evidence);
  assert.equal(b.exportState().supply.collected, level === 4 ? 1 : 0);
  const sample = { ...evidence, extraction: { resourceId: 'iron', amount: 10 } };
  if (level !== 4) {
    b.recordField(sample);
    assert.equal(b.exportState().supply.collected, 0);
    rock.deposits[0].oreRemaining = 49;
    b.recordField({ ...sample, owner: 'competitor' });
    assert.equal(b.exportState().supply.collected, 0);
    b.recordField({ ...sample, owner: 'player' });
    assert.equal(b.exportState().supply.collected, level === 5 ? 1 : 5);
  }
  const { validateFreightReferences } = load(
    'src/systems/operations/freight-contract-checkpoint.ts'
  );
  validateFreightReferences(
    b.exportState(),
    options.markets,
    new Set(narrowsSector.locations.map((l) => l.id))
  );
  const restored = new FreightContractService(options, JSON.parse(JSON.stringify(b.exportState())));
  assert.equal(restored.deliverSupply('mining', job.id, job.targetId), false);
  if (level === 4)
    for (const id of ['b', 'c', 'd']) restored.recordField({ ...evidence, rock: { ...rock, id } });
  if (level === 5) {
    rock.deposits[0].oreRemaining = 45;
    restored.recordField(sample);
  }
  if (level === 6) {
    restored.recordField({ ...sample, owner: 'player' });
    assert.equal(restored.exportState().supply.collected, 5);
    restored.recordField({ ...sample, owner: 'player', rock: { ...rock, id: 'b' } });
  }
  const credits = options.trade.player.credits;
  assert.ok(restored.deliverSupply('mining', job.id, job.targetId));
  assert.equal(restored.deliverSupply('mining', job.id, job.targetId), false);
  assert.equal(options.trade.player.credits, credits + job.reward);
}
console.log('PASS field work evidence, mandates, paid intelligence and shortage delivery');
