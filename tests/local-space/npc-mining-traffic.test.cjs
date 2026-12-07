'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const localMining = loadStandaloneTypeScriptModule(
  root,
  'src/systems/npcs/npc-local-mining-service.ts'
);
const miningHelpers = loadStandaloneTypeScriptModule(
  root,
  'src/systems/npcs/npc-local-mining-helpers.ts'
);

const { seededLocalGate } = loadStandaloneTypeScriptModule(root, 'src/core/local-space-exit.ts');

const fieldSeed = 417;
const miner = {
  id: 'npc-miner-test',
  name: 'Acastus Avern',
  role: 'miner',
  job: 'miner',
  shipId: 'miner-80m-variant-01',
  locationId: 'test-field',
  credits: 3000000,
  cargoCapacity: 20,
  normalCargoCapacity: 7,
  cargo: {},
  workResourceIds: ['ferrite'],
  workLocationId: 'test-field',
  fuel: 145,
  fuelCapacity: 145,
  fuelUse: 0.86,
  hullHp: 72,
  hullMaxHp: 72,
  aggression: 20,
  autonomy: {
    phase: 'working',
    secondsRemaining: 0,
    lastLocationId: 'test-field',
    wasTravelling: false,
  },
  activityId: 'dock',
  activity: 'Wartet',
  successfulRuns: 0,
};

const asteroid = {
  id: 'rock',
  kind: 'resource',
  routeBlocking: true,
  position: { x: 500, y: 400 },
  radius: 35,
  rotation: 0,
  physics: {
    mass: 100,
    centerOfMassOffset: { x: 0, y: 0 },
    velocity: { x: 0, y: 0 },
    angularVelocity: 0,
    momentOfInertia: 100,
  },
  deposits: [
    {
      resourceId: 'ferrite',
      oreType: 'Ferrite',
      oreRemaining: 100,
      oreCapacity: 100,
      identified: false,
    },
  ],
  scanLevel: 'unscanned',
};

let departed = false;
let elapsedSeconds = 0;
let miningStartedAt = null;
let firstMiningCycleAt = null;
const miningRequests = [];
const restingMiner = {
  ...miner,
  id: 'npc-miner-resting',
  cargo: {},
  autonomy: {
    phase: 'resting',
    secondsRemaining: 10,
    lastLocationId: 'test-field',
    wasTravelling: false,
  },
};

