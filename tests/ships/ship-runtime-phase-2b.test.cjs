'use strict';

const { readModuleSource } = require('../module-source.cjs');

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const runtime = loadStandaloneTypeScriptModule(root, 'src/systems/ships/ship-runtime.ts');
const cargoPolicy = loadStandaloneTypeScriptModule(root, 'src/systems/ships/ship-cargo-policy.ts');
const localSystems = loadStandaloneTypeScriptModule(
  root,
  'src/systems/local-space/local-space-ship-systems.ts'
);

function createShip(role = 'mining') {
  return {
    id: role + '-runtime-test',
    name: role + ' runtime test',
    role,
    nominalLengthMeters: 80,
    cargoCapacityTons: 360,
    sprite: {
      assetUrl: '',
      widthPx: 320,
      heightPx: 180,
      facing: 'right',
      hardpoints: {
        sourceWidth: 320,
        sourceHeight: 180,
        pivot: { x: 160, y: 90 },
        engines: [],
        miningLasers:
          role === 'mining'
            ? [
                { id: 'laser-a', x: 250, y: 70, width: 7 },
                { id: 'laser-b', x: 250, y: 90, width: 7 },
                { id: 'laser-c', x: 250, y: 110, width: 7 },
              ]
            : [],
        maneuverThrusters: [],
        shield: {
          centerX: 160,
          centerY: 90,
          radiusX: 170,
          radiusY: 100,
          maxHp: 100,
          modifier: 1,
        },
      },
    },
    navigation: { cruiseSpeed: 220 },
  };
}

const miner = createShip();
const baseline = runtime.resolveShipRuntimeSetup(miner);

assert.equal(baseline.hullMaxHp, 72);
assert.equal(baseline.shieldMaxHp, 90, 'automation contributes a small Engineering shield bonus');
assert.equal(baseline.energy.output, 40);
assert.deepEqual(baseline.installed.tractor, ['tractor1']);
assert.equal(baseline.energy.baseUsed, 27);
const withoutTractor = runtime.resolveShipRuntimeSetup(miner, {
  installed: { ...baseline.installed, tractor: [] },
});
assert.equal(withoutTractor.energy.baseUsed, 22, 'only the installed tractor adds five power');
assert.equal(baseline.energy.baseUsed - withoutTractor.energy.baseUsed, 5);
assert.equal(baseline.scanAvailable, true);
assert.equal(baseline.sensorModifier, 1);
assert.equal(
  baseline.sensorCrewSkill,
  12,
  'unmanned sensor station must retain the existing automation fallback'
);
assert.equal(baseline.cargoCapacityTons, 390);
assert.equal(
  baseline.mining.cargoCapacityTons,
  baseline.cargoCapacityTons,
  'mining must use the whole physical hold, not a separate ore-capacity ceiling'
);

const upgraded = runtime.resolveShipRuntimeSetup(miner, {
  installed: {
    reactor: ['reactor2'],
    engine: ['engine1'],
    shield: ['shield2'],
    hull: ['hull2'],
    sensor: ['sensor2'],
    mining: ['mining2'],
    cargo: ['cargo2'],
  },
});

assert.equal(upgraded.hullMaxHp, 72, 'stage I cannot use hull2');
const refitted = runtime.resolveShipRuntimeSetup(
  { ...miner, upgradeStage: 2 },
  { installed: { ...upgraded.installed, hull: ['hull2'] } }
);
assert.equal(refitted.hullMaxHp, Math.round(72 * 1.2) + 16);
assert.equal(upgraded.shieldMaxHp, 108, 'upgraded shield also inherits crew Engineering');
assert.equal(upgraded.sensorModifier, 1.15);
assert.equal(upgraded.cargoCapacityTons, 405);
assert(upgraded.mining.cycleSeconds < baseline.mining.cycleSeconds);

const underpowered = runtime.resolveShipRuntimeSetup(miner, {
  installed: {
    reactor: ['reactor1'],
    engine: ['engine3'],
    sensor: ['sensor3'],
    mining: ['mining3'],
  },
});
assert.equal(underpowered.energy.baseUsed, 42);
assert.equal(underpowered.scanAvailable, false);
assert.equal(underpowered.mining.available, false);

const incompatibleSensor = runtime.resolveShipRuntimeSetup(miner, {
  installed: {
    reactor: ['reactor1'],
    engine: ['engine1'],
    sensor: ['sensor6'],
    mining: ['mining1'],
  },
});
assert.equal(incompatibleSensor.installed.sensor, undefined);
assert.equal(incompatibleSensor.scanAvailable, false);

assert.equal(cargoPolicy.canShipCarryResource(miner, 'ferrite'), true);
assert.equal(cargoPolicy.canShipCarryResource(miner, 'steel'), false);
assert.equal(cargoPolicy.canShipCarryResource(createShip('freighter'), 'steel'), true);

const systems = localSystems.createLocalSpaceShipSystems(
  {
    shieldMaxHp: 50,
    shieldModifier: 1,
    hullMaxHp: 80,
    scanAvailable: true,
    sensorModifier: 1.15,
    sensorCrewSkill: 60,
    reactorOutput: 55,
    reactorContinuousUsed: 28,
  },
  miner.sprite.hardpoints
);
systems.applyCollision({
  asteroidId: 'impact',
  point: { x: 0, y: 0 },
  normal: { x: 1, y: 0 },
  surfaceAnchor: { x: 1, y: 0 },
  mass: 1000,
  impactSpeed: 100,
  kineticEnergy: 10_000_000,
});
const systemSnapshot = systems.snapshot();
assert.equal(systemSnapshot.shield.currentHp, 0);
assert.equal(systemSnapshot.hull.currentHp, 30, 'shield overflow must damage hull');
assert.equal(systemSnapshot.reactor.continuousFree, 27);

const portController = readModuleSource(root, 'src/app/game-controller-port.ts');
const miningController = readModuleSource(root, 'src/app/game-controller-mining.ts');
assert(portController.includes('canShipCarryResource(ship, resourceId)'));
assert(portController.includes('runtime.cargoCapacityTons'));
assert(miningController.includes('systems: miningShipSystems('));
assert(miningController.includes('sensorCrewSkill: runtime.sensorCrewSkill'));

console.log('PASS Phase 2B ship runtime, hull overflow, sensors, reactor and cargo specialization');
