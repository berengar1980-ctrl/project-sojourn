'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (name) => loadStandaloneTypeScriptModule(root, name);
const ships = load('src/systems/ships/ship-registry.ts');
const stats = load('src/systems/ships/ship-stats.ts');
const policy = load('src/systems/ships/ship-combat-role-policy.ts');
const loadouts = load('src/systems/ships/ship-loadout-service.ts');
const equipment = load('src/systems/ships/ship-mining-capability.ts');
const mounts = load('src/systems/combat/combat-loadout-mounts.ts');
const campaign = load('src/app/game-controller-combat.ts');
const duel = load('src/ui/start/duel-combatant-setup.ts');
const physics = load('src/core/ship-flight-physics.ts');
const grapplePhysics = load('src/systems/combat/combat-grapple-physics.ts');
const throwLogic = load('src/systems/combat/combat-tractor-asteroid-throw.ts');

const maxWeapons = { patrol: 6, freighter: 4, mining: 3, salvage: 3, allrounder: 0 };
const activeSlots = {
  patrol: [0, 1, 2, 3, 4, 5],
  freighter: [0, 1, 2, 3],
  mining: [0, 1, 2],
  salvage: [0, 1, 2],
  allrounder: [],
};
const isIndustrial = (role) => ['mining', 'salvage'].includes(role);
const fitting = [
  'weapon-front-repeater-1',
  'weapon-plasma-battery-1',
  'weapon-autocannon-1',
  'weapon1',
  'weapon-he-missile-1',
  'weapon-railgun-1',
];

const duelDefaults = duel.createDefaultDuelDrafts(['crew-default-1', 'crew-default-2']);
assert.deepEqual(
  duelDefaults.map((draft) => draft.shipId),
  ['patrol-60m-player-01', 'patrol-60m-player-02'],
  '1vs1 starts with the new player patrol variants'
);
assert.deepEqual(
  duelDefaults.map((draft) => draft.weapons),
  [
    [
      'weapon-railgun-1',
      'weapon-ion-cannon-1',
      'weapon-ion-cannon-1',
      'weapon-ion-laser-1',
      'weapon-ion-laser-1',
      'weapon-railgun-1',
    ],
    [
      'weapon-front-repeater-1',
      'weapon-plasma-battery-1',
      'weapon-plasma-battery-1',
      'weapon-ion-laser-1',
      'weapon-ion-laser-1',
      'weapon-front-repeater-1',
    ],
  ],
  'each default weapon is assigned to the correct hardpoint slot'
);
for (const [index, draft] of duelDefaults.entries()) {
  const ship = ships.getShipDefinition(draft.shipId);
  assert(ship);
  const setup = duel.duelCombatant(index, draft, ship);
  assert.deepEqual(
    setup.weapons.map((weapon) => weapon.id),
    draft.weapons,
    'screenshot weapon configuration must resolve into combat'
  );
  assert.equal(draft.reactorId, 'reactor6');
  assert.equal(draft.engineId, 'engine1');
  assert.equal(draft.shieldId, 'shield1');
  assert.equal(draft.hullId, 'hull1');
  assert.equal(draft.sensorId, 'sensor1');
  assert.equal(draft.tractorId, 'tractor1');
  assert.deepEqual(draft.mines, ['mine-ion-1', 'mine-shaped-charge-1', 'mine-hunter-1']);
  assert.deepEqual(
    setup.mines.map((mine) => mine.id),
    draft.mines.flatMap((id) => [id, id]),
    'each default PvP mine module supplies two charges of its own type'
  );
}
assert.equal(duelDefaults[0].armorId, 'armor-front-6');
assert.equal(duelDefaults[1].armorId, 'armor-all-6');

for (const ship of ships.getAllShipDefinitions()) {
  const role = ship.role;
  assert.deepEqual(
    policy.shipActiveCombatWeaponMounts(ship).map((mount) => mount.slotIndex),
    activeSlots[role],
    ship.id + ': correct active role hardpoints'
  );
  assert.equal(stats.resolveShipGameplayStats(ship).weaponSlots, maxWeapons[role]);
  assert.equal(policy.shipHasIndustrialTractor(ship), isIndustrial(role));
  const sideMounts = policy
    .shipActiveCombatWeaponMounts(ship)
    .filter((mount) => mount.facing === 'port' || mount.facing === 'starboard');
  assert.deepEqual(
    sideMounts.map((mount) => mount.facing),
    role === 'allrounder' ? [] : ['port', 'starboard'],
    ship.id + ': both broadside guns are available'
  );

  const roleFitting = role === 'allrounder' ? [] : fitting;
  const configured = { ...equipment.defaultInstalledShipComponents(ship), weapon: roleFitting };
  const armed = mounts.combatEquippedWeapons(ship, roleFitting);
  assert.equal(armed.length, maxWeapons[role], ship.id + ': invalid slots are ignored');
  assert.equal(mounts.combatWeaponMounts(ship, armed).length, maxWeapons[role]);

  const player = campaign.createPlayerCombatant(ship, { installed: configured });
  const competitor = duel.duelCombatant(
    0,
    { shipId: ship.id, weapons: [...roleFitting], mines: [], crewId: '' },
    ship
  );
  for (const setup of [player, competitor]) {
    assert.equal(setup.weapons.length, maxWeapons[role], ship.id + ': shared battle loadout');
    assert.equal(setup.weaponMounts.length, maxWeapons[role]);
    assert.equal(setup.tractorRangeMeters >= 400, true, ship.id + ': boarding tractor');
    assert.equal(setup.tractorCanManipulateObjects, isIndustrial(role));
  }

  const loadout = loadouts.createShipLoadoutService();
  for (let slot = 0; slot < 6; slot += 1) {
    if (activeSlots[role].includes(slot)) continue;
    assert.equal(loadout.setSlot(ship, 'weapon', slot, fitting[slot]), false);
  }
}
assert.equal(ships.getAllShipDefinitions().length, 39, 'all 39 ship variants checked');
const freighter = ships.getAllShipDefinitions().find((ship) => ship.role === 'freighter');
assert.equal(stats.shipHullMaxHp(freighter), 115, 'freighter is sturdier than a patrol vessel');
assert.equal(
  policy.shipCombatTractorRange({ tractor: ['tractor3'] }),
  510,
  'optional tractor upgrade extends the common boarding range'
);