const service = localMining.createNpcLocalMiningService({
  locationId: 'test-field',
  seed: fieldSeed,
  width: 1000,
  height: 800,
  miners: [miner, restingMiner],
  getAsteroids: () => [asteroid],
  mine: (npc, resourceId, requested) => {
    miningRequests.push(requested);
    if (firstMiningCycleAt === null) firstMiningCycleAt = elapsedSeconds + 0.08;
    const free =
      npc.cargoCapacity - Object.values(npc.cargo).reduce((sum, value) => sum + value, 0);
    const accepted = Math.min(requested, free);
    npc.cargo[resourceId] = (npc.cargo[resourceId] ?? 0) + accepted;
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
  'only NPCs in the shared working phase may enter the mining field'
);
const first = { ...service.ships[0].position };
assert.deepEqual(
  first,
  seededLocalGate(1000, 800, fieldSeed),
  'NPC miner must enter at the same seeded gate as the player'
);

let sawFlight = false;
let sawScan = false;
let sawMining = false;
let sawExit = false;
for (let step = 0; step < 10000 && !departed; step += 1) {
  const before = service.ships[0];
  if (before?.phase === 'scanning') {
    const dx = asteroid.position.x - before.position.x;
    const dy = asteroid.position.y - before.position.y;
    const length = Math.hypot(dx, dy);
    asteroid.position = {
      x: asteroid.position.x + (dx / length) * 0.4,
      y: asteroid.position.y + (dy / length) * 0.4,
    };
    const progress = before.scanProgress;
    service.tick(0.08);
    assert(
      before.phase === 'mining' || (before.phase === 'scanning' && before.scanProgress > progress),
      'nearby drifting ore must be scanned continuously'
    );
  } else {
    service.tick(0.08);
  }
  elapsedSeconds += 0.08;
  const ship = service.ships[0];
  if (!ship) continue;
  if (ship.phase === 'mining' && miningStartedAt === null) miningStartedAt = elapsedSeconds;
  if (ship.phase === 'approaching') sawFlight = true;
  if (ship.phase === 'scanning' && ship.scanProgress > 0) sawScan = true;
  if (ship.phase === 'mining' && ship.laserActive) sawMining = true;
  if (ship.phase === 'exiting') sawExit = true;
}

assert(sawFlight, 'NPC miner must visibly fly from the perimeter to an asteroid');
assert(sawScan, 'NPC miner must complete a visible scan before extraction');
assert(sawMining, 'NPC miner must visibly enter an active laser-mining phase');
assert(sawExit, 'loaded NPC miner must fly back out through the field perimeter');
assert(departed, 'NPC miner must hand back to sector travel after leaving local space');
assert.equal(
  service.ships.length,
  0,
  'exited miner must disappear only after crossing the boundary'
);
assert.equal(miner.cargo.ferrite, 20, 'local mining must fill the NPC cargo completely');
assert.equal(miningRequests[0], miningHelpers.miningWorkerYieldAmount(miner));
assert(miningStartedAt !== null && firstMiningCycleAt !== null);
const expectedMiningCycle = miningHelpers.miningWorkerCycleSeconds(miner);
assert(
  Math.abs(firstMiningCycleAt - miningStartedAt - expectedMiningCycle) <= 0.08,
  'the first NPC ore cycle must use its installed mining components and crew skill'
);
assert(
  asteroid.deposits[0].oreRemaining < 100,
  'local NPC mining must deplete the visible asteroid'
);

console.log('PASS NPC miners enter, scan, mine until full and leave asteroid fields');

const loadedMiner = {
  ...miner,
  cargo: { ferrite: 20 },
  autonomy: { ...miner.autonomy, phase: 'working' },
};
let resumedDeparture = 0;
const restoredLoaded = localMining.createNpcLocalMiningService({
  locationId: 'test-field',
  seed: fieldSeed,
  width: 1000,
  height: 800,
  miners: [loadedMiner],
  getAsteroids: () => [asteroid],
  mine: () => {
    throw new Error('Full worker must not mine again');
  },
  depart: (npc) => {
    resumedDeparture++;
    npc.autonomy.phase = 'thinking';
    return true;
  },
});
assert.equal(
  restoredLoaded.ships.length,
  1,
  'full miners need a departure path after losing a pose'
);
assert.equal(restoredLoaded.ships[0].phase, 'exiting');
restoredLoaded.tick(0.08);
restoredLoaded.tick(0.08);
assert.equal(resumedDeparture, 1);
assert.equal(restoredLoaded.ships.length, 0);
assert.equal(loadedMiner.cargo.ferrite, 20);
console.log('PASS full miner reentry completes physical departure without new extraction');

// The former work point has become blocked by a barren neighboring asteroid.
const recoveryNpc = {
  ...miner,
  id: 'miner-recovery',
  cargo: {},
  autonomy: { ...miner.autonomy, phase: 'working' },
};
const oreRock = structuredClone(asteroid);
oreRock.position = { x: 500, y: 400 };
oreRock.deposits[0].oreRemaining = 100;
const blocker = {
  ...structuredClone(oreRock),
  id: 'empty-blocker',
  position: { x: 583, y: 400 },
  deposits: [],
};
const recoveryService = localMining.createNpcLocalMiningService({
  locationId: 'test-field',
  width: 1000,
  height: 800,
  miners: [recoveryNpc],
  getAsteroids: () => [oreRock, blocker],
  mine: () => 0,
  depart: () => true,
});
const recovering = recoveryService.ships[0];
recovering.position = { x: 250, y: 400 };
recovering.velocity = { x: 0, y: 0 };
recovering.phase = 'approaching';
recovering.targetAsteroidId = oreRock.id;
recovering.routeState = {
  target: { ...blocker.position },
  points: [recovering.position, blocker.position],
  index: 1,
};
recovering.trafficProgress = {
  id: recoveryNpc.id,
  priority: 1,
  fixed: false,
  waiting: 9,
  sampleSeconds: 0,
  sampleDistance: 333,
  escapeBlockedSeconds: 0,
};
recoveryService.tick(0.0625);
assert.equal(recovering.targetAsteroidId, oreRock.id);
assert(recovering.routeState, 'recovery must plan a reachable alternative berth');
assert(
  Math.hypot(
    recovering.routeState.target.x - blocker.position.x,
    recovering.routeState.target.y - blocker.position.y
  ) >=
    blocker.radius + 65,
  'the alternate berth clears the empty neighboring asteroid'
);

const { recoverWorkerApproach, rejectedWorkerTargets, validWorkerApproachRecovery } =
  loadStandaloneTypeScriptModule(root, 'src/systems/npcs/npc-worker-primitives.ts');
const workOwner = {};
let retries = 0;
let switches = 0;
for (let seconds = 0; seconds < 60; seconds++) {
  recoverWorkerApproach(
    workOwner,
    'fast-rock',
    1,
    1,
    false,
    () => {
      retries++;
      return true;
    },
    () => {
      switches++;
    }
  );
}
assert.equal(retries, 1, 'a moving target with no work progress gets one alternate approach');
assert.equal(switches, 1, 'a failed moving target is released even without traffic waiting');
assert.deepEqual(rejectedWorkerTargets(workOwner), ['fast-rock']);
assert(validWorkerApproachRecovery(JSON.parse(JSON.stringify(workOwner.workRecovery))));
assert(!validWorkerApproachRecovery({ ...workOwner.workRecovery, elapsed: -1 }));
console.log('PASS shared worker recovery rejects persistent moving targets');

const { stabilizeWorkTarget, WORK_TARGET_DRIFT_SPEED } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/local-space/work-target-stabilization.ts'
);
const fastRock = structuredClone(oreRock);
fastRock.physics.velocity = { x: 48, y: 0 };
fastRock.position = { x: 200, y: 100 };
const tug = { position: { x: 100, y: 100 }, velocity: { x: 0, y: 0 } };
const tractor = { range: 340, shipMass: 1000 };
const initialMomentum = fastRock.physics.mass * 48;
assert(!stabilizeWorkTarget(tug, fastRock, undefined, 0.05, []));
assert(!stabilizeWorkTarget(tug, fastRock, { ...tractor, range: 50 }, 0.05, []));
const obstruction = { ...fastRock, id: 'beam-blocker', position: { x: 150, y: 100 } };
assert(!stabilizeWorkTarget(tug, fastRock, tractor, 0.05, [obstruction]));
for (let step = 0; step < 300; step++) {
  stabilizeWorkTarget(tug, fastRock, tractor, 0.05, [fastRock]);
}
assert(Math.abs(fastRock.physics.velocity.x - WORK_TARGET_DRIFT_SPEED) < 1e-8);
assert(
  Math.abs(
    fastRock.physics.mass * fastRock.physics.velocity.x +
      tractor.shipMass * tug.velocity.x -
      initialMomentum
  ) < 1e-7
);
assert(!stabilizeWorkTarget(tug, fastRock, tractor, 0.05, [fastRock]));
console.log('PASS work tractor respects range, obstruction, drift floor and momentum');
