'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const registry = load('src/systems/ships/ship-registry.ts');
const { resolveShipRuntimeSetup } = load('src/systems/ships/ship-runtime.ts');
const { resolveShipCombatMovementStats } = load('src/systems/ships/ship-stats.ts');
const { canShipCarryResource } = load('src/systems/ships/ship-cargo-policy.ts');
const { operationalRoleAllowed } = load('src/systems/operations/ship-operation-permissions.ts');
const { createShipOwnershipService, stageCareerShipOwnership } = load(
  'src/systems/ships/ship-ownership-service.ts'
);
const { createShipLoadoutService, stageCareerShipLoadouts } = load(
  'src/systems/ships/ship-loadout-service.ts'
);
const { ignoredByPirateRaids, raidTargetScore } = load('src/systems/npcs/npc-raid-risk.ts');
const { nearestRaidPrey } = load('src/systems/npcs/npc-local-raid-target.ts');
const { createSectorNpcEconomyStates } = load('src/data/economy/sector-npc-economy.ts');
const { narrowsSector } = load('src/data/maps/narrows-sector.ts');
const { createNavigationService } = load('src/systems/navigation/navigation-service.ts');
const { createNpcSectorService } = load('src/systems/npcs/npc-sector-service.ts');
const { createPlayerCombatant } = load('src/app/game-controller-combat.ts');
const { createStarMapEngagementService } = load(
  'src/systems/combat/star-map-engagement-service.ts'
);

const starter = registry.getShipDefinition(registry.DEFAULT_PLAYER_SHIP_ID);
assert.equal(starter.role, 'allrounder');
assert.equal(starter.name, 'MULE-30');
assert.equal(starter.nominalLengthMeters, 30);
const runtime = resolveShipRuntimeSetup(starter);
assert(runtime.mining.available, 'starter must actually be able to mine');
assert(runtime.salvage.available, 'starter must actually be able to salvage');
assert(runtime.scanAvailable, 'starter must also be able to scan');
assert.equal(runtime.mining.laserCount, 1);
assert(runtime.cargoCapacityTons >= 60 && runtime.cargoCapacityTons <= 63);
assert(canShipCarryResource(starter, 'ore'));
assert(canShipCarryResource(starter, 'electronics'));
assert(operationalRoleAllowed(starter.role, 'mining'));
assert(operationalRoleAllowed(starter.role, 'salvage'));
assert(!operationalRoleAllowed(starter.role, 'blockade'));
assert(!operationalRoleAllowed(starter.role, 'patrol'));

const movement = resolveShipCombatMovementStats(starter);
for (const ship of registry
  .getPlayerShipDefinitions()
  .filter((candidate) => candidate.id !== starter.id)) {
  const other = resolveShipCombatMovementStats(ship);
  assert(starter.navigation.cruiseSpeed > ship.navigation.cruiseSpeed);
  assert(movement.combatSpeed > other.combatSpeed);
  assert(movement.turnRateRadiansPerSecond > other.turnRateRadiansPerSecond);
  assert(movement.accelerationMetersPerSecond2 > other.accelerationMetersPerSecond2);
}

const wallet = { takeCredits: () => true };
const owner = createShipOwnershipService(starter.id, wallet);
const loadouts = createShipLoadoutService();
assert.deepEqual(owner.snapshot().ownedShipIds, [starter.id]);
assert.equal(owner.upgrade(starter.id), null);
assert.equal(loadouts.canSetSlot(starter, 'engine', 0, 'engine2'), false);
loadouts.get(starter);
const specialized = registry.getPlayerShipDefinitions('mining')[0];
assert(owner.purchase(specialized.id) > 0);
const checkpoint = JSON.parse(JSON.stringify(owner.snapshot()));
const restored = stageCareerShipOwnership(checkpoint, starter.id, wallet);
assert.deepEqual(restored.snapshot(), checkpoint);
assert.deepEqual(
  stageCareerShipLoadouts(
    loadouts.snapshot(),
    checkpoint.ownedShipIds,
    restored.resolve
  ).snapshot(),
  loadouts.snapshot()
);
const previous = registry.starterShipIdForOwnedShips(['salvage-100m-player-01']);
assert.equal(previous, 'salvage-100m-player-01');
assert.equal(createShipOwnershipService(previous, wallet).purchase(starter.id), null);

const pirate = {
  id: 'pirate',
  pirate: true,
  job: 'pirate',
  hullHp: 200,
  aggression: 90,
  locationId: 'field',
  cargo: {},
};
const position = { x: 100, y: 0 };
const pirateRuntime = { npcId: pirate.id, position: { x: 0, y: 0 } };
const prey = { strength: 10, cargoValue: 200000 };
assert(raidTargetScore(pirate, prey, 0) > 0);
assert(ignoredByPirateRaids(starter));
assert(!ignoredByPirateRaids(specialized));
assert.equal(raidTargetScore(pirate, { ...prey, ignored: true }, 0), 0);
assert.equal(
  nearestRaidPrey(new Map(), pirateRuntime, pirate, [pirate], [], position, {
    ...prey,
    ignored: true,
  }),
  undefined
);
assert.equal(
  nearestRaidPrey(new Map(), pirateRuntime, pirate, [pirate], [], position, prey)?.id,
  'player'
);

const npcs = createSectorNpcEconomyStates();
const raider = npcs.find((npc) => npc.pirate && npc.hullHp > 0);
assert(raider);
const navigation = createNavigationService(narrowsSector, narrowsSector.startLocationId, 300);
const sector = createNpcSectorService(narrowsSector, npcs, {
  getPlayerPosition: () => navigation.getSnapshot().currentPosition,
});
let active = starter;
const engagements = createStarMapEngagementService({
  navigation,
  sectorNpcs: sector,
  getPlayerShip: () => active,
  getPlayerCombatant: () => createPlayerCombatant(active, {}),
  log: () => {},
});
const arena = { width: 3000, height: 3000 };
assert.equal(engagements.playerRaidTarget().ignored, true);
assert.equal(engagements.engageNpcInArena(raider.id, arena, false), false);
assert.equal(engagements.activePlayerCombat(), null);
active = specialized;
assert.equal(engagements.playerRaidTarget().ignored, false);
active = starter;
assert.equal(engagements.engageNpcInArena(raider.id, arena, true), false);
assert.equal(engagements.attackNpc(raider.id), false);
const combatant = createPlayerCombatant(starter, {});
assert.deepEqual(combatant.weapons, []);
assert.deepEqual(combatant.mines, []);
assert.equal(combatant.tractorCanManipulateObjects, false);
assert.equal(combatant.preferredTactic, 'flee');
active = specialized;
assert.equal(engagements.engageNpcInArena(raider.id, arena, true), true);
assert(engagements.activePlayerCombat(), 'specialized ships can still engage');
console.log('PASS starter capabilities, speed, ownership persistence and pirate avoidance');
