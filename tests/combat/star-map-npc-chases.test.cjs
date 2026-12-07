'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const chases = loadStandaloneTypeScriptModule(root, 'src/systems/combat/star-map-npc-chases.ts');
const data = loadStandaloneTypeScriptModule(root, 'src/data/economy/sector-npc-economy.ts');
const sectorModule = loadStandaloneTypeScriptModule(
  root,
  'src/systems/npcs/npc-sector-service.ts'
);
const { narrowsSector } = loadStandaloneTypeScriptModule(root, 'src/data/maps/narrows-sector.ts');

function fixture() {
  const npcs = data.createSectorNpcEconomyStates();
  const attacker = npcs.find((npc) => npc.pirate);
  const target = npcs.find((npc) => npc.job === 'miner');
  const sector = sectorModule.createNpcSectorService(narrowsSector, npcs);
  attacker.fuel = attacker.fuelCapacity;
  target.fuel = target.fuelCapacity;
  assert(sector.startPursuit(attacker, 'npc', target.id, sector.livePosition(target)));
  assert(sector.startPursuit(target, 'npc', attacker.id, sector.livePosition(attacker)));
  attacker.combatMovement.position = { x: 600, y: 600 };
  target.combatMovement.position = { x: 1100, y: 600 };
  const chase = { attackerId: attacker.id, targetId: target.id, initialDistance: 500 };
  const runtime = {
    options: { sectorNpcs: sector },
    npcChases: new Map([[attacker.id, chase]]),
    npcChaseCooldowns: new Map(),
    playerChase: null,
    piratePlayerChase: null,
  };
  return { runtime, attacker, target, sector, chase };
}

function noCombat() {
  assert.fail('distant or abandoned chase must not start a tactical encounter');
}

const idle = fixture();
chases.updateNpcChases(idle.runtime, noCombat, 59);
assert.equal(idle.runtime.npcChases.size, 1);
chases.updateNpcChases(idle.runtime, noCombat, 1);
assert.equal(idle.runtime.npcChases.size, 0);
assert(!idle.attacker.combatMovement);
assert(!idle.target.combatMovement);
assert(!chases.npcChaseReady(idle.runtime, idle.attacker));
chases.updateNpcChaseCooldowns(idle.runtime, 30);
assert(!idle.runtime.npcChaseCooldowns.has(idle.attacker.id));

const progress = { initialDistance: 6000 };
for (let seconds = 0; seconds < 170; seconds += 10) {
  assert(!chases.advanceChaseProgress(progress, 6000 - seconds, 10));
}
assert(chases.advanceChaseProgress(progress, 5830, 10), 'absolute chase limit is 180 seconds');

const empty = fixture();
empty.target.fuel = 0;
const position = empty.sector.livePosition(empty.target);
const credits = empty.target.credits;
empty.sector.tick(0.25);
assert.deepEqual(empty.sector.livePosition(empty.target), position, 'no motion without fuel');
chases.updateNpcChases(empty.runtime, noCombat, 0.25);
assert(!empty.target.combatMovement);
assert(!empty.attacker.combatMovement);
assert(empty.target.travel, 'funded empty ship must get a physical return route');
assert(empty.target.credits < credits, 'emergency fuel is paid, never free');
assert.deepEqual(empty.sector.livePosition(empty.target), position);
assert(empty.target.fuel >= empty.target.travel.fuelRequired - 0.001);

const engaged = fixture();
engaged.sector.markEngaged(engaged.target, 'npc', 'different-opponent');
const engagedState = engaged.target.combatMovement;
chases.updateNpcChases(engaged.runtime, noCombat, 1);
assert(!engaged.attacker.combatMovement);
assert.equal(engaged.target.combatMovement, engagedState, 'never release another active battle');

const orphaned = fixture();
orphaned.runtime.npcChases.clear();
chases.recoverOrphanedNpcChases(orphaned.runtime);
assert(!orphaned.attacker.combatMovement);
assert(!orphaned.target.combatMovement);

const contact = fixture();
contact.target.combatMovement.position = { x: 620, y: 600 };
let contacts = 0;
chases.updateNpcChases(
  contact.runtime,
  (runtime, attacker, target) => {
    contacts++;
    runtime.npcChases.delete(attacker.id);
    contact.sector.markEngaged(attacker, 'npc', target.id);
    contact.sector.markEngaged(target, 'npc', attacker.id);
  },
  0.25
);
assert.equal(contacts, 1, 'a successful interception still begins combat');
assert.equal(contact.attacker.combatMovement.mode, 'engaged');
assert.equal(contact.target.combatMovement.mode, 'engaged');

console.log('PASS strategic chase timeout, fuel recovery, orphan cleanup and real combat handoff');
