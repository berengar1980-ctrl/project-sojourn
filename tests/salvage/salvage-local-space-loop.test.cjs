'use strict';

const { readModuleSource } = require('../module-source.cjs');

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const generator = loadStandaloneTypeScriptModule(
  root,
  'src/systems/salvage/salvage-field-generator.ts'
);
const local = loadStandaloneTypeScriptModule(
  root,
  'src/systems/salvage/salvage-local-space-service.ts'
);

const field = generator.generateSalvageField('drift-wreck', 31337, 2);
const wreck = field.wrecks[0];
let collected = 0;
const service = local.createSalvageLocalSpaceService({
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
  collect(_resourceId, amount) {
    collected += amount;
    return amount;
  },
});

service.selectWreck(wreck.id);
service.startInspect(wreck.id);
for (let index = 0; index < 700; index += 1) service.tick(0.05);
assert.equal(wreck.inspected, true, 'approach must transition into a real wreck inspection');
assert.equal(service.getSnapshot().phase, 'idle');

const inspectionSnapshot = service.getSnapshot();
if (inspectionSnapshot.salvageEvent) {
  const safeChoice = inspectionSnapshot.salvageEvent.choices.find(
    (choice) => choice.risk === 'safe'
  );
  assert(safeChoice, 'wreck events must expose a safe decision path');
  service.resolveSalvageEvent(safeChoice.id);
  for (let index = 0; index < 200; index += 1) service.tick(0.05);
  assert.equal(service.getSnapshot().salvageEvent, null);
  assert.equal(service.getSnapshot().salvageEventRecoverySeconds, 0);
}

// Broad sensor sweep sees the object, but must never leak actual loot amounts.
const scanField = generator.generateSalvageField('survey-field', 125, 1);
const scanService = local.createSalvageLocalSpaceService({
  field: scanField,
  setup: {
    available: true,
    yieldMultiplier: 1,
    chanceBonus: 0,
    cycleSeconds: 0.1,
    cargoCapacityTons: 260,
    reactorOutput: 40,
    continuousPowerUsed: 16,
  },
  crewSkill: 65,
  approachSpeed: 400,
  collect() {
    return 0;
  },
});
const nearby = scanField.wrecks[0];
const shipPoint = scanService.getSnapshot().ship.position;
nearby.position = { x: shipPoint.x + 80, y: shipPoint.y + 40 };
scanService.startLongRangeScan();
for (let frame = 0; frame < 105; frame += 1) scanService.tick(0.05);
assert.equal(nearby.scanLevel, 'surveyed', 'shared asteroid long-range scan must discover contact');
assert.equal(nearby.inspected, false, 'long-range scan must not reveal cargo contents');
assert.equal(scanService.getSnapshot().longRangeScanProgress, null, 'five-second scan completes');
const catchup = local.createSalvageLocalSpaceService({
  field: generator.generateSalvageField('catch-up', 301, 1),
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
  collect() {
    return 0;
  },
});
catchup.startLongRangeScan();
catchup.tick(0.12);
assert(
  catchup.getSnapshot().longRangeScanProgress > 0.02,
  'slow frames must advance elapsed scan time instead of dropping everything above 50ms'
);

const combatReturn = local.createSalvageLocalSpaceService({
  field: generator.generateSalvageField('combat-condition', 302, 1),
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
  hardpoints: { shield: { maxHp: 100, modifier: 1 } },
  systems: {
    shieldMaxHp: 140,
    shieldModifier: 1.2,
    hullMaxHp: 240,
    hullCurrentHp: 190,
    scanAvailable: true,
    sensorModifier: 1,
    sensorCrewSkill: 0,
    reactorOutput: 40,
    reactorContinuousUsed: 16,
  },
  collect() {
    return 0;
  },
});
assert.equal(combatReturn.getSnapshot().shield.maxHp, 140);
assert.equal(combatReturn.getSnapshot().hull.currentHp, 190);
combatReturn.syncCombatPose({ x: 100, y: 120 }, 0.4, { x: 4, y: -2 }, undefined, {
  shieldHp: 27,
  hullHp: 83,
});
assert.equal(combatReturn.getSnapshot().shield.currentHp, 27);
assert.equal(combatReturn.getSnapshot().hull.currentHp, 83);

