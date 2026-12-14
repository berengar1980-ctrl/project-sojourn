'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const { loadLegacyBoardingModule } = require('./boarding-test-fixtures.cjs');
const root = path.resolve(__dirname, '../..');
const geom = loadStandaloneTypeScriptModule(root, 'src/systems/boarding/boarding-geometry.ts');
const servicePath = 'src/systems/boarding/boarding-tactical-service.ts';
const { createBoardingTacticalService } = loadLegacyBoardingModule(root, servicePath);
const checkpointPath = 'src/systems/boarding/boarding-checkpoint-service.ts';
const { compatibleBoardingCheckpoint } = loadStandaloneTypeScriptModule(root, checkpointPath);

const target = { q: 2, r: 2 };
const pillarMap = {
  columns: 9,
  rows: 7,
  walls: [],
  doors: [],
  cover: [],
  pillars: ['3,2'],
};
const direct = { q: 5, r: 2 };
const diagonal = { q: 4, r: 1 };
const side = { q: 1, r: 4 };
const behind = { q: 0, r: 2 };
assert(geom.boardingHexBlocked(pillarMap, {}, 3, 2));
assert(!geom.boardingHasLineOfSight(pillarMap, {}, direct, target));
assert(geom.boardingHasLineOfSight(pillarMap, {}, diagonal, target));
assert(geom.boardingTargetHasCover(pillarMap, diagonal, target));
assert(!geom.boardingTargetHasCover(pillarMap, side, target));
assert(!geom.boardingTargetHasCover(pillarMap, behind, target));

const options = {
  seed: 1,
  mapId: 'bulkhead-door',
  playerUnits: [
    { id: 'one', name: 'One', team: 'player', hp: 8 },
    { id: 'two', name: 'Two', team: 'player', hp: 10 },
  ],
  enemyUnits: [{ id: 'enemy', name: 'Enemy', team: 'enemy' }],
};
const initial = createBoardingTacticalService(options).getSnapshot();
const restored = structuredClone(initial);
Object.assign(restored.units[0], { q: 0, r: 3 });
Object.assign(restored.units[1], { q: 3, r: 3 });
const game = createBoardingTacticalService({ ...options, restore: restored });
game.selectUnit('two');
assert.equal(game.retreat().outcome, 'active');
assert(!game.getSnapshot().units[1].withdrawn);
game.selectUnit('one');
const partial = game.retreat();
assert.equal(partial.outcome, 'active');
assert.equal(partial.units[0].withdrawn, true);
assert.equal(partial.units[0].hp, 8);
assert.equal(geom.boardingUnitAt(partial.units, 0, 3), null);
assert.equal(game.move('one', { q: 0, r: 2 }), false);
assert(compatibleBoardingCheckpoint(initial, partial));
const loaded = createBoardingTacticalService({ ...options, restore: partial });
assert(loaded.move('two', { q: 2, r: 3 }));
assert.equal(loaded.retreat().outcome, 'retreat');
assert(
  loaded
    .getSnapshot()
    .units.slice(0, 2)
    .every((unit) => unit.withdrawn)
);
console.log('PASS individual extraction, preserved health and directional pillar cover');
