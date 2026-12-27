'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const manualPath = 'src/systems/navigation/manual-flight-control.ts';
const neutral = { forward: 0, lateral: 0, turn: 0, brake: false, boost: false };

function trace(service, dt, count, hash) {
  for (let frame = 0; frame < count; frame++) {
    hash.update(JSON.stringify(service.tick(dt)));
  }
}

function miningFixture(load) {
  const { generateMiningSpace } = load('src/systems/local-space/local-space-generator.ts');
  const { createLocalSpaceService } = load('src/systems/local-space/local-space-service.ts');
  const { getShipsByRole } = load('src/systems/ships/ship-registry.ts');
  const definition = getShipsByRole('mining')[0];
  const instance = generateMiningSpace('autopilot-parity', 77, ['ferrite'], 'empty');
  instance.ship.position = { x: 300, y: 300 };
  instance.asteroids.push({
    id: 'ore',
    kind: 'resource',
    routeBlocking: true,
    position: { x: 700, y: 300 },
    radius: 35,
    rotation: 0,
    physics: {
      mass: 100,
      centerOfMassOffset: { x: 0, y: 0 },
      velocity: { x: 0, y: 0 },
      angularVelocity: 0,
      momentOfInertia: 100,
    },
    scanLevel: 'analyzed',
    deposits: [
      {
        resourceId: 'ferrite',
        oreType: 'Ferrit',
        oreRemaining: 60,
        oreCapacity: 60,
        identified: true,
      },
    ],
  });
  const service = createLocalSpaceService({
    instance,
    approachSpeed: 120,
    hardpoints: definition.sprite.hardpoints,
    nominalLengthMeters: definition.nominalLengthMeters,
    avoidanceRandom: () => 0.1,
    mining: { enabled: true, cycleSeconds: 0.42, yieldMultiplier: 1 },
    onMiningChunkCollected: (_resource, amount) => amount,
  });
  return { service, ship: instance.ship };
}

function miningReplay(load) {
  const { service } = miningFixture(load);
  const hash = createHash('sha256');
  trace(service, 0.05, 40, hash);
  service.startNavigation({ x: 450, y: 340 }, []);
  trace(service, 0.05, 240, hash);
  service.startLongRangeScan();
  service.selectAsteroid('ore');
  service.startMining([{ x: 600, y: 300 }]);
  trace(service, 0.05, 360, hash);
  return hash.digest('hex');
}

function salvageFixture(load) {
  const { generateSalvageField } = load('src/systems/salvage/salvage-field-generator.ts');
  const { createSalvageLocalSpaceService } = load(
    'src/systems/salvage/salvage-local-space-service.ts'
  );
  const field = generateSalvageField('autopilot-parity', 31337, 2);
  const service = createSalvageLocalSpaceService({
    field,
    setup: {
      available: true,
      yieldMultiplier: 1,
      chanceBonus: 0,
      cycleSeconds: 0.1,
      cargoCapacityTons: 260,
      reactorOutput: 40,
      continuousPowerUsed: 16,
    },
    crewSkill: 60,
    approachSpeed: 400,
    collect: (_resource, amount) => amount,
  });
  return { service, wreck: field.wrecks[0] };
}

function salvageReplay(load) {
  const { service, wreck } = salvageFixture(load);
  const hash = createHash('sha256');
  service.selectWreck(wreck.id);
  service.startInspect(wreck.id);
  trace(service, 0.05, 700, hash);
  assert.equal(wreck.inspected, true, 'real wreck inspection completes');
  return hash.digest('hex');
}

function combatFixture(load, seed) {
  const { createStrategicCombatService } = load('src/systems/combat/strategic-combat-service.ts');
  const { SHIP_COMPONENT_CATALOG } = load('src/data/ships/ship-component-catalog.ts');
  const setup = (id, weaponId, facing) => ({
    id,
    name: id,
    shipId: 'patrol-60m-variant-01',
    shieldHp: 150,
    hullHp: 200,
    weapons: [SHIP_COMPONENT_CATALOG.weapon.find((weapon) => weapon.id === weaponId)],
    weaponMounts: [{ slotIndex: 0, x: 0, y: 0, facing }],
    hitChance: 0.75,
    dodgeChance: 0.05,
    damageMultiplier: 1,
    criticalChance: 0.06,
    cycleTimeMultiplier: 1,
    combatSpeed: 120,
    accelerationMetersPerSecond2: 35,
    turnRateRadiansPerSecond: 0.8,
    aiControlled: true,
    aiAggression: 90,
  });
  return createStrategicCombatService(
    setup('player', 'weapon-railgun-1', 'forward'),
    setup('opponent', 'weapon-autocannon-1', 'port'),
    seed
  );
}

function combatReplay(load) {
  const hash = createHash('sha256');
  for (const seed of [7, 19, 1337]) {
    const service = combatFixture(load, seed);
    trace(service, 0.08, 360, hash);
  }
  return hash.digest('hex');
}

