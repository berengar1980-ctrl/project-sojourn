'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (name) => loadStandaloneTypeScriptModule(root, name);
const { CAREER_CAST, CAREER_STARTER_SHIP_ID } = load('src/core/career-cast.ts');
const { createCareerCastNpcs } = load('src/data/economy/career-cast-npcs.ts');
const { narrowsSector: world } = load('src/data/maps/narrows-sector.ts');
const { progressCareerCast } = load('src/systems/npcs/npc-career-cast.ts');
const { createNpcSectorService } = load('src/systems/npcs/npc-sector-service.ts');
const { getShipDefinition } = load('src/systems/ships/ship-registry.ts');
const { shipPurchasePrice } = load('src/systems/ships/ship-ownership-service.ts');
const { ensureNpcInstalledComponents } = load('src/systems/npcs/npc-upgrade-service.ts');
const { npcIsPiratePrey } = load('src/systems/npcs/npc-combat-ai.ts');
const { captureCareerNpcs, stageCareerNpcs } = load(
  'src/systems/persistence/career-npc-checkpoint.ts'
);

assert.deepEqual(
  CAREER_CAST.map((member) => member.preferredShipId),
  [
    'patrol-60m-player-01',
    'patrol-60m-player-03',
    'miner-80m-player-02',
    'freighter-120m-player-02',
    'salvage-100m-player-03',
  ]
);
for (const selected of CAREER_CAST) {
  const npcs = createCareerCastNpcs(selected.portraitId);
  assert.equal(npcs.length, 4);
  assert(!npcs.some((npc) => npc.id === selected.id));
  assert.equal(new Set(npcs.map((npc) => npc.locationId)).size, 4);
  for (const npc of npcs) {
    assert.equal(npc.shipId, CAREER_STARTER_SHIP_ID);
    assert.equal(npc.role, 'trader');
    assert.equal(npc.npcCrew[0].name, npc.name);
    assert.equal(world.locations.find((location) => location.id === npc.locationId).kind, 'planet');
    assert.notEqual(npc.locationId, world.startLocationId);
    assert(!npc.travel);
    assert(!ensureNpcInstalledComponents(npc).weapon.some(Boolean));
    assert.deepEqual(ensureNpcInstalledComponents(npc).mine, []);
    assert.equal(npcIsPiratePrey(npc), false);
  }
}

// Real yard navigation and purchase, no credit or hull change until a docked captain is ready.
const npcs = createCareerCastNpcs();
for (const npc of npcs) {
  progressCareerCast(world, npc, () => {
    throw new Error('premature departure');
  });
  assert.equal(npc.shipId, CAREER_STARTER_SHIP_ID);
  npc.lastOperatingChargeDay = 3;
  npc.cargo.ferrite = 1;
  progressCareerCast(world, npc, () => {
    throw new Error('loaded ship must deliver first');
  });
  delete npc.cargo.ferrite;
  const funds = npc.credits;
  npc.credits = 1;
  progressCareerCast(world, npc, () => {
    throw new Error('unaffordable purchase');
  });
  assert.equal(npc.shipId, CAREER_STARTER_SHIP_ID);
  npc.credits = funds;
}
const before = new Map(npcs.map((npc) => [npc.id, npc.credits]));
const { createEconomyMarketService } = load('src/systems/economy/market-service.ts');
const { sectorPorts } = load('src/data/ports/sector-ports.ts');
const { economyResources } = load('src/data/economy/economy-resources.ts');
const { createNpcEconomyService } = load('src/systems/economy/npc-economy-service.ts');
const { createEconomySimulationService } = load(
  'src/systems/economy/economy-simulation-service.ts'
);
const { createPlayerTradeService } = load('src/systems/economy/player-trade-service.ts');
for (const npc of npcs) {
  const market = createEconomyMarketService(sectorPorts, economyResources);
  const population = [npc];
  const sector = createNpcSectorService(world, population, { markets: market });
  const allocator = createEconomySimulationService(
    market,
    createPlayerTradeService(market).player,
    economyResources,
    41,
    population
  );
  const economy = createNpcEconomyService(market, allocator, economyResources, population, {
    positions: Object.fromEntries(world.locations.map((loc) => [loc.id, loc.position])),
    travel: {
      requestTravel: sector.requestTravel,
      requestPatrol: sector.requestPatrol,
      isTravelling: sector.isTravelling,
      quoteTravel: sector.quoteTravel,
    },
  });
  for (let step = 0; step < 1000 && npc.shipId === CAREER_STARTER_SHIP_ID; step++) {
    sector.tick(0.25);
    if (npc.shipId === CAREER_STARTER_SHIP_ID) economy.tick(0.25);
  }
  const member = CAREER_CAST.find((entry) => entry.id === npc.id);
  const preferred = getShipDefinition(member.preferredShipId);
  assert.equal(npc.shipId, preferred.id, npc.name + ' must buy the specified hull');
  assert.equal(npc.job, member.job);
  assert.equal(npc.role, member.job);
  assert.equal(npc.name, member.captainName);
  assert.equal(npc.npcCrew[0].id, npc.id);
  assert.equal(npc.npcCrew[0].name, npc.name);
  assert(world.locations.find((location) => location.id === npc.locationId).activities.shipyard);
  assert(npc.credits <= before.get(npc.id) - shipPurchasePrice(preferred));
  assert(npc.credits > 0);
  assert.deepEqual(npc.workResourceIds, member.workResourceIds ?? []);
  const after = npc.credits;
  assert.equal(
    progressCareerCast(world, npc, () => false),
    false
  );
  assert.equal(npc.credits, after);
}

const checkpoint = captureCareerNpcs(world, npcs);
const restored = stageCareerNpcs(world, checkpoint);
assert.deepEqual(
  restored.map((npc) => [npc.id, npc.name, npc.shipId, npc.role, npc.credits]),
  npcs.map((npc) => [npc.id, npc.name, npc.shipId, npc.role, npc.credits])
);

const { createNpcPopulationService } = load('src/systems/npcs/npc-population-service.ts');
const population = createNpcPopulationService(
  restored,
  createEconomyMarketService(sectorPorts, economyResources)
);
const berengar = restored.find((npc) => npc.id === 'career-captain-5');
assert(population.scheduleDefeated(berengar, 3));
population.advanceDay(berengar.retiredUntilDay);
assert.equal(berengar.name, 'Berengar');
assert.equal(berengar.shipId, 'salvage-100m-player-03');
assert.equal(berengar.job, 'salvager');
assert(berengar.hullHp > 0);

const { createControllerEconomy } = load('src/app/game-controller-economy.ts');
const initialLocation = world.locations.find((location) => location.id === world.startLocationId);
const economy = createControllerEconomy(
  { getSnapshot: () => ({ currentPosition: initialLocation.position }) },
  () => {},
  undefined,
  undefined,
  2
);
const cast = economy.sectorNpcs.npcs.filter((npc) => npc.id.startsWith('career-captain-'));
assert.equal(cast.length, 4);
assert(!cast.some((npc) => npc.id === 'career-captain-2'));
assert(cast.every((npc) => !npc.travel && npc.shipId === CAREER_STARTER_SHIP_ID));
console.log(
  'PASS recurring career captains: exclusion, real starting ports, physical yard travel, exact paid hull purchases, survival and checkpoint roundtrip'
);