// The universal tractor can accelerate the ship from a massive stationary anchor,
// without giving the patrol or freighter permission to throw that asteroid.
const anchor = {
  id: 'anchor',
  kind: 'resource',
  radius: 65,
  position: { x: 100, y: 300 },
};
const base = {
  position: { x: 280, y: 300 },
  shieldHp: 0,
  hullHp: 100,
  boostActive: true,
  subsystems: { tractor: 100 },
  setup: { name: 'Patrol', tractorRangeMeters: 400, tractorCanManipulateObjects: false },
};
const direction = { x: 1, y: 0 };
const arena = { asteroids: [anchor], obstacles: [] };
const tractorAccelerationFactor = (ship, heading, field) =>
  physics.shipTractorAccelerationFactor(ship.position, heading, {
    boostActive: ship.boostActive,
    tractorAvailable: ship.subsystems.tractor > 0,
    tractorRangeMeters: ship.setup.tractorRangeMeters,
    anchors: field.asteroids,
  });
assert.equal(tractorAccelerationFactor(base, direction, arena), 1.2);
assert.equal(tractorAccelerationFactor({ ...base, boostActive: false }, direction, arena), 1);
assert.equal(tractorAccelerationFactor(base, direction, { asteroids: [] }), 1);
assert.equal(
  tractorAccelerationFactor({ ...base, subsystems: { tractor: 0 } }, direction, arena),
  1
);

const source = {
  ...base,
  velocity: { x: 0, y: 0 },
  speed: 0,
  setup: { ...base.setup, shieldGeometry: { radiusX: 25, radiusY: 20 } },
};
const victim = {
  position: { x: 460, y: 300 },
  velocity: { x: 0, y: 0 },
  speed: 0,
  shieldHp: 0,
  setup: { shieldGeometry: { radiusX: 25, radiusY: 20 } },
};
const grapple = {
  success: true,
  resolved: true,
  ropeLength: 280,
  tension: 0,
  tractorAssisted: false,
};
const tether = grapplePhysics.advanceCombatGrappleTether(grapple, source, victim, 0.08);
assert.equal(tether.tractorAssisted, true, 'all ship classes can accelerate boarding by tractor');
assert(tether.ropeLength < grapple.ropeLength, 'tractor winch reels in faster');

// Industrial payloads are small expendable debris, not mineable anchor bodies.
const rock = { ...anchor, kind: 'debris', radius: 12, position: { x: 340, y: 300 } };
const enemy = {
  position: { x: 650, y: 300 },
  velocity: { x: 0, y: 0 },
  hullHp: 150,
  shieldHp: 100,
};
const runtime = {
  arena: { asteroids: [rock], obstacles: [] },
  mines: [],
  thrownAsteroids: [],
  elapsedSeconds: 0,
  combatLog: [],
  impactSerial: 0,
};
const civilian = {
  ...base,
  velocity: { x: 0, y: 0 },
  tactic: 'fight',
  setup: { ...base.setup, tractorCanManipulateObjects: false },
};
throwLogic.maybeLaunchTractorAsteroid(runtime, 'attacker', civilian, enemy);
assert.equal(runtime.thrownAsteroids.length, 0, 'patrol/freighter cannot throw rocks');
assert.equal(runtime.arena.asteroids.length, 1, 'ordinary boarding tractor never consumes rock');
const industrial = {
  ...civilian,
  setup: { ...civilian.setup, tractorCanManipulateObjects: true },
};
throwLogic.maybeLaunchTractorAsteroid(
  runtime,
  'attacker',
  { ...industrial, velocity: undefined },
  enemy
);
assert.equal(runtime.thrownAsteroids.length, 0, 'missing motion data prevents unsafe release');
assert.equal(runtime.arena.asteroids.length, 1, 'missing telemetry does not consume payload');
rock.position.x = 260;
throwLogic.maybeLaunchTractorAsteroid(runtime, 'attacker', industrial, enemy);
assert.equal(runtime.thrownAsteroids.length, 0, 'industrial tractor must not throw through itself');
assert.equal(runtime.arena.asteroids.length, 1, 'unsafe rock stays in the field');
rock.position.x = 340;
runtime.arena.asteroids[0] = { ...rock, kind: 'resource' };
throwLogic.maybeLaunchTractorAsteroid(runtime, 'attacker', industrial, enemy);
assert.equal(runtime.thrownAsteroids.length, 0, 'industrial tractor cannot consume resource rocks');
runtime.arena.asteroids[0] = rock;
throwLogic.maybeLaunchTractorAsteroid(runtime, 'attacker', industrial, enemy);
assert.equal(runtime.thrownAsteroids.length, 1, 'miner/salvager can manipulate rocks');
assert.equal(runtime.arena.asteroids.length, 0, 'captured industrial projectile leaves world');

console.log(
  'PASS 39 shared ship-class loadouts, tractor anchor, boarding and industrial-only throws'
);
