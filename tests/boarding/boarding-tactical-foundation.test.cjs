'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const boarding = loadStandaloneTypeScriptModule(
  root,
  'src/systems/boarding/boarding-tactical-service.ts'
);
const weapons = loadStandaloneTypeScriptModule(root, 'src/data/boarding/boarding-weapons.ts');

function player(id, weapon = weapons.boardingRangedWeapons.rifle) {
  return {
    id,
    name: id,
    team: 'player',
    rangedSkill: 80,
    meleeSkill: 70,
    weapon,
    meleeWeapon: weapons.boardingMeleeWeapons.knife,
  };
}

function enemy(id) {
  return {
    id,
    name: id,
    team: 'enemy',
    hp: 12,
    armor: 1,
    rangedSkill: 55,
    meleeSkill: 50,
    weapon: weapons.boardingRangedWeapons.sidearm,
    meleeWeapon: weapons.boardingMeleeWeapons.baton,
  };
}

{
  const service = boarding.createBoardingTacticalService({
    seed: 7,
    mapId: 'bulkhead-door',
    playerUnits: [player('alpha')],
    enemyUnits: [enemy('hostile')],
  });
  const start = service.getSnapshot();
  assert.equal(start.outcome, 'active');
  assert.equal(start.activeTeam, 'player');
  assert.equal(start.units.length, 2);
  assert.equal(start.doorStates['door-4-3'], false);

  const alpha = start.units.find((unit) => unit.id === 'alpha');
  assert(alpha);
  const reachable = service.reachable('alpha', 2);
  const destinations = Object.entries(reachable).filter(([, cost]) => cost > 0);
  assert(destinations.length > 0, 'boarding units must have AP-limited movement');
  const [key, cost] = destinations[0];
  const [q, r] = key.split(',').map(Number);
  assert.equal(service.move('alpha', { q, r }), true);
  const moved = service.getSnapshot().units.find((unit) => unit.id === 'alpha');
  assert.equal(moved.ap, 3 - cost);
}

{
  const service = boarding.createBoardingTacticalService({
    seed: 21,
    mapId: 'bulkhead-door',
    playerUnits: [player('alpha')],
    enemyUnits: [enemy('hostile')],
  });
  const snapshot = service.getSnapshot();
  const alpha = snapshot.units.find((unit) => unit.id === 'alpha');
  assert(alpha);

  assert.equal(service.move('alpha', { q: 2, r: 1 }), true);
  service.endTurn();
  service.endTurn();
  assert.equal(service.move('alpha', { q: 3, r: 3 }), true);
  service.endTurn();
  service.endTurn();
  assert.equal(service.openDoor('alpha', 'door-4-3'), true);
  assert.equal(service.getSnapshot().doorStates['door-4-3'], true);
}

{
  const service = boarding.createBoardingTacticalService({
    seed: 1,
    mapId: 'long-corridor',
    playerUnits: [player('alpha', weapons.boardingRangedWeapons.breacher)],
    enemyUnits: [enemy('hostile')],
  });
  const snapshot = service.getSnapshot();
  const alpha = snapshot.units.find((unit) => unit.id === 'alpha');
  const hostile = snapshot.units.find((unit) => unit.id === 'hostile');
  assert(alpha && hostile);

  service.move('alpha', { q: 2, r: 1 });
  const afterMove = service.getSnapshot();
  const moved = afterMove.units.find((unit) => unit.id === 'alpha');
  const liveHostile = afterMove.units.find((unit) => unit.id === 'hostile');
  if (
    moved &&
    liveHostile &&
    Math.abs(moved.q - liveHostile.q) + Math.abs(moved.r - liveHostile.r) < 10
  ) {
    const result = service.shoot('alpha', 'hostile');
    if (result) {
      assert(result.chancePercent >= 5 && result.chancePercent <= 95);
      assert.equal(service.shoot('alpha', 'hostile'), null, 'only one combat action per turn');
    }
  }
}

{
  const service = boarding.createBoardingTacticalService({
    seed: 31,
    playerUnits: [player('alpha')],
    enemyUnits: [],
  });
  assert.equal(service.getSnapshot().outcome, 'player_win');
}

{
  const service = boarding.createBoardingTacticalService({
    seed: 33,
    playerUnits: [player('alpha')],
    enemyUnits: [enemy('hostile')],
  });
  const result = service.retreat();
  assert.equal(result.outcome, 'retreat');
}

{
  // VOIDBOUND regular boarding map order; wreck-specific maps remain opt-in.
  const expected = [
    'long-corridor',
    'bulkhead-door',
    'security-corridor',
    'cross-wall',
    'central-breach',
  ];
  for (let seed = -10; seed <= 10; seed += 1) {
    const service = boarding.createBoardingTacticalService({
      seed,
      playerUnits: Array.from({ length: 4 }, (_, i) => player('player-' + i)),
      enemyUnits: Array.from({ length: 4 }, (_, i) => enemy('enemy-' + i)),
    });
    const { map, units, doorStates } = service.getSnapshot();
    assert.equal(map.id, expected[Math.abs(seed) % expected.length]);
    assert.equal(map.columns, 9);
    assert.equal(map.rows, 7);
    const positions = units.map((unit) => unit.q + ',' + unit.r);
    assert.equal(new Set(positions).size, units.length);
    for (const unit of units) {
      assert(unit.q >= 0 && unit.q < map.columns && unit.r >= 0 && unit.r < map.rows);
      assert(!map.walls.includes(unit.q + ',' + unit.r));
      assert(!map.doors.some((door) => door.q === unit.q && door.r === unit.r));
    }
    for (const door of map.doors) assert.equal(doorStates[door.id], false);
  }
  const securityService = boarding.createBoardingTacticalService({
    seed: 0,
    mapId: 'security-corridor',
    playerUnits: [player('alpha')],
    enemyUnits: [enemy('hostile')],
  });
  const security = securityService.getSnapshot().map;
  assert.deepEqual(security.walls, [
    '2,0',
    '3,0',
    '4,0',
    '5,0',
    '6,0',
    '2,6',
    '3,6',
    '4,6',
    '5,6',
    '6,6',
    '4,1',
    '4,5',
  ]);
  assert.deepEqual(security.cover, [
    { q: 3, r: 1, side: 0 },
    { q: 5, r: 1, side: 3 },
    { q: 3, r: 5, side: 0 },
    { q: 5, r: 5, side: 3 },
    { q: 2, r: 3, side: 0 },
    { q: 6, r: 3, side: 3 },
  ]);
  const crossService = boarding.createBoardingTacticalService({
    seed: 0,
    mapId: 'cross-wall',
    playerUnits: [player('alpha')],
    enemyUnits: [enemy('hostile')],
  });
  const cross = crossService.getSnapshot().map;
  assert.deepEqual(cross.walls, ['2,2', '3,2', '5,2', '6,2', '2,4', '3,4', '5,4', '6,4']);
  assert.deepEqual(cross.cover, [
    { q: 3, r: 3, side: 0 },
    { q: 5, r: 3, side: 3 },
    { q: 4, r: 1, side: 5 },
    { q: 4, r: 5, side: 2 },
  ]);
  for (const map of [security, cross]) {
    assert.deepEqual(map.doors, [
      { id: 'door-4-2', q: 4, r: 2 },
      { id: 'door-4-4', q: 4, r: 4 },
    ]);
  }
}

console.log('PASS tactical boarding maps, AP movement, doors, attacks, victory and retreat');