function automaticReplays(directory) {
  const load = (file) => loadStandaloneTypeScriptModule(directory, file);
  return {
    mining: miningReplay(load),
    salvage: salvageReplay(load),
    combat: combatReplay(load),
  };
}

const candidate = automaticReplays(root);
console.log('AUTOPILOT CANDIDATE ' + JSON.stringify(candidate));
if (process.env.SOJOURN_AUTOPILOT_BASE) {
  const base = automaticReplays(process.env.SOJOURN_AUTOPILOT_BASE);
  console.log('AUTOPILOT MAIN ' + JSON.stringify(base));
  // Explicit, exact replay migration for the requested 60% RCS law, tactical
  // spacing, directional posture and the relative-drift rendezvous correction. Other base snapshots
  // still require exact parity; this is not a general mismatch allowance.
  const previous = {
    mining: '6a3664af170fcb6b6f955df1c42eb60cf37ccca200fcbff17a2e45364403a2af',
    salvage: 'b210c210438c95f3e46e3f58e2c82cf8af1096714792f56d9f82bb1ef63d0089',
    combat: '9d06df0c7127d10c21314a0734576d286c64860ddef1825ecc5896f637989fa3',
  };
  const migrated = {
    mining: '0675c4bffc53b818bc4c9bf367233207c3879332f83269439a4d491bff47ba15',
    salvage: 'b6f20a2537e26065936fec494168a3491cc3f1ced9aeb1fd9617a4b7971f42cc',
    combat: 'd5840d8cf101c5cb44ad35da2e32fb7e0a07c381f9e89075b644419bb1413bde',
  };
  const knownBase = Object.keys(previous).every((key) => base[key] === previous[key]);
  assert.deepEqual(candidate, knownBase ? migrated : base, 'autopilot exact snapshot parity');
}

const manual = loadStandaloneTypeScriptModule(root, manualPath);
const load = (file) => loadStandaloneTypeScriptModule(root, file, { [manualPath]: manual });
const { service: mining, ship } = miningFixture(load);
mining.startNavigation({ x: 450, y: 300 }, []);
manual.setManualFlightInput(ship, { ...neutral, forward: 1 });
mining.tick(0.05);
assert.equal(mining.getSnapshot().navigationTarget, null, 'manual takeover cancels auto route');
assert(ship.velocity.x > 0, 'real local service uses manual thrust');
const beforeRelease = { ...ship.velocity };
manual.setManualFlightInput(ship, null);
assert.deepEqual(ship.velocity, beforeRelease, 'reactivation does not reset physical velocity');
mining.startNavigation({ x: 450, y: 300 }, []);
assert(mining.getSnapshot().navigationTarget, 'normal route can be started again');

const { service: salvage, wreck } = salvageFixture(load);
salvage.startInspect(wreck.id);
const salvageShip = salvage.getShipState();
manual.setManualFlightInput(salvageShip, { ...neutral, turn: 1 });
salvage.tick(0.05);
assert.equal(salvage.getSnapshot().phase, 'idle', 'manual takeover cancels salvage approach');
assert(salvageShip.angularThrust > 0, 'real salvage service uses manual rotation');
manual.setManualFlightInput(salvageShip, null);
salvage.startInspect(wreck.id);
assert.notEqual(salvage.getSnapshot().phase, 'idle');

const duel = combatFixture(load, 7);
const player = duel.getParallelActor('attacker');
const enemy = duel.getParallelActor('defender');
const originalHeading = player.headingRadians;
manual.setManualFlightInput(player, { ...neutral, turn: 1 });
duel.tick(0.08);
assert.notEqual(player.headingRadians, originalHeading, 'real combat uses the manual command');
assert.equal(manual.manualFlightInput(enemy), undefined, 'NPC never inherits player input');
manual.setManualFlightInput(player, null);
assert.equal(manual.manualFlightInput(player), undefined);

const { playerCombatView } = load('src/systems/combat/career-player-combat-view.ts');
let owner = { service: duel, side: 'attacker' };
const view = playerCombatView(duel, { getCombatOwner: () => owner }, 'player', () =>
  duel.getSnapshot()
);
assert.strictEqual(view.getPlayerFlightActor(), player);
owner = {
  service: { getParallelActor: (side) => (side === 'defender' ? player : enemy) },
  side: 'defender',
};
assert.strictEqual(view.getPlayerFlightActor(), player, 'fleet reassignment resolves current side');
owner = { service: duel, side: 'defender' };
assert.equal(view.getPlayerFlightActor(), undefined, 'refuse input for a non-player actor');
owner = null;
assert.equal(view.getPlayerFlightActor(), undefined, 'no input lease without a live owner');
console.log('PASS autopilot production entry points and fleet reassignment');
