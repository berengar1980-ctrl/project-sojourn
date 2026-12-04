'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const { createStrategicCombatService } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-service.ts'
);
const { defaultInstalledShipComponents } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/ships/ship-mining-capability.ts'
);
const { getShipComponent } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/ships/ship-component-service.ts'
);

function combatant(id, shieldHp, tractorRangeMeters = 0) {
  return {
    id,
    name: id,
    shipId: 'test',
    shieldHp,
    hullHp: 100,
    weapons: [],
    hitChance: 0,
    dodgeChance: 0,
    damageMultiplier: 1,
    criticalChance: 0,
    cycleTimeMultiplier: 1,
    combatSpeed: 180,
    tractorRangeMeters,
    aiControlled: false,
  };
}

const tractor = getShipComponent('tractor', 'tractor1');
assert(tractor);
assert.equal(tractor.type, 'tractor');
assert(tractor.range > 0);
const mockShip = (role) => ({
  role,
  gameplayOverrides: {},
  cargoCapacityTons: 100,
  navigation: { cruiseSpeed: 200 },
  sprite: { hardpoints: {} },
});
assert.deepEqual(defaultInstalledShipComponents(mockShip('mining')).tractor, ['tractor1']);
assert.deepEqual(defaultInstalledShipComponents(mockShip('salvage')).tractor, ['tractor1']);
assert.deepEqual(defaultInstalledShipComponents(mockShip('patrol')).tractor, ['']);
assert.deepEqual(defaultInstalledShipComponents(mockShip('freighter')).tractor, ['']);

const combat = createStrategicCombatService(
  combatant('runner', 0),
  combatant('hunter', 100, 800),
  123,
  {
    width: 1800,
    height: 1200,
    attackerPosition: { x: 900, y: 550 },
    defenderPosition: { x: 1200, y: 550 },
  }
);
combat.setTactic('attacker', 'flee');
assert.equal(combat.getSnapshot().attacker.tractorLocked, true);
for (let i = 0; i < 20; i++) combat.tick(0.08);
assert.equal(combat.getSnapshot().attacker.tractorLocked, true);
assert(combat.getSnapshot().attacker.speed <= 25);

const shielded = createStrategicCombatService(
  combatant('shielded-runner', 20),
  combatant('hunter', 100, 800),
  123,
  {
    width: 1800,
    height: 1200,
    attackerPosition: { x: 900, y: 550 },
    defenderPosition: { x: 1200, y: 550 },
  }
);
assert.equal(shielded.getSnapshot().attacker.tractorLocked, false);

console.log('PASS tractor equipment defaults and shield-gated escape interdiction');

const mutual = createStrategicCombatService(
  combatant('first', 0, 800),
  combatant('second', 0, 800),
  123,
  {
    width: 1800,
    height: 1200,
    attackerPosition: { x: 900, y: 550 },
    defenderPosition: { x: 1200, y: 550 },
  }
);
assert.equal(mutual.getSnapshot().attacker.tractorLocked, false);
assert.equal(mutual.getSnapshot().defender.tractorLocked, false);
mutual.setTactic('attacker', 'flee');
assert.equal(mutual.getSnapshot().attacker.tractorLocked, true);
assert.equal(mutual.getSnapshot().defender.tractorLocked, false);

const lock = mutual.getSnapshot().beams.find((beam) => beam.kind === 'tractor');
assert(lock, 'active sustained interdiction has a visible link');
assert.equal(lock.tractorMotion, 'pull');
assert.deepEqual(lock.origin, mutual.getSnapshot().defender.position);
assert.deepEqual(lock.end, mutual.getSnapshot().attacker.position);
mutual.setTactic('attacker', 'fight');
assert(!mutual.getSnapshot().beams.some((beam) => beam.tractorElapsedSeconds !== undefined));

const { updateTractorLock } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-tractor-pulse.ts'
);
const blockerPosition = { x: 1100, y: 950 };
const bufferedArena = {
  width: 3000,
  height: 1600,
  attackerPosition: { x: 900, y: 550 },
  defenderPosition: { x: 1200, y: 550 },
  obstacles: [{ id: 'tractor-blocker', position: blockerPosition, radius: 50 }],
};
const bufferedRunner = combatant('buffered-runner', 0);
const bufferedHunter = combatant('buffered-hunter', 100, 800);
const buffered = createStrategicCombatService(bufferedRunner, bufferedHunter, 123, bufferedArena);
buffered.setTactic('attacker', 'flee');
buffered.tick(0.08);
const fleeing = buffered.getParallelActor('attacker');
const pursuing = buffered.getParallelActor('defender');
assert.equal(fleeing.tractorLockSourceId, pursuing.setup.id);
Object.assign(fleeing.position, { x: 900, y: 550 });
Object.assign(pursuing.position, { x: 1740, y: 550 });
assert.equal(buffered.getSnapshot().attacker.tractorLocked, true, 'hold within 10% buffer');
const bufferedSave = buffered.exportCareerState();
const resumed = createStrategicCombatService(
  bufferedRunner,
  bufferedHunter,
  123,
  bufferedArena,
  JSON.parse(JSON.stringify(bufferedSave))
);
assert.equal(resumed.getSnapshot().attacker.tractorLocked, true, 'buffer survives restore');
pursuing.position.x = 1790;
assert.equal(updateTractorLock(fleeing, pursuing, bufferedArena), false, 'release past 110%');
pursuing.position.x = 1740;
assert.equal(updateTractorLock(fleeing, pursuing, bufferedArena), false, 'no outer-band reacquire');
pursuing.position.x = 1200;
assert.equal(updateTractorLock(fleeing, pursuing, bufferedArena), true, 'reacquire at normal range');
blockerPosition.y = 550;
assert.equal(updateTractorLock(fleeing, pursuing, bufferedArena), false, 'solid rock cuts lock');
assert.equal(buffered.getSnapshot().attacker.tractorLocked, false);
assert(!buffered.getSnapshot().beams.some((beam) => beam.tractorElapsedSeconds !== undefined));
blockerPosition.y = 950;
assert.equal(updateTractorLock(fleeing, pursuing, bufferedArena), true, 'clear path reacquires');
