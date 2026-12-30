'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const registry = loadStandaloneTypeScriptModule(root, 'src/systems/ships/ship-registry.ts');

const economy = loadStandaloneTypeScriptModule(root, 'src/data/economy/sector-npc-economy.ts');
const catalog = loadStandaloneTypeScriptModule(root, 'src/data/ships/ship-catalog.ts');
const player = registry.getPlayerShipDefinitions();
const npc = registry.getNpcShipDefinitions();
assert.equal(player.length, 12);
assert.equal(npc.length, 28);
assert.equal(registry.getAllShipDefinitions().length, 40);
const playerIds = new Set(player.map((ship) => ship.id));
assert.equal(playerIds.size, 12);
assert(playerIds.has('patrol-60m-player-03'));
assert(playerIds.has('miner-80m-player-03'));
assert(playerIds.has('allrounder-30m-light-01'));
assert(playerIds.has('salvage-100m-player-03'));
assert(!npc.some((ship) => ship.id === 'patrol-60m-player-03'));
assert(npc.every((ship) => !playerIds.has(ship.id)));
for (const role of ['patrol', 'mining', 'salvage', 'freighter']) {
  assert.equal(player.filter((ship) => ship.role === role).length, role === 'freighter' ? 2 : 3);
  assert.equal(registry.getShipsByRole(role).length, 7);
  const oldHulls = catalog.selectCatalogShips(catalog.standardShipCatalog, 'npc', role);
  assert.deepEqual(
    registry.getShipsByRole(role).map((ship) => ship.id),
    oldHulls.map((ship) => ship.id)
  );
  for (const ship of registry.getPlayerShipDefinitions(role)) {
    assert.equal(ship.cargoCapacityTons, oldHulls[0].cargoCapacityTons);
    assert.deepEqual(ship.navigation, oldHulls[0].navigation);
    assert.equal(registry.getPlayerShipDefinition(ship.id), ship);
  }
}
for (const ship of [...player, ...npc]) {
  assert.equal(registry.getShipDefinition(ship.id), ship);
}
for (const ship of npc) assert.equal(registry.getPlayerShipDefinition(ship.id), null);
assert.equal(registry.getPlayerShipDefinition('nonexistent-hull'), null);
const npcIds = new Set(npc.map((ship) => ship.id));
for (const actor of economy.createSectorNpcEconomyStates().filter((entry) => !entry.pirate)) {
  assert(npcIds.has(actor.shipId), actor.id + ': civilian NPC uses the NPC catalog');
}
assert(playerIds.has(registry.DEFAULT_PLAYER_SHIP_ID));
assert.equal(registry.getShipDefinition(registry.DEFAULT_PLAYER_SHIP_ID).role, 'allrounder');
assert.equal(
  registry.starterShipIdForOwnedShips([registry.DEFAULT_PLAYER_SHIP_ID]),
  registry.DEFAULT_PLAYER_SHIP_ID
);
assert.equal(
  registry.starterShipIdForOwnedShips(['salvage-100m-variant-01']),
  'salvage-100m-variant-01'
);
for (const ship of player) {
  const points = ship.sprite.hardpoints;
  const sprite = path.join(root, 'resources/ships', ship.role, ship.id + '.png');
  assert(fs.existsSync(sprite), ship.id + ': canonical player PNG is required');
  const png = fs.readFileSync(sprite);
  assert.equal(png.readUInt32BE(16), points.sourceWidth);
  assert.equal(png.readUInt32BE(20), points.sourceHeight);
  assert.equal(ship.sprite.widthPx, points.sourceWidth);
  assert.equal(ship.sprite.heightPx, points.sourceHeight);
  if (ship.role === 'mining') {
    const expectedHeight = [237, 243, 218][Number(ship.id.slice(-2)) - 1];
    assert.equal(points.sourceHeight, expectedHeight);
    assert.equal(points.visibleWidthPx, 320);
    assert.equal(points.sourceWidth, 346);
    assert.equal(points.engines.length, ship.id.endsWith('-03') ? 5 : 3);
    assert(
      points.engines.every((engine, index) => !index || points.engines[index - 1].y < engine.y)
    );
  } else if (ship.id === 'patrol-60m-player-03') {
    assert.equal(points.engines.length, 3);
    assert.deepEqual(
      points.engines.map((engine) => engine.id),
      ['engine-upper', 'engine-center', 'engine-lower']
    );
    assert(points.engines[0].y < points.engines[1].y);
    assert(points.engines[1].y < points.engines[2].y);
  } else if (ship.id === 'salvage-100m-player-02' || ship.id === 'salvage-100m-player-03') {
    assert.equal(points.sourceHeight, ship.id.endsWith('-02') ? 285 : 304);
    assert.deepEqual(
      points.engines.map((engine) => engine.id),
      ['engine-upper', 'engine-center', 'engine-lower']
    );
    assert(points.engines[0].y < points.engines[1].y);
    assert(points.engines[1].y < points.engines[2].y);
  } else if (ship.role === 'freighter') {
    const first = ship.id === 'freighter-120m-player-01';
    assert.equal(points.sourceHeight, first ? 284 : 376);
    assert.deepEqual(
      points.engines.map((engine) => engine.id),
      first
        ? ['engine-upper', 'engine-center', 'engine-lower']
        : ['engine-upper', 'engine-center-upper', 'engine-center-lower', 'engine-lower']
    );
    assert(
      points.engines.every((engine, index) => index === 0 || engine.y > points.engines[index - 1].y)
    );
    assert(points.engines.every((engine) => engine.x < 40));
  } else {
    assert.equal(points.engines.length, 2);
  }
  for (const engine of points.engines) {
    assert(Number.isFinite(engine.x) && engine.x >= 0 && engine.x <= points.sourceWidth / 4);
    assert(Number.isFinite(engine.y) && engine.y >= 0 && engine.y <= points.sourceHeight);
  }
  assert.equal(points.maneuverThrusters.length, 6);
  assert.equal(points.weaponMounts.length, ship.role === 'allrounder' ? 0 : 6);
  assert.equal(
    points.miningLasers.length,
    ship.role === 'mining' ? 3 : ship.role === 'allrounder' ? 1 : 0
  );
}
for (const file of [
  'src/app/game-controller-ship-switcher.ts',
  'src/app/game-controller-port-hulls.ts',
  'src/ui/start/duel-lobby.ts',
  'src/ui/start/fleet-scenario-roster.ts',
]) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  assert(source.includes('getPlayerShipDefinitions()'), file + ': player selection only');
}
const { portHullOffers } = loadStandaloneTypeScriptModule(
  root,
  'src/app/game-controller-port-hulls.ts'
);
const { createShipOwnershipService } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/ships/ship-ownership-service.ts'
);
const owner = createShipOwnershipService(registry.DEFAULT_PLAYER_SHIP_ID, {
  takeCredits: () => false,
});
const offers = portHullOffers(owner.resolve(registry.DEFAULT_PLAYER_SHIP_ID), owner);
assert.deepEqual(
  offers.ships.map((offer) => offer.id),
  [...playerIds]
);
assert(offers.upgrade.designs.every((design) => playerIds.has(design.id)));
assert.equal(offers.ships.filter((offer) => offer.owned).length, 1);
const dockController = fs.readFileSync(path.join(root, 'src/app/game-controller-port.ts'), 'utf8');
assert(dockController.includes('portHullOffers(ship, context.shipOwnership)'));
console.log('PASS player/NPC availability, stable IDs, class geometry and player selection');
