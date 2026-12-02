'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { PatrolCareerService } = load('src/systems/operations/patrol-career-service.ts');
const { resolvePlayerPatrolInspection } = load('src/systems/economy/npc-smuggling-inspection.ts');
const { createSectorNpcEconomyStates } = load('src/data/economy/sector-npc-economy.ts');
const { narrowsSector: world } = load('src/data/maps/narrows-sector.ts');

const npcs = createSectorNpcEconomyStates();
const npc = npcs.find((entry) => entry.smuggler);
npc.cargo = { narcotics: 7 };
npc.credits = 100000;
npc.smugglingConcealment = 0;
const player = { credits: 0, cargo: {} };
const patrol = new PatrolCareerService(world, npcs, player);
const dock = world.locations.find((entry) => entry.activities.dock && entry.stationType !== 'pirate');
assert.equal(patrol.canInspect(npc.id), false);
assert(patrol.enlist(dock.id));
assert(patrol.canInspect(npc.id));
assert(patrol.acceptInspection(npc.id));
assert.equal(patrol.inspectionTarget(), npc.id);
assert.equal(new PatrolCareerService(world, npcs, player, patrol.exportState()).inspectionTarget(), npc.id);
const losses = {};
const result = resolvePlayerPatrolInspection(
  npc,
  100,
  (id, amount) => (losses[id] = amount),
  () => 0
);
assert.equal(result.outcome, 'seized');
assert.equal(result.confiscated, 7);
assert.equal(losses.narcotics, 7);
assert.equal(npc.cargo.narcotics, undefined);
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
const clean = resolvePlayerPatrolInspection(npc, 100, () => assert.fail('no loss'), () => 0);
assert.equal(clean.outcome, 'clear');
console.log('PASS free patrol real cargo and fine accounting, daily repeat protection and restore');

const { PatrolInspectionScan } = load('src/systems/operations/patrol-inspection-scan.ts');
const scan = new PatrolInspectionScan(150);
const target = { x: 0, y: 0 };
scan.start();
for (let i = 0; i < 30; i++) assert(!scan.tick(0.1, { x: 100, y: 0 }, target));
assert(scan.progress() > 0.5);
assert(!scan.tick(0.1, { x: 151, y: 0 }, target));
assert.equal(scan.progress(), 0);
for (let i = 0; i < 49; i++) assert(!scan.tick(0.1, { x: 100, y: 0 }, target));
assert(scan.tick(0.1, { x: 100, y: 0 }, target));
assert.equal(scan.progress(), 1);
assert(!scan.tick(0.1, { x: 100, y: 0 }, target));
