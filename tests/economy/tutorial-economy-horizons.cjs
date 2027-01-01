'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { tutorialScenario } = load('src/data/campaigns/campaign-scenarios.ts');
const { economyResources } = load('src/data/economy/economy-resources.ts');
const { createEconomyMarketService } = load('src/systems/economy/market-service.ts');
const { createEconomySimulationService } = load(
  'src/systems/economy/economy-simulation-service.ts'
);
const { createNpcEconomyService } = load('src/systems/economy/npc-economy-service.ts');
const { createNpcSectorService } = load('src/systems/npcs/npc-sector-service.ts');
const { createNpcPopulationService } = load('src/systems/npcs/npc-population-service.ts');
const { world, ports, createPopulation } = tutorialScenario;
const ships = createPopulation();
const markets = createEconomyMarketService(ports, economyResources);
const player = { credits: 0, cargo: {} };
const physical = createEconomySimulationService(markets, player, economyResources, 41, ships);
const population = createNpcPopulationService(
  ships,
  markets,
  (id, amount) => {
    physical.pools[id].recordedLosses += amount;
  },
  undefined,
  createPopulation()
);
const sector = createNpcSectorService(world, ships, { markets, population });
const positions = Object.fromEntries(
  world.locations.map((location) => [location.id, location.position])
);
const economy = createNpcEconomyService(markets, physical, economyResources, ships, {
  positions,
  depotPlayer: player,
  travel: {
    requestTravel: (npc, destination, reason) => sector.requestTravel(npc, destination, reason),
    requestPatrol: (npc) => sector.requestPatrol(npc),
    isTravelling: (npc) => sector.isTravelling(npc),
    quoteTravel: (npc, destination, credits) => sector.quoteTravel(npc, destination, credits),
  },
});
const days = Number(process.env.SOJOURN_LONGRUN_DAYS ?? 90);
assert(Number.isInteger(days) && days > 0 && days <= 360);
// Same abbreviated strategic-day cadence as the main economy audit.
// No local field physics, security drones, or player activity are simulated here.
for (let day = 0; day < days; day += 1) {
  physical.advanceDay(day);
  economy.advanceDay(day);
  sector.advanceDay(day);
  for (let step = 0; step < 64; step += 1) {
    economy.tick(0.25);
    sector.tick(0.25);
  }
  for (const npc of ships) {
    assert(Number.isFinite(npc.credits) && npc.credits >= 0);
    assert(Number.isFinite(npc.fuel) && npc.fuel >= 0 && npc.fuel <= npc.fuelCapacity + 0.001);
    assert(npc.locationId in positions, npc.locationId);
    if (npc.travel) assert(npc.travel.finalTargetId in positions);
  }
  assert(physical.getResourceBalance().every((report) => report.discrepancy === 0));
}
for (const job of ['freighter', 'miner', 'salvager', 'patrol']) {
  const members = ships.filter((npc) => npc.job === job);
  assert.equal(members.length, 2);
  assert(
    members.some((npc) => npc.successfulRuns > 0),
    job + ' never completed any routes'
  );
  console.log(
    job,
    members.map(({ id, credits, successfulRuns }) => ({ id, credits, successfulRuns }))
  );
}
assert(
  economy.depotLogistics
    .exportState()
    .leases.every((lease) => lease.depotId === 'logistics-depot-alpha')
);
console.log('PASS tutorial strategic economy', days, 'days, balanced resources and local routes');
