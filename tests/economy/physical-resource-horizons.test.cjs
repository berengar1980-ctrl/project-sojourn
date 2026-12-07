'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { narrowsSector } = load('src/data/maps/narrows-sector.ts');
const { economyResources } = load('src/data/economy/economy-resources.ts');
const { sectorPorts } = load('src/data/ports/sector-ports.ts');
const { createSectorNpcEconomyStates } = load('src/data/economy/sector-npc-economy.ts');
const { createEconomyMarketService } = load('src/systems/economy/market-service.ts');
const { createEconomySimulationService } = load(
  'src/systems/economy/economy-simulation-service.ts'
);
const { createNpcEconomyService } = load('src/systems/economy/npc-economy-service.ts');
const { WreckClaimRegistry } = load('src/systems/operations/wreck-claim-registry.ts');
const { salvageStockId } = load('src/systems/salvage/salvage-stock-id.ts');
const { permanentSalvageField, balancePermanentSalvageStocks } = load(
  'src/app/game-controller-salvage-stocks.ts'
);
const { generateMiningSpace } = load('src/systems/local-space/local-space-generator.ts');
const { balanceAsteroidStocks } = load('src/app/game-controller-asteroid-stocks.ts');

const { sellToMarket, npcNetSaleUnitPrice } = load(
  'src/systems/economy/npc-market-transactions.ts'
);
const { LOGISTICS_DEPOT_IDS } = load('src/core/logistics-depot.ts');
const { depotStockSource } = load('src/systems/economy/logistics-depot-transactions.ts');
const positions = Object.fromEntries(
  narrowsSector.locations.map((location) => [location.id, location.position])
);
const markets = createEconomyMarketService(sectorPorts, economyResources);
const ships = createSectorNpcEconomyStates();
const npc = ships.find((entry) => entry.job === 'salvager');
assert(npc);
const player = { credits: 0, cargo: {} };
let simulation = createEconomySimulationService(markets, player, economyResources, 71, ships);
let claims = new WreckClaimRegistry();
let npcs = createNpcEconomyService(markets, simulation, economyResources, ships, { positions });
let context = { economy: { simulation, wreckClaims: claims, npcs } };
const locations = narrowsSector.locations.filter((location) => location.activities.salvage);
const red = locations.filter((location) => location.dangerLevel === 3);
assert(red.length >= 2);
const definitions = new Map(economyResources.map((resource) => [resource.id, resource]));

for (const location of locations) {
  const field = permanentSalvageField(context, location);
  claims.rememberField(field);
  const resources = field.wrecks.flatMap((wreck) => wreck.resources);
  assert(resources.length > 0);
  assert(resources.every((deposit) => definitions.has(deposit.resourceId)));
  if (location.dangerLevel <= 1) {
    assert(resources.every((deposit) => definitions.get(deposit.resourceId).legality === 'legal'));
  }
  if (location.dangerLevel === 3) {
    assert(resources.some((deposit) => definitions.get(deposit.resourceId).legality === 'illegal'));
    assert(resources.every((deposit) => definitions.get(deposit.resourceId).basePrice >= 500));
  }
}

const miningLocation = narrowsSector.locations.find((location) => location.id === 'greyrock-belt');
assert(miningLocation);
const mining = generateMiningSpace(miningLocation.id, 71, miningLocation.minedResourceIds);
for (const asteroid of mining.asteroids) {
  const source = JSON.stringify([miningLocation.id, asteroid.id]);
  for (const deposit of asteroid.deposits) {
    assert(miningLocation.minedResourceIds.includes(deposit.resourceId));
    simulation.registerInitialPhysicalStock(deposit.resourceId, source, deposit.oreRemaining);
  }
}
const rock = mining.asteroids.find((asteroid) => asteroid.deposits.length > 0);
assert(rock);
const ore = rock.deposits[0];
const rockId = JSON.stringify([miningLocation.id, rock.id]);

function assertConservation() {
  for (const resource of economyResources) {
    const pool = simulation.pools[resource.id];
    assert.equal(
      simulation.getResourceTotal(resource.id),
      pool.target + pool.externalImports - pool.recordedLosses,
      resource.id + ' material conservation'
    );
  }
}

function returnNpcCargo() {
  // Scripted market settlement: this test isolates the physical ledger from route timing.
  for (const [id, amount] of Object.entries(npc.cargo)) {
    const market = markets.snapshot().find((entry) => entry.entries[id]);
    if (!market) continue;
    market.entries[id].stock += amount;
    delete npc.cargo[id];
  }
}

function checkField(field) {
  for (const wreck of field.wrecks) {
    for (const deposit of wreck.resources) {
      assert.equal(
        simulation.getPhysicalStock(deposit.resourceId, salvageStockId(field, wreck)),
        deposit.remainingAmount
      );
      assert(deposit.remainingAmount >= 0 && deposit.remainingAmount <= deposit.initialAmount);
    }
  }
}

const depotId = LOGISTICS_DEPOT_IDS[0];
const source = depotStockSource(depotId);
const depotAudit = { delivered: 0, collected: 0, paid: 0, repaid: 0, reloads: 0 };
const cargoUnits = (ship) => Object.values(ship.cargo).reduce((sum, units) => sum + units, 0);

function approach(ship) {
  ship.locationId = depotId;
  ship.autonomy = {
    phase: 'working',
    lastLocationId: depotId,
    wasTravelling: false,
    secondsRemaining: 0,
    depotVisit: 'approach',
  };
}

