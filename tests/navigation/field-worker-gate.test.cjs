'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { workerGateAvailable } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/npcs/npc-local-field-arrivals.ts'
);
const { getShipDefinition } = loadStandaloneTypeScriptModule(root, 'src/systems/ships/index.ts');
const shipId = 'miner-80m-variant-01';
assert(getShipDefinition(shipId));
const gate = { x: 180, y: 500 };
const local = { npcId: 'other', shipId, position: gate, headingRadians: 0 };
assert(!workerGateAvailable('entering', shipId, gate, [local], () => []));
assert(workerGateAvailable('entering', shipId, gate, [], () => []));
assert(
  workerGateAvailable(
    'entering',
    shipId,
    gate,
    [{ ...local, position: { x: 600, y: 500 } }],
    () => []
  )
);
assert(
  !workerGateAvailable('entering', shipId, gate, [], () => [
    { id: 'player', position: gate, radius: 50 },
  ])
);
const outbound = {
  id: 'leaving',
  position: { x: gate.x + 140, y: gate.y },
  radius: 40,
  intent: { priority: 2, movable: true, waitingSeconds: 0, direction: { x: -1, y: 0 } },
};
assert(!workerGateAvailable('entering', shipId, gate, [], () => [outbound]));
assert(
  workerGateAvailable('entering', shipId, gate, [], () => [
    { ...outbound, intent: { ...outbound.intent, direction: { x: 1, y: 0 } } },
  ])
);
assert(
  workerGateAvailable('entering', shipId, gate, [], () => [
    { ...outbound, position: { x: gate.x + 500, y: gate.y } },
  ])
);
const { LocalPirateTraffic } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/npcs/npc-local-pirate-service.ts'
);
const traffic = new LocalPirateTraffic(2000, 1400, 19);
const npc = {
  id: 'patrol',
  name: 'patrol',
  job: 'patrol',
  shipId: 'patrol-60m-variant-01',
  hullHp: 100,
  locationId: 'field',
};
traffic.reconcile([npc]);
const spawn = traffic.body(npc.id).position;
const waiting = new LocalPirateTraffic(2000, 1400, 19);
waiting.reconcile([npc], undefined, () => [{ id: 'worker', position: spawn, radius: 50 }]);
assert.equal(waiting.body(npc.id), undefined, 'armed traffic must wait outside an occupied entry');
waiting.reconcile([npc], undefined, () => []);
assert.deepEqual(waiting.body(npc.id).position, spawn);
console.log('PASS field worker admission waits for a free existing gate');

const worker = loadStandaloneTypeScriptModule(root, 'src/systems/npcs/npc-worker-primitives.ts');
const workerNpc = {
  hullHp: 100,
  locationId: 'field',
  workLocationId: 'field',
  autonomy: { phase: 'working' },
  cargo: { ore: 9 },
  cargoCapacity: 10,
};
assert.equal(worker.workerAtAssignment(workerNpc, 'field'), true);
assert.equal(worker.workerCargoFull(workerNpc), false);
assert.equal(worker.workerMustExit(workerNpc, 0), true);
workerNpc.cargo.ore = 10;
assert.equal(worker.workerMustExit(workerNpc, 1), true);
workerNpc.combatRecoverySeconds = 1;
assert.equal(worker.workerAtAssignment(workerNpc, 'field'), false);
assert.equal(worker.workerStepSeconds(1), 0.08);
const scan = {
  position: { x: 0, y: 0 },
  headingRadians: 0,
  velocity: { x: 20, y: 0 },
  get speed() {
    return Math.hypot(this.velocity.x, this.velocity.y);
  },
  scanProgress: 0,
};
assert.equal(worker.advanceWorkerScan(scan, 2.5), false);
assert.equal(scan.speed, 20, 'scanning must preserve live velocity');
assert.equal(scan.scanProgress, 0.5);
assert.equal(worker.advanceWorkerScan(scan, 2.5), true);

const steps = loadStandaloneTypeScriptModule(root, 'src/core/simulation-step.ts');
assert.equal(steps.boundedSimulationStep(1, steps.COMBAT_STEP_SECONDS), 0.08);
assert.equal(steps.boundedSimulationStep(1, steps.LOCAL_PHYSICS_STEP_SECONDS), 0.05);
assert.equal(steps.boundedSimulationStep(1, steps.SECTOR_STEP_SECONDS), 0.25);
assert.equal(steps.boundedSimulationStep(0.01, steps.COMBAT_STEP_SECONDS), 0.01);
assert.equal(steps.boundedSimulationStep(-1, steps.COMBAT_STEP_SECONDS), 0);
assert.equal(steps.boundedSimulationStep(NaN, steps.COMBAT_STEP_SECONDS), 0);

const { moveFieldShip } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/navigation/field-ship-routing.ts'
);
const { fieldExitReached, FIELD_EXIT_RADIUS } = loadStandaloneTypeScriptModule(
  root,
  'src/core/local-space-exit.ts'
);
const exitShip = {
  position: { x: 800, y: 500 },
  velocity: { x: 0, y: 0 },
  headingRadians: Math.PI,
  get speed() {
    return Math.hypot(this.velocity.x, this.velocity.y);
  },
};
let exited = false;
for (let frame = 0; frame < 2500 && !exited; frame++) {
  exited = moveFieldShip(
    exitShip,
    gate,
    100,
    0.08,
    [{ id: 'gate-rock', position: gate, radius: 10 }],
    30,
    'grid',
    { combatSpeed: 100, accelerationMetersPerSecond2: 30, turnRateRadiansPerSecond: 1.15 },
    { left: 0, top: 0, right: 1200, bottom: 900 },
    { radius: FIELD_EXIT_RADIUS }
  );
}
assert(
  exited && fieldExitReached(exitShip.position, gate),
  'worker can depart via a reachable gate edge'
);
