'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { PatrolCareerService } = load('src/systems/operations/patrol-career-service.ts');
const { scanPlayerPatrolCargo, settlePlayerPatrolCargo, npcRefusesPatrolStop } = load(
  'src/systems/economy/npc-smuggling-inspection.ts'
);
const { createSectorNpcEconomyStates } = load('src/data/economy/sector-npc-economy.ts');
const { narrowsSector: world } = load('src/data/maps/narrows-sector.ts');

const npcs = createSectorNpcEconomyStates();
const npc = npcs.find((entry) => entry.smuggler);
npc.cargo = { narcotics: 7 };
npc.credits = 100000;
npc.smugglingConcealment = 0;
assert.equal(
  npcRefusesPatrolStop(npc, () => 0),
  true
);
assert.equal(
  npcRefusesPatrolStop(npc, () => 0.99),
  false
);
const player = { credits: 0, cargo: {} };
const patrol = new PatrolCareerService(world, npcs, player);
const dock = world.locations.find(
  (entry) => entry.activities.dock && entry.stationType !== 'pirate'
);
assert.equal(patrol.canInspect(npc.id), false);
assert(patrol.enlist(dock.id));
assert(patrol.canInspect(npc.id));
assert(patrol.acceptInspection(npc.id));
assert.equal(patrol.inspectionTarget(), npc.id);
assert.equal(
  new PatrolCareerService(world, npcs, player, patrol.exportState()).inspectionTarget(),
  null,
  'an unfinished inspection must not survive a career reload'
);
const losses = {};
const evidence = scanPlayerPatrolCargo(npc, 100, () => 0);
assert.equal(npc.cargo.narcotics, 7, 'scanning alone cannot confiscate cargo');
assert.equal(npc.credits, 100000, 'scanning alone cannot charge fines');
const result = settlePlayerPatrolCargo(npc, evidence, (id, amount) => (losses[id] = amount));
assert.equal(result.outcome, 'seized');
assert.equal(result.confiscated, 7);
assert.equal(losses.narcotics, 7);
assert.equal(npc.cargo.narcotics, undefined);
assert.equal(
  npcRefusesPatrolStop(npc, () => 0),
  false
);
assert.equal(result.finePaid, 100000 - npc.credits);
const reward = patrol.recordInspection(npc.id, result.finePaid);
assert(reward > 0);
assert.equal(player.credits, reward);
assert.equal(patrol.inspectionTarget(), null);
assert.equal(patrol.recordInspection(npc.id, result.finePaid), 0);
const restored = new PatrolCareerService(world, npcs, player, patrol.exportState());
assert.equal(restored.snapshot().inspections, 1);
assert.equal(restored.canInspect(npc.id), false);
restored.advanceDay(1);
assert(restored.canInspect(npc.id));
assert.equal(player.credits, reward);
const clean = settlePlayerPatrolCargo(
  npc,
  scanPlayerPatrolCargo(npc, 100, () => 0),
  () => assert.fail('no loss')
);
assert.equal(clean.outcome, 'clear');
console.log('PASS free patrol real cargo and fine accounting, daily repeat protection and restore');

const { LocalSpaceScanClock } = load('src/systems/local-space/local-space-scan-clock.ts');
const { generateMiningSpace } = load('src/systems/local-space/local-space-generator.ts');
const { seededLocalGate, FIELD_EXIT_RADIUS } = load('src/core/local-space-exit.ts');
const { createLocalNpcPhysicalPose } = load('src/systems/npcs/npc-local-physical-pose.ts');
const { moveFieldShip } = load('src/systems/navigation/field-ship-routing.ts');
const { shipFlightBounds } = load('src/core/ship-flight-physics.ts');

const field = generateMiningSpace('inspection-test', 4217, undefined, 'empty');
assert.equal(field.asteroids.length, 0);
const gate = seededLocalGate(field.width, field.height, field.seed);
assert.deepEqual(field.ship.position, gate, 'normal local entry and exit must be retained');
const spawn = { x: field.width - gate.x, y: field.height - gate.y };
const heading = Math.atan2(gate.y - spawn.y, gate.x - spawn.x);
const pose = createLocalNpcPhysicalPose(spawn, heading, 100);
const initialDistance = Math.hypot(pose.position.x - gate.x, pose.position.y - gate.y);
assert(initialDistance > 1000, 'target begins far from the normal exit');
let arrived = false;
for (let i = 0; i < 2000 && !arrived; i++) {
  arrived = moveFieldShip(
    pose,
    gate,
    100,
    0.05,
    [],
    40,
    undefined,
    shipFlightBounds(field.width, field.height),
    { radius: FIELD_EXIT_RADIUS }
  );
}
assert(arrived, 'normal NPC routing must bring the target to the same exit');
const scan = new LocalSpaceScanClock(field);
scan.resetShort();
for (let i = 0; i < 60; i++) assert(!scan.advanceShortTime(0.05, true));
assert(scan.shortProgress(true) > 0.5);
assert(!scan.advanceShortTime(0.05, false));
assert.equal(scan.shortProgress(true), 0);
for (let i = 0; i < 99; i++) assert(!scan.advanceShortTime(0.05, true));
assert(scan.advanceShortTime(0.05, true));
assert.equal(scan.shortProgress(true), 1);
console.log('PASS standard local gate, shared NPC routing and shared short-range scan clock');

