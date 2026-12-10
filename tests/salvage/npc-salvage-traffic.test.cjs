'use strict';

const { readModuleSource } = require('../module-source.cjs');

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const { seededLocalGate } = loadStandaloneTypeScriptModule(root, 'src/core/local-space-exit.ts');
const policyPath = 'src/systems/navigation/field-simulation-lod.ts';
const policy = loadStandaloneTypeScriptModule(root, policyPath);
const localSalvage = loadStandaloneTypeScriptModule(
  root,
  'src/systems/npcs/npc-local-salvage-service.ts',
  { [policyPath]: policy }
);
const workerHelpers = loadStandaloneTypeScriptModule(
  root,
  'src/systems/npcs/npc-local-salvage-helpers.ts'
);
const npcUpgrades = loadStandaloneTypeScriptModule(root, 'src/systems/npcs/npc-upgrade-service.ts');
const shipRegistry = loadStandaloneTypeScriptModule(root, 'src/systems/ships/ship-registry.ts');
const shipRuntime = loadStandaloneTypeScriptModule(root, 'src/systems/ships/ship-runtime.ts');
const salvageProgress = loadStandaloneTypeScriptModule(
  root,
  'src/systems/salvage/salvage-operation-progress.ts'
);

function salvager(id, preference) {
  return {
    id,
    name: 'Test Salvager',
    role: 'salvager',
    job: 'salvager',
    shipId: 'salvage-100m-variant-01',
    locationId: 'wreck-field',
    credits: 3000000,
    cargoCapacity: 20,
    normalCargoCapacity: 7,
    cargo: {},
    workResourceIds: ['steel'],
    workLocationId: 'wreck-field',
    fuel: 155,
    fuelCapacity: 155,
    fuelUse: 0.88,
    hullHp: 82,
    hullMaxHp: 82,
    aggression: preference === 'risky' ? 80 : 20,
    workRiskPreference: preference,
    autonomy: {
      phase: 'working',
      secondsRemaining: 0,
      lastLocationId: 'wreck-field',
      wasTravelling: false,
    },
    activityId: 'dock',
    activity: 'Wartet',
    successfulRuns: 0,
  };
}

function field() {
  return {
    id: 'wreck-field-test',
    sourceLocationId: 'wreck-field',
    seed: 91,
    width: 1000,
    height: 800,
    wrecks: [
      {
        id: 'wreck-a',
        name: 'Testwrack',
        kind: 'freighter',
        quality: 3,
        position: { x: 500, y: 400 },
        radius: 45,
        rotation: 0,
        integrity: 70,
        resources: [
          { resourceId: 'steel', initialAmount: 80, remainingAmount: 80 },
          { resourceId: 'ship-parts', initialAmount: 40, remainingAmount: 40 },
        ],
        component: null,
        componentStatus: 'none',
        inspected: false,
      },
    ],
  };
}

