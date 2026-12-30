'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const ships = loadStandaloneTypeScriptModule(root, 'src/systems/ships/ship-registry.ts');
const loadouts = loadStandaloneTypeScriptModule(root, 'src/systems/ships/ship-loadout-service.ts');
const components = loadStandaloneTypeScriptModule(
  root,
  'src/systems/ships/ship-component-service.ts'
);

const service = loadouts.createShipLoadoutService();

for (const ship of ships.getAllShipDefinitions()) {
  const installed = service.get(ship);
  for (const type of ['reactor', 'engine', 'shield', 'sensor', 'cargo']) {
    const id = installed[type]?.[0];
    assert(id, ship.id + ' must start with ' + type + ' Mk I installed');
    assert.equal(components.getShipComponent(type, id).tier, 1);
  }

  assert.equal(service.canSetSlot(ship, 'hull', 0, 'hull1'), false);
  const stats = ships.getShipGameplayStats(ship.id);
  assert(stats);
  const weaponSlots = stats.weaponSlots;
  const activeSlots = {
    patrol: [0, 1, 2, 3, 4, 5],
    freighter: [0, 1, 2, 3],
    mining: [0, 1, 2],
    salvage: [0, 1, 2],
    allrounder: [],
  }[ship.role];
  assert.equal(weaponSlots, activeSlots.length, ship.id + ' role weapon limit');
  // Installed arrays keep physical slot indices (e.g. freighter turret at index 3).
  assert.equal(installed.weapon?.length, ship.sprite.hardpoints.weaponMounts.length);
  if (ship.role === 'allrounder') {
    const mode = components.calculateShipModeEnergy(installed);
    assert(mode.output >= Math.max(mode.combat, mode.mining, mode.salvage, mode.travel));
    assert.deepEqual(installed.weapon, []);
    assert.equal(installed.mining[0], 'mining1');
    assert.equal(installed.salvage[0], 'salvage1');
    assert.equal(service.canSetSlot(ship, 'weapon', 0, 'weapon1'), false);
    assert.equal(service.canSetSlot(ship, 'weapon', 0, 'weapon-railgun-1'), false);
    assert.equal(service.canSetSlot(ship, 'weapon', 1, 'weapon1'), false);
    continue;
  }
  assert(
    components.calculateShipEnergy(installed).combatFree >= 0,
    ship.id + ' must power its starting gun without overloading the Mk I reactor'
  );
  const starterGuns = (installed.weapon ?? []).filter(Boolean);
  assert.equal(starterGuns.length, 1, ship.id + ' must start with exactly one usable gun');
  const starterSlot = ship.role === 'patrol' || ship.role === 'freighter' ? 3 : 0;
  const starterId = starterSlot === 3 ? 'weapon1' : 'weapon-front-repeater-1';
  assert.equal(installed.weapon?.[starterSlot], starterId, ship.id + ' starter weapon');
  assert(
    (installed.weapon ?? []).every((id, index) => {
      if (!id) return true;
      const weapon = components.getShipComponent('weapon', id)?.weapon;
      return Boolean(weapon && loadouts.fitsWeaponHardpoint(ship, index, weapon));
    }),
    ship.id + ' must never start with an incompatible weapon mount'
  );
  for (const id of installed.weapon ?? []) {
    if (id) assert.equal(components.getShipComponent('weapon', id).tier, 1);
  }

  if (ship.role === 'mining') assert.equal(installed.mining?.[0], 'mining1');
  if (ship.role === 'salvage') assert.equal(installed.salvage?.[0], 'salvage1');

  assert.equal(service.setSlot(ship, 'weapon', 0, 'weapon1'), false);
  assert.equal(service.setSlot(ship, 'weapon', 0, 'weapon-railgun-1'), true);
  assert.equal(service.setSlot(ship, 'weapon', 1, 'weapon-plasma-battery-1'), true);
  assert.equal(service.setSlot(ship, 'weapon', 2, 'weapon-autocannon-1'), true);
  if (starterSlot === 3) {
    assert.equal(service.setSlot(ship, 'weapon', 3, null), true);
    assert.equal(service.get(ship).weapon[3], '', 'turret slot can be emptied');
    assert.equal(service.setSlot(ship, 'weapon', 3, 'weapon1'), true);
  } else {
    assert.equal(service.setSlot(ship, 'weapon', 3, 'weapon1'), false);
    assert.equal(service.get(ship).weapon[3], '', 'mining/salvage has no turret');
  }
  if (ship.role !== 'patrol') {
    assert.equal(service.setSlot(ship, 'weapon', 4, 'weapon1'), false);
    assert.equal(service.setSlot(ship, 'weapon', 5, 'weapon-railgun-1'), false);
  }
}

console.log(
  'PASS all player ships expose configured directional mounts and valid starter loadouts'
);