const pausedField = generator.generateSalvageField('combat-work-pause', 303, 1);
const pausedWreck = pausedField.wrecks[0];
pausedWreck.inspected = true;
let pausedWorkCargo = 0;
const pausedWork = local.createSalvageLocalSpaceService({
  field: pausedField,
  setup: {
    available: true,
    yieldMultiplier: 1,
    chanceBonus: 0,
    cycleSeconds: 4,
    cargoCapacityTons: 260,
    reactorOutput: 40,
    continuousPowerUsed: 16,
  },
  crewSkill: 0,
  approachSpeed: 400,
  collect(_resourceId, amount) {
    pausedWorkCargo += amount;
    return amount;
  },
});
const workPosition = () => ({
  x: pausedWreck.position.x + pausedWreck.radius + 105,
  y: pausedWreck.position.y,
});
pausedWork.syncCombatPose(workPosition(), 0, { x: 0, y: 0 });
pausedWork.startStrip(pausedWreck.id, pausedWreck.resources[0].resourceId);
for (let frame = 0; frame < 20; frame += 1) pausedWork.tick(0.05);
const savedWorkProgress = pausedWork.getSnapshot().operationProgress;
assert(savedWorkProgress > 0 && savedWorkProgress < 1);
pausedWork.syncCombatPose({ x: 300, y: 300 }, 0, { x: 0, y: 0 }, undefined, undefined, {
  preserveWork: true,
  combatActive: true,
});
assert.equal(pausedWork.getSnapshot().phase, 'stripping');
assert.equal(pausedWork.getSnapshot().operationProgress, savedWorkProgress);
pausedWork.syncCombatPose({ x: 100, y: 100 }, 0, { x: 0, y: 0 }, undefined, undefined, {
  preserveWork: true,
  combatActive: false,
});
assert.equal(pausedWork.getSnapshot().phase, 'approaching');
for (let frame = 0; frame < 1200 && pausedWork.getSnapshot().phase !== 'stripping'; frame += 1) {
  pausedWork.tick(0.05);
}
assert.equal(pausedWork.getSnapshot().phase, 'stripping');
assert(pausedWork.getSnapshot().operationProgress >= savedWorkProgress);
for (let frame = 0; frame < 120 && pausedWorkCargo === 0; frame += 1) pausedWork.tick(0.05);
assert(pausedWorkCargo > 0, 'salvage work must resume after combat returns the player to range');

const firstDeposit = wreck.resources[0];
const before = firstDeposit.remainingAmount;
service.syncCombatPose({ x: wreck.position.x + wreck.radius + 105, y: wreck.position.y }, 0, {
  x: 0,
  y: 0,
});
service.startStrip(wreck.id, firstDeposit.resourceId);
for (let index = 0; index < 400 && collected === 0; index += 1) service.tick(0.05);
assert(collected > 0, 'stripping must collect physical salvage cargo');
assert(firstDeposit.remainingAmount < before, 'stripping must deplete the selected wreck reserve');
assert(service.getSnapshot().recoverySerial > 0);

// Multi-resource stripping keeps the original cycle rate, skips depleted selected
// deposits and never recovers an explicitly deselected resource.
const multiField = generator.generateSalvageField('multi-resource', 604, 1);
const multiWreck = multiField.wrecks[0];
multiWreck.inspected = true;
multiWreck.boardingHostiles = 3;
multiWreck.boardingHostilesRemaining = 3;
multiWreck.boardingAttempts = 1;
multiWreck.boardingLastOutcome = 'enemy_win';
multiWreck.resources.splice(
  0,
  multiWreck.resources.length,
  { resourceId: 'electronics', initialAmount: 2, remainingAmount: 2 },
  { resourceId: 'ship-parts', initialAmount: 3, remainingAmount: 3 },
  { resourceId: 'steel', initialAmount: 4, remainingAmount: 4 }
);
const multiCargo = {};
const multi = local.createSalvageLocalSpaceService({
  field: multiField,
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
  collect(resourceId, amount) {
    multiCargo[resourceId] = (multiCargo[resourceId] ?? 0) + amount;
    return amount;
  },
});
multi.syncCombatPose(
  { x: multiWreck.position.x + multiWreck.radius + 105, y: multiWreck.position.y },
  0,
  { x: 0, y: 0 }
);
assert.equal(multi.startStrip(multiWreck.id, []).phase, 'idle');
multi.startStrip(multiWreck.id, ['electronics', 'ship-parts']);
for (let frame = 0; frame < 400 && multi.getSnapshot().phase !== 'idle'; frame += 1) {
  multi.tick(0.05);
}
assert.deepEqual(multiCargo, { electronics: 2, 'ship-parts': 3 });
assert.equal(multiWreck.resources[2].remainingAmount, 4);
assert.equal(multi.getSnapshot().phase, 'idle');
assert.equal(multi.getSnapshot().activeResourceId, null);