// Exercise the real patrol controller without requiring DOM or a route worker.
const contactMap = new WeakMap();
const requestedRoutes = [];
const { orderPatrolStop, tickPatrolLocal, cancelPatrolApproach, startPatrolLocalScan } =
  loadStandaloneTypeScriptModule(
    root,
    'src/app/game-controller-patrol-local.ts',
    {
      'src/app/game-controller-patrol-field.ts': { contacts: contactMap },
      'src/app/game-controller-field-approach.ts': {
        async startFieldApproach(space, center, range, current) {
          if (!current()) return 'stale';
          requestedRoutes.push({ center: { ...center }, range });
          return 'started';
        },
      },
    }
  );
const local = generateMiningSpace('patrol-order-test', 4217, undefined, 'empty');
local.ship.position = { x: 200, y: 200 };
const { getPlayerShipDefinition } = load('src/systems/ships/ship-registry.ts');
const { createLocalSpaceShipSystems } = load('src/systems/local-space/local-space-ship-systems.ts');
const definition = getPlayerShipDefinition('patrol-60m-player-03');
const targetPose = createLocalNpcPhysicalPose({ x: 2500, y: 200 }, Math.PI, 100);
const contact = {
  npc: { id: 'target', name: 'Target', smuggler: false, hullHp: 100, cargo: {} },
  definition,
  systems: createLocalSpaceShipSystems(undefined, definition.sprite.hardpoints),
  pose: targetPose,
  gate: { x: 100, y: 200 },
  performance: {
    combatSpeed: 100,
    turnRateRadiansPerSecond: 1.15,
    accelerationMetersPerSecond2: 30,
  },
  radius: 40,
  range: 180,
  stopRange: 1800,
  stage: 'approaching',
  hold: null,
  radioSeconds: 0,
  departed: false,
  result: null,
};
const messages = [];
const ctx = {
  state: {
    selectedNpcId: 'target',
    localSpace: {
      getSnapshot: () => ({ instance: local, navigationTarget: null }),
      cancelNavigation() {},
      scanClock: { resetShort() {} },
    },
  },
  economy: {
    patrol: {
      inspectionTarget: () => 'target',
      snapshot: () => ({ mandate: true }),
    },
  },
  systemLog: { write: (message) => messages.push(message) },
};
contactMap.set(ctx, contact);
const before = { ...targetPose.position };
tickPatrolLocal(ctx, 0.05);
assert.notDeepEqual(targetPose.position, before, 'NPC moves before any player command');
orderPatrolStop(ctx);
assert.equal(contact.stage, 'stop-approach', 'distant stop order is accepted');
assert.equal(requestedRoutes.length, 1, 'stop order starts native approach immediately');
assert.equal(contact.radioSeconds, 0, 'radio order waits for range');
local.ship.position = { x: targetPose.position.x - 1000, y: targetPose.position.y };
tickPatrolLocal(ctx, 0.05);
assert.equal(contact.stage, 'stopping', 'entering radio range sends the stop order');
assert.equal(contact.radioSeconds, 2.5);
assert(messages.some((message) => message.includes('BESTÄTIGT')));
contact.stage = 'stop-approach';
cancelPatrolApproach(ctx);
assert.equal(contact.stage, 'approaching', 'manual navigation cancels automatic interception');


// One click owns the approach and measurement, even when the first route ends short.
async function verifySingleClickScan() {
  const clock = new LocalSpaceScanClock(local);
  let navigationTarget = null;
  let inspections = 0;
  contact.stage = 'stopped';
  contact.hold = { ...targetPose.position };
  targetPose.velocity = { x: 0, y: 0 };
  contact.skill = 20;
  ctx.state.localSpace = {
    getSnapshot: () => ({ instance: local, navigationTarget, scanAvailable: true }),
    cancelNavigation() {
      navigationTarget = null;
    },
    scanClock: clock,
  };
  ctx.economy.patrol.canInspect = () => true;
  ctx.economy.patrol.recordInspection = () => ++inspections;
  local.ship.position = { x: targetPose.position.x - 600, y: targetPose.position.y };
  await startPatrolLocalScan(ctx);
  assert(contact.scanApproach, 'one click retains the scan order');
  const routeCount = requestedRoutes.length;
  local.ship.position = { x: targetPose.position.x - 210, y: targetPose.position.y };
  for (let i = 0; i < 21; i++) tickPatrolLocal(ctx, 0.05);
  await Promise.resolve();
  assert(contact.scanApproach, 'ending outside scan range must not discard the order');
  assert(requestedRoutes.length > routeCount, 'automatically retry the short approach');
  navigationTarget = { x: targetPose.position.x - 148, y: targetPose.position.y };
  local.ship.position = { x: targetPose.position.x - 170, y: targetPose.position.y };
  tickPatrolLocal(ctx, 0.05);
  assert(contact.scanning, 'measurement starts inside range before route completion');
  assert.equal(navigationTarget, null, 'the approach ends on entry into scan range');
  assert(clock.shortProgress(true) > 0);
  for (let i = 0; i < 98; i++) tickPatrolLocal(ctx, 0.05);
  assert.equal(inspections, 0, 'five seconds are required');
  tickPatrolLocal(ctx, 0.05);
  assert.equal(inspections, 1, 'one click completes the inspection');
  assert.equal(contact.stage, 'released');
}
verifySingleClickScan().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
