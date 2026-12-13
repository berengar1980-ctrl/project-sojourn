'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const load = (file) => loadStandaloneTypeScriptModule(path.resolve(__dirname, '../..'), file);
const { PatrolCareerService } = load('src/systems/operations/patrol-career-service.ts');
const { assignPatrolInspection } = load('src/app/game-controller-free-patrol.ts');
const { patrolDistress, interceptRaid, approachRaid } = load(
  'src/systems/combat/star-map-npc-chases.ts'
);
const { getShipsByRole } = load('src/systems/ships/ship-registry.ts');
const ship = getShipsByRole('patrol')[0];
const world = { locations: [{ id: 'home', activities: { dock: true, trade: true } }] };
const player = { credits: 0 };
const civilian = {
  id: 'a',
  name: 'A',
  job: 'freighter',
  hullHp: 100,
  travel: {},
  smugglingSuspicion: 0,
};
const suspect = { ...civilian, id: 'b', name: 'B', smugglingSuspicion: 15 };
const pirate = { id: 'p', name: 'P', shipId: ship.id, job: 'pirate', pirate: true, hullHp: 100 };
const npcs = [civilian, suspect, pirate];
const patrol = new PatrolCareerService(world, npcs, player);
assert.ok(patrol.enlist('home'));
const nav = { currentPosition: { x: 0, y: 0 }, pursuitTargetId: null };
const navigation = {
  getSnapshot: () => nav,
  startPursuit: (id) => (nav.pursuitTargetId = id),
  stopPursuit: () => (nav.pursuitTargetId = null),
};
const sectorNpcs = {
  npcs,
  livePosition: (n) => ({ x: n === civilian ? 0 : 900, y: 0 }),
  recoverFromCombat: (n) => delete n.combatMovement,
};
const c = {
  state: { mode: 'port', activeShip: ship },
  world: { inForeignSystem: () => false },
  engagements: { activePlayerCombat: () => null },
  navigation,
  economy: { patrol, sectorNpcs },
  systemLog: { write: () => {} },
};
assert.ok(assignPatrolInspection(c, true));
assert.equal(patrol.inspectionTarget(), 'b');
patrol.recordInspection('b', 0);
assert.equal(assignPatrolInspection(c, true), false);
assert.ok(assignPatrolInspection(c));
assert.equal(patrol.inspectionTarget(), 'a');
patrol.cancelInspection();
assert.ok(patrol.accept('escort', 'a', 'home'));
assert.equal(patrol.accept('bounty', 'p', 'home'), false);
for (let i = 0; i < 60; i++) patrol.observeEscort(0.25, 350);
patrol.observeEscort(0.25, 351);
const resumed = new PatrolCareerService(world, npcs, player, patrol.exportState());
assert.equal(resumed.snapshot().assignments[0].clearSeconds, 15);
const runtime = {
  options: { navigation, sectorNpcs, getPlayerShip: () => ship, log: () => {} },
  npcChases: new Map(),
  npcChaseCooldowns: new Map(),
};
pirate.combatMovement = { mode: 'pursue', targetKind: 'npc', targetId: 'a' };
civilian.combatMovement = { mode: 'flee', targetKind: 'npc', targetId: 'p' };
const chase = { attackerId: 'p', targetId: 'a', initialDistance: 900 };
runtime.npcChases.set('p', chase);
resumed.observeEscort(0.25, 0);
assert.equal(resumed.snapshot().assignments[0].clearSeconds, 15);
assert.equal(patrolDistress(runtime).length, 1);
assert.ok(!interceptRaid(runtime, 'p', 'b'));
assert.ok(interceptRaid(runtime, 'p', 'a'));
assert.equal(approachRaid(runtime), null);
assert.ok(civilian.combatMovement);
runtime.npcChases.delete('p');
assert.equal(approachRaid(runtime), null);
assert.equal(nav.pursuitTargetId, null);
runtime.npcChases.set('p', chase);
assert.ok(interceptRaid(runtime, 'p', 'a'));
nav.currentPosition.x = 899;
assert.equal(approachRaid(runtime), pirate);
assert.equal(civilian.combatMovement, undefined);
assert.equal(patrolDistress(runtime).length, 0);
for (let i = 0; i < 60; i++) resumed.observeEscort(0.25, 50);
assert.equal(resumed.claimReward('home'), 2800);
assert.equal(resumed.claimReward('home'), 0);
assert.ok(resumed.accept('escort', 'a', 'home'));
civilian.hullHp = 0;
assert.equal(resumed.observeEscort(0.1, 0), 'failed');
assert.equal(resumed.claimReward('home'), 0);
console.log('PASS patrol dispatch, customs priority, live raid interception and escort checkpoint');