{
  const npc = salvager('salvager-lifecycle', 'safe');
  const shipDefinition = shipRegistry.getShipDefinition(npc.shipId);
  assert(shipDefinition);
  const installed = npcUpgrades.ensureNpcInstalledComponents(npc);
  const setup = shipRuntime.resolveShipRuntimeSetup(shipDefinition, { installed }).salvage;
  const crewSkill = workerHelpers.salvageWorkerCrewSkill(npc);
  const expectedCycle = salvageProgress.salvageWorkCycleSeconds(setup.cycleSeconds, crewSkill);
  assert.equal(workerHelpers.salvageWorkerCycleSeconds(npc), expectedCycle);
  const restingNpc = {
    ...salvager('salvager-resting', 'safe'),
    autonomy: {
      phase: 'resting',
      secondsRemaining: 10,
      lastLocationId: 'wreck-field',
      wasTravelling: false,
    },
  };
  const salvageField = field();
  let departed = false;
  let firstRequestedAmount = null;
  const service = localSalvage.createNpcLocalSalvageService({
    locationId: 'wreck-field',
    field: salvageField,
    salvagers: [npc, restingNpc],
    recover: (worker, resourceId, requested) => {
      firstRequestedAmount ??= requested;
      const used = Object.values(worker.cargo).reduce((sum, value) => sum + value, 0);
      const accepted = Math.min(requested, worker.cargoCapacity - used);
      worker.cargo[resourceId] = (worker.cargo[resourceId] ?? 0) + accepted;
      return accepted;
    },
    depart: () => {
      departed = true;
      return true;
    },
  });

  assert.equal(
    service.ships.length,
    1,
    'only NPCs in the shared working phase may enter the salvage field'
  );
  const first = { ...service.ships[0].position };
  assert.deepEqual(
    first,
    seededLocalGate(salvageField.width, salvageField.height, salvageField.seed),
    'NPC salvager enters at the same seeded gate as the player'
  );

  let sawApproach = false;
  let sawScan = false;
  let scanSeconds = 0;
  let salvageWorkSeconds = 0;
  let firstRecoverySeconds = null;
  let sawSalvage = false;
  let sawExit = false;
  for (let step = 0; step < 12000 && !departed; step += 1) {
    const scanningBeforeTick = service.ships[0]?.phase === 'scanning';
    const salvagingBeforeTick = service.ships[0]?.phase === 'salvaging';
    service.tick(0.08);
    if (scanningBeforeTick) scanSeconds += 0.08;
    if (salvagingBeforeTick && firstRecoverySeconds === null) salvageWorkSeconds += 0.08;
    const ship = service.ships[0];
    if (firstRecoverySeconds === null && salvageField.wrecks[0].resources[0].remainingAmount < 80) {
      firstRecoverySeconds = salvageWorkSeconds;
    }
    if (!ship) continue;
    if (ship.phase === 'approaching') sawApproach = true;
    if (ship.phase === 'scanning' && ship.scanProgress > 0) sawScan = true;
    if (ship.phase === 'salvaging' && ship.salvageActive) sawSalvage = true;
    if (ship.phase === 'exiting') sawExit = true;
  }

  assert(sawApproach);
  assert(sawScan, 'NPC salvager must scan a wreck before stripping it');
  assert(
    Math.abs(scanSeconds - 2.8) <= 0.08,
    'NPC salvage inspection must use the same 2.8-second scan as the player'
  );
  assert(
    firstRecoverySeconds !== null && Math.abs(firstRecoverySeconds - expectedCycle) <= 0.08,
    'NPC salvage must use the same equipment and crew cycle time as the player'
  );
  assert.equal(
    firstRequestedAmount,
    workerHelpers.recoveryAmount(npc, salvageField.wrecks[0]),
    'NPC yield must use its installed equipment and salvage crew'
  );
  assert(sawSalvage);
  assert(sawExit);
  assert(departed, 'full NPC salvager must hand back to sector travel after leaving');
  assert.equal(
    Object.values(npc.cargo).reduce((sum, value) => sum + value, 0),
    20,
    'NPC salvager must keep working until cargo is full'
  );
  assert(
    salvageField.wrecks[0].resources.reduce((sum, entry) => sum + entry.remainingAmount, 0) < 120,
    'NPC salvage must deplete the same visible wreck resources'
  );
}