function depositCargo(day) {
  if (!cargoUnits(npc)) return;
  const before = cargoUnits(npc);
  const credits = npc.credits;
  approach(npc);
  if (npcs.depotLogistics.transferAtDepot(npc, day)) {
    depotAudit.delivered += before - cargoUnits(npc);
    depotAudit.paid += npc.credits - credits;
  }
  assert(npcs.depotLogistics.finishDepotVisit(npc));
}

function collectDepot(day) {
  const logistics = npcs.depotLogistics;
  const state = logistics.exportState();
  const lease = state.leases.find((entry) => entry.depotId === depotId && entry.remaining > 0);
  if (!lease) return;
  const ship = ships.find((entry) => entry.id === lease.npcId);
  assert.equal(cargoUnits(ship), 0);
  approach(ship);
  const credits = ship.credits;
  if (logistics.transferAtDepot(ship, day)) {
    assert(ship.credits <= credits);
    depotAudit.collected += cargoUnits(ship);
    for (const [id, quantity] of Object.entries(ship.cargo)) {
      const market = markets.snapshot().find((entry) => entry.entries[id]);
      assert(market);
      const gross = quantity * npcNetSaleUnitPrice(ship, market.entries[id].price);
      assert.equal(sellToMarket(ship, markets, market.locationId, id, day), quantity);
      logistics.settle(ship, id, quantity, gross);
    }
  }
  assert(logistics.finishDepotVisit(ship));
  depotAudit.repaid = logistics.exportState().repaid[depotId] ?? 0;
}

const days = Number(process.env.SOJOURN_PHYSICAL_DAYS ?? 365);
assert([90, 180, 360, 365].includes(days));
let extracted = 0;
for (let day = 0; day < days; day++) {
  simulation.advanceDay(day);
  if (day % 10 === 0) collectDepot(day);
  const amount = simulation.withdrawPhysicalStock(ore.resourceId, rockId, 3);
  ore.oreRemaining -= amount;
  npc.cargo[ore.resourceId] = (npc.cargo[ore.resourceId] ?? 0) + amount;
  if (day % 10 === 9) depositCargo(day);
  returnNpcCargo();
  const field = permanentSalvageField(context, red[0]);
  // Scripted extraction isolates conservation from the worker's travel and scan timing.
  const wreck = field.wrecks.find((entry) =>
    entry.resources.some((deposit) => deposit.remainingAmount > 0)
  );
  const deposit = wreck?.resources.find((entry) => entry.remainingAmount > 0);
  if (wreck && deposit) {
    const recovered = npcs.salvageLocal(
      npc,
      deposit.resourceId,
      Math.min(5, deposit.remainingAmount),
      salvageStockId(field, wreck)
    );
    deposit.remainingAmount -= recovered;
    extracted += recovered;
  }
  returnNpcCargo();
  for (const location of locations) {
    const current = permanentSalvageField(context, location);
    balancePermanentSalvageStocks(simulation, current, (id) => !claims.claim(current.id, id, day));
    claims.rememberField(current);
    checkField(current);
  }
  balanceAsteroidStocks(simulation, mining, () => true);
  assertConservation();

  if ([89, 179, 359, 364].includes(day)) {
    const saved = simulation.exportState();
    const savedNpcs = npcs.exportState();
    const savedClaims = claims.exportState();
    simulation = createEconomySimulationService(
      markets,
      player,
      economyResources,
      71,
      ships,
      saved
    );
    claims = new WreckClaimRegistry();
    claims.restoreState(savedClaims);
    npcs = createNpcEconomyService(
      markets,
      simulation,
      economyResources,
      ships,
      { positions },
      savedNpcs
    );
    assert.deepEqual(npcs.exportState(), savedNpcs);
    depotAudit.reloads++;
    context = { economy: { simulation, wreckClaims: claims, npcs } };
    for (const location of locations) {
      checkField(permanentSalvageField(context, location));
    }
    assert.deepEqual(simulation.exportState(), saved);
    assertConservation();
    const balance = simulation.getResourceBalance();
    assert(balance.every((row) => row.discrepancy === 0 && row.unclassifiedStock === 0));
    assert(balance.some((row) => row.asteroidStock > 0));
    assert(balance.some((row) => row.salvageStock > 0));
    const stock = Object.values(simulation.pools).reduce(
      (sum, pool) => sum + (pool.physicalStocks?.[source] ?? 0),
      0
    );
    assert.equal(stock, depotAudit.delivered - depotAudit.collected);
    assert.equal(
      balance.reduce((sum, row) => sum + row.depotStock, 0),
      stock
    );
    const basis = Object.values(simulation.pools).reduce(
      (sum, pool) => sum + (pool.depotCostBasis?.[source] ?? 0),
      0
    );
    assert.equal(basis, depotAudit.paid - depotAudit.repaid);
    assert(depotAudit.delivered > 0 && depotAudit.collected > 0);
    console.log(
      JSON.stringify({
        days: day + 1,
        physicalFields: true,
        resourceBalance: balance,
        depotAudit: { ...depotAudit, stock, stockCost: basis },
      })
    );
    console.log('PASS physical resource circulation and reload at day ' + (day + 1));
  }
}
assert(extracted > 0, 'background salvager must actually recover physical material');
