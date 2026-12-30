'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const components = loadStandaloneTypeScriptModule(
  root,
  'src/systems/ships/ship-component-service.ts'
);
const catalog = loadStandaloneTypeScriptModule(root, 'src/data/ships/ship-component-catalog.ts');
const mines = catalog.SHIP_COMPONENT_CATALOG.mine;
assert.equal(mines.length, 27, 'three mine families must have all nine Mk tiers');
for (const mine of mines) {
  assert.equal(mine.type, 'mine');
  assert.equal(mine.mine.tier, mine.tier);
  assert(mine.cost > 0);
  assert.equal(components.getShipComponent('mine', mine.id)?.id, mine.id);
}
const improved = components.getShipComponent('mine', 'special_performance_15_mine-ion-1');
assert(improved.mine.shieldDamage > mines[0].mine.shieldDamage);
const { nativeMineDamage } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-native-damage.ts'
);
assert.deepEqual(nativeMineDamage(improved.mine), { shieldDamage: 13.46, hullDamage: 1.04 });
const { combatEquippedMines, MINES_PER_SLOT } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-loadout-mounts.ts'
);
assert.equal(MINES_PER_SLOT, 2);
assert.deepEqual(combatEquippedMines(['', 'invalid']), []);
assert.deepEqual(
  combatEquippedMines(['mine-ion-1', '', 'mine-hunter-2']).map((mine) => mine.id),
  ['mine-ion-1', 'mine-ion-1', 'mine-hunter-2', 'mine-hunter-2']
);
const improvedAmmo = combatEquippedMines([improved.id]).map(nativeMineDamage);
assert.deepEqual(improvedAmmo, [
  { shieldDamage: 13.46, hullDamage: 1.04 },
  { shieldDamage: 13.46, hullDamage: 1.04 },
]);

const { createDefaultDuelDrafts, duelShip } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/start/duel-combatant-setup.ts'
);
const { createShipLoadoutService } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/ships/ship-loadout-service.ts'
);
const { getShipDefinition } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/ships/ship-registry.ts'
);
for (const draft of createDefaultDuelDrafts(['crew-a', 'crew-b'])) {
  assert.deepEqual(draft.mines, ['mine-ion-1', 'mine-shaped-charge-1', 'mine-hunter-1']);
  assert.equal(combatEquippedMines(draft.mines).length, 6);
  const hull = getShipDefinition(draft.shipId);
  const exercise = createShipLoadoutService();
  const expanded = duelShip(draft, hull);
  draft.mines.forEach((id, index) => assert(exercise.setSlot(expanded, 'mine', index, id)));
  assert.deepEqual(exercise.get(expanded).mine, draft.mines);
  assert(!createShipLoadoutService().canSetSlot(hull, 'mine', 1, draft.mines[1]));
}

const source = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const player = source('src/app/game-controller-combat.ts');
const npc = source('src/systems/combat/npc-combatant-setup.ts');
const { defaultInstalledShipComponents } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/ships/ship-mining-capability.ts'
);
const starter = getShipDefinition('allrounder-30m-light-01');
const patrol = getShipDefinition('patrol-60m-player-01');
assert.deepEqual(defaultInstalledShipComponents(patrol).mine, ['']);
assert.deepEqual(defaultInstalledShipComponents(starter).mine, []);
assert(!createShipLoadoutService().canSetSlot(starter, 'mine', 0, 'mine-ion-1'));
const port = source('src/app/game-controller-port.ts');
const shop = source('src/systems/ships/shipyard-component-transactions.ts');
const localNpc = source('src/systems/npcs/npc-local-salvage-service.ts');

assert(player.includes('runtime.installed.mine'));
assert(npc.includes('installed.mine'));
assert(!player.includes("getShipMine('mine-ion-'"));
assert(!npc.includes("getShipMine('mine-ion-'"));
assert(
  source('src/app/game-controller-port-hulls.ts').includes("'mine'"),
  'mine modules must appear in shipyard catalog'
);
assert(localNpc.includes('salvage.recoverComponent(wreck.id)'));
assert(localNpc.includes('npc.salvageComponents = stored'));
assert(port.includes('installShipyardComponent(shipyardTransactions(context)'));
assert(shop.includes('rollbackComponentInstall(context, type, taken, removed)'));
assert(shop.includes('inventory.take(removed.uid)'));
assert(shop.includes('inventory.store('), 'failed component swap must restore reserved cargo');
assert(shop.includes('loadouts.canSetSlot'), 'invalid slots must be rejected before mutation');
console.log('PASS mine modules, NPC salvage, and shipyard rollback wiring');
