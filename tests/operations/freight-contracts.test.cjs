'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const tradeModule = load('src/systems/economy/player-trade-service.ts');
const { createPlayerTradeService } = tradeModule;
const freightPath = 'src/systems/operations/freight-contract-service.ts';
const replacements = { 'src/systems/economy/player-trade-service.ts': tradeModule };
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