const selector = loadStandaloneTypeScriptModule(root, 'src/ui/salvage/salvage-work-selector.ts');
const allChoices = ['resource:electronics', 'resource:ship-parts', 'resource:steel'];
const selected = selector.toggleSalvageWorkChoice(new Set(), 'all', allChoices);
assert.deepEqual([...selected], allChoices);
const partial = selector.toggleSalvageWorkChoice(selected, 'resource:steel', allChoices);
assert.deepEqual([...partial], allChoices.slice(0, 2));
assert.deepEqual(
  [...selector.toggleSalvageWorkChoice(partial, 'resource:steel', allChoices)],
  allChoices
);
assert.deepEqual(
  [...selector.toggleSalvageWorkChoice(selected, 'component', allChoices)],
  ['component']
);

const shipPosition = service.getSnapshot().ship.position;
service.startNavigation({ x: shipPosition.x + 80, y: shipPosition.y + 40 });
assert.equal(service.getSnapshot().phase, 'navigating');
for (let index = 0; index < 400 && service.getSnapshot().phase !== 'idle'; index += 1) {
  service.tick(0.05);
}
assert.equal(service.getSnapshot().phase, 'idle');

const controller = readModuleSource(root, 'src/app/game-controller.ts');
const scene = readModuleSource(root, 'src/app/game-controller-salvage.ts');
const panel = readModuleSource(root, 'src/ui/salvage/salvage-space-panel.ts');
const renderer = readModuleSource(root, 'src/ui/salvage/salvage-space-renderer.ts');

assert(controller.includes("mode === 'salvage-space'"));
assert(controller.includes('salvageLocationById'));
assert(scene.includes('generateSalvageField'));
assert(scene.includes('economy: SalvageEconomyService'));
assert(panel.includes('NAHBEREICHSSCAN'));
assert(panel.includes('BERGUNG STARTEN'));
assert(panel.includes('onComponent(wreck.id)'));
assert(!panel.includes('dialog'), 'salvage interaction must remain embedded in local-space UI');
assert(renderer.includes('drawSalvageContainer3d'));
assert(renderer.includes('pickWreck'));
assert(
  renderer.includes('shipHardpoints.collectionPoints ?? hardpoints') &&
    renderer.includes('destinations[index % destinations.length]') &&
    renderer.includes('for (const emitter of emitters)'),
  'salvage beams use emitters while particles travel to individual collection points'
);

const driftingField = generator.generateSalvageField('moving-work', 31337, 2);
const drifting = driftingField.wrecks.find((entry) => entry.containerVariant);
drifting.position = { x: 900, y: 900 };
drifting.driftVelocity = { x: 12, y: 2 };
drifting.spin3d = { x: 0, y: 0, z: 0.3 };
driftingField.wrecks = [drifting];
driftingField.debris = [];
let recovered = 0;
const tracking = local.createSalvageLocalSpaceService({
  field: driftingField,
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
  approachSpeed: 120,
  collect(_id, amount) {
    recovered += amount;
    return amount;
  },
});
tracking.syncCombatPose({ x: 780 - drifting.radius, y: 900 }, 0, { x: 0, y: 0 });
tracking.startInspect(drifting.id);
for (let frame = 0; frame < 320 && !drifting.inspected; frame++) tracking.tick(0.05);
assert(drifting.inspected && drifting.position.x > 950, 'inspect a moving container');
const event = tracking.getSnapshot().salvageEvent;
if (event) {
  tracking.resolveSalvageEvent(event.choices.find((choice) => choice.risk === 'safe').id);
  for (let frame = 0; frame < 200; frame++) tracking.tick(0.05);
}
const holdX = drifting.position.x - drifting.radius - 105;
tracking.syncCombatPose({ x: holdX, y: drifting.position.y }, 0, { x: -4, y: 0 });
const order = tracking.startStrip(drifting.id, drifting.resources[0].resourceId);
assert.equal(order.phase, 'approaching', 'reject a flyby despite being inside work range');
for (let frame = 0; frame < 240 && !recovered; frame++) tracking.tick(0.05);
assert(recovered > 0, 'match drift and collect salvage');

console.log('PASS live salvage approach, inspection, stripping, cargo and wreck-field UI');