{
  const npc = salvager('salvager-drifting-work-point', 'safe');
  const salvageField = field();
  const service = localSalvage.createNpcLocalSalvageService({
    locationId: 'wreck-field',
    field: salvageField,
    salvagers: [npc],
    resolveLocalCollisions: false,
    recover: () => 0,
    depart: () => false,
  });
  for (let step = 0; step < 5000 && service.ships[0]?.phase !== 'scanning'; step += 1) {
    service.tick(0.08);
  }
  const worker = service.ships[0];
  assert.equal(worker?.phase, 'scanning', 'NPC must reach work range before inspecting');
  const progressBeforeDrift = worker.scanProgress;
  const originalWreckPosition = { ...salvageField.wrecks[0].position };
  salvageField.wrecks[0].position = {
    x: worker.position.x < 500 ? 850 : 150,
    y: worker.position.y < 400 ? 650 : 150,
  };
  service.tick(0.08);
  assert.equal(
    worker.scanProgress,
    progressBeforeDrift,
    'inspection pauses while the NPC is outside the moving wreck work range'
  );
  assert(
    Math.hypot(worker.velocity.x, worker.velocity.y) > 0,
    'NPC uses powered flight to follow the wreck instead of snapping its velocity to zero'
  );
  salvageField.wrecks[0].position = originalWreckPosition;
  for (let step = 0; step < 500 && worker.phase !== 'salvaging'; step += 1) service.tick(0.08);
  assert.equal(
    salvageField.wrecks[0].inspected,
    true,
    'inspection resumes after work range is restored'
  );
  assert.equal(worker.phase, 'salvaging');
  const workBeforeDrift = worker.workAccumulator;
  salvageField.wrecks[0].position = {
    x: worker.position.x < 500 ? 850 : 150,
    y: worker.position.y < 400 ? 650 : 150,
  };
  service.tick(0.08);
  assert.equal(worker.salvageActive, false, 'salvage beam stops outside physical work range');
  assert.equal(worker.workAccumulator, workBeforeDrift, 'resource cycle pauses outside work range');
}

const minerSource = readModuleSource(root, 'src/systems/npcs/npc-local-mining-service.ts');
const salvageSource = fs.readFileSync(
  path.join(root, 'src/systems/npcs/npc-local-salvage-service.ts'),
  'utf8'
);
const salvageHelpers = readModuleSource(root, 'src/systems/npcs/npc-local-salvage-helpers.ts');
assert(
  minerSource.includes('createMiningEventController'),
  'NPC miners must use the exact player mining event controller'
);
assert(
  salvageSource.includes('createSalvageEventController'),
  'NPC salvagers must use the exact player salvage event controller'
);
assert(
  minerSource.includes("npc.workRiskPreference === 'risky'") &&
    salvageHelpers.includes("npc.workRiskPreference === 'risky'"),
  'NPC workers must choose their player event options from a persistent safe-or-risk preference'
);
assert(
  minerSource.includes("kind: 'mining'") && salvageSource.includes("kind: 'salvage'"),
  'NPC event choices and player-equivalent outcomes must be persisted for inspection'
);

console.log('PASS NPC salvagers enter, scan, salvage until full, resolve player events and leave');

{
  const npc = salvager('remote-salvager-handoff', 'safe');
  const remoteField = field();
  const stock = () =>
    remoteField.wrecks[0].resources.reduce((sum, item) => sum + item.remainingAmount, 0);
  const cargo = () => Object.values(npc.cargo).reduce((sum, amount) => sum + amount, 0);
  const initial = stock() + cargo();
  const options = {
    locationId: 'wreck-field',
    field: remoteField,
    salvagers: [npc],
    recover: (worker, resourceId, requested) => {
      const accepted = Math.min(requested, worker.cargoCapacity - cargo());
      worker.cargo[resourceId] = (worker.cargo[resourceId] ?? 0) + accepted;
      return accepted;
    },
    depart: () => true,
  };
  let service = localSalvage.createNpcLocalSalvageService(options);
  for (let step = 0; step < 2000 && cargo() === 0; step++) {
    policy.withFieldSimulationLod('abstract', () => service.tick(0.2));
  }
  assert(cargo() > 0, 'remote worker must recover real wreck resources before entry');
  assert.equal(stock() + cargo(), initial, 'remote extraction must conserve stock');
  const saved = structuredClone(service.ships);
  service = localSalvage.createNpcLocalSalvageService({ ...options, initialWorkers: saved });
  assert.equal(service.ships[0].npcId, npc.id);
  assert.deepEqual(service.ships[0].position, saved[0].position);
  assert.equal(service.ships[0].workAccumulator, saved[0].workAccumulator);
  for (let step = 0; step < 200 && service.ships.length; step++) service.tick(0.05);
  assert.equal(stock() + cargo(), initial, 'entry and restore must not duplicate extraction');
}
console.log('PASS remote salvage extraction and worker checkpoint handoff');
