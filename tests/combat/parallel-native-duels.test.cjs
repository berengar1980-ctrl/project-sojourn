'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { createParallelNativeDuels } = load('src/systems/combat/parallel-native-duels.ts');

function entry(id, team) {
  return {
    id,
    team,
    setup: {
      id,
      name: id,
      shipId: 'patrol-60m',
      shieldHp: 3000,
      hullHp: 3000,
      weapons: [],
      hitChance: 0.7,
      dodgeChance: 0.1,
      damageMultiplier: 1,
      criticalChance: 0,
      cycleTimeMultiplier: 1,
      combatSpeed: 100,
      preferredTactic: 'fight',
    },
  };
}
const asteroid = {
  id: 'shared-rock',
  kind: 'resource',
  position: { x: 3800, y: 3600 },
  velocity: { x: 12, y: 0 },
  rotation: 0,
  angularVelocity: 0,
  radius: 22,
};
const arena = {
  width: 7600,
  height: 5600,
  obstacles: [{ id: 'shared-rock', position: asteroid.position, radius: 22 }],
  asteroids: [asteroid],
};
const original = [entry('a-1', 'a'), entry('a-2', 'a'), entry('b-1', 'b'), entry('b-2', 'b')];
const world = createParallelNativeDuels(original, arena, 212);
assert.equal(world.duels.length, 2);
let view = world.getSnapshot();
assert.equal(view.duels.length, 2);
assert.deepEqual(
  view.duels.map((duel) => [duel.attacker.id, duel.defender.id]),
  [
    ['a-1', 'b-1'],
    ['a-2', 'b-2'],
  ]
);
assert.equal(view.elapsedSeconds, 0);
assert.notStrictEqual(view.duels[0].arena.asteroids, arena.asteroids);
assert.strictEqual(
  world.duels[0].getArena().asteroids,
  world.duels[1].getArena().asteroids,
  'parallel duels share one live asteroid array'
);
assert.strictEqual(
  world.duels[0].getArena().asteroids[0],
  world.duels[1].getArena().asteroids[0],
  'parallel duels share one live physical body'
);
assert.notStrictEqual(
  view.duels[0].arena.asteroids[0],
  world.duels[0].getArena().asteroids[0],
  'observed asteroid state is detached from its live owner'
);
assert.notStrictEqual(
  view.duels[0].arena.asteroids[0],
  view.duels[1].arena.asteroids[0],
  'duel views do not alias mutable asteroid snapshots'
);
assert.equal(new Set(view.duels.flatMap((duel) => [duel.attacker.id, duel.defender.id])).size, 4);

let bystanders = [];
const originalBystanders = world.duels[0].setBystanders;
world.duels[0].setBystanders = (ships) => {
  bystanders = ships;
  originalBystanders(ships);
};
const initialRockX = asteroid.position.x;
world.tick(0.08);
view = world.getSnapshot();
assert.equal(view.duels[0].elapsedSeconds, 0.08);
assert.equal(view.duels[1].elapsedSeconds, 0.08);
assert.equal(bystanders.length, 2, 'other duel ships must be native collision bystanders');
assert.deepEqual(bystanders.map((s) => s.id).sort(), ['a-2', 'b-2']);
assert.equal(view.duels[0].arena.obstacles.filter((s) => s.id.startsWith('ship:')).length, 2);
assert(
  Math.abs(asteroid.position.x - initialRockX - 12 * 0.08) < 0.15,
  'asteroid may advance only once, not once for each duel'
);
for (let i = 0; i < 35; i++) world.tick(0.08);
view = world.getSnapshot();
assert.equal(view.duels[0].elapsedSeconds, view.duels[1].elapsedSeconds);
for (const duel of view.duels) {
  for (const ship of [duel.attacker, duel.defender]) {
    assert(Number.isFinite(ship.position.x));
    assert(Number.isFinite(ship.position.y));
  }
}
for (const [countA, countB] of [
  [1, 1],
  [2, 4],
  [1, 5],
  [5, 1],
  [5, 5],
  [6, 6],
  [6, 1],
  [1, 6],
]) {
  const ships = [
    ...Array.from({ length: countA }, (_, i) => entry('a-' + (i + 1), 'a')),
    ...Array.from({ length: countB }, (_, i) => entry('b-' + (i + 1), 'b')),
  ];
  const emptyArena = { width: 7600, height: 5600, obstacles: [], asteroids: [] };
  const fleet = createParallelNativeDuels(ships, emptyArena, 713);
  assert.equal(fleet.duels.length, Math.min(countA, countB));
  assert.equal(fleet.supporters.length, Math.abs(countA - countB));
  const uniqueShips = [
    ...fleet.duels.flatMap((duel) => [
      duel.getParallelActor('attacker'),
      duel.getParallelActor('defender'),
    ]),
    ...fleet.supporters.map((support) => support.getParallelActor('attacker')),
  ];
  assert.equal(new Set(uniqueShips.map((actor) => actor.setup.id)).size, countA + countB);
  for (const support of fleet.supporters) {
    const sharedTarget = support.getParallelActor('defender');
    assert(
      fleet.duels.some(
        (duel) =>
          duel.getParallelActor('attacker') === sharedTarget ||
          duel.getParallelActor('defender') === sharedTarget
      ),
      'support attack must reference a real native duel target, not a duplicate'
    );
  }
  fleet.tick(0.08);
  for (const support of fleet.supporters) {
    const ownTargetId = support.getParallelActor('defender').setup.id;
    assert(
      !support.getSnapshot().arena.obstacles.some((rock) => rock.id === 'ship:' + ownTargetId),
      'the real shooting target may not be a fake route/laser obstacle'
    );
  }
  const active = fleet.getSnapshot();
  assert.equal(active.duels.length, Math.min(countA, countB));
  assert.equal(active.supporters.length, Math.abs(countA - countB));
  assert(
    [...active.duels, ...active.supporters].every(
      (duel) =>
        duel.exitPoint.x === active.duels[0].exitPoint.x &&
        duel.exitPoint.y === active.duels[0].exitPoint.y
    ),
    'all native duels must target the exact same visible exit gate'
  );
  assert(
    [...active.duels, ...active.supporters].every((duel) => duel.elapsedSeconds === 0.08),
    'all native ships must advance in the same frame'
  );
}
assert.throws(() => createParallelNativeDuels([], arena), /1 to 6 ships/);
assert.throws(
  () =>
    createParallelNativeDuels(
      Array.from({ length: 7 }, (_, i) => entry('a-' + i, 'a')).concat(entry('b', 'b')),
      arena
    ),
  /1 to 6 ships/
);
console.log(
  'PASS: native 1-6 rosters, shared live targets, single-tick asteroids and bystander contacts'
);
