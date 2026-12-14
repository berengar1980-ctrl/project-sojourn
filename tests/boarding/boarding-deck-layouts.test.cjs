'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const maps = loadStandaloneTypeScriptModule(root, 'src/data/boarding/boarding-maps.ts');
const geom = loadStandaloneTypeScriptModule(root, 'src/systems/boarding/boarding-geometry.ts');
const core = loadStandaloneTypeScriptModule(root, 'src/core/boarding-deck-geometry.ts');
const { createBoardingTacticalService } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/boarding/boarding-tactical-service.ts'
);

function openCells(map, doors) {
  const cells = [];
  for (let q = 0; q < map.columns; q += 1) {
    for (let r = 0; r < map.rows; r += 1) {
      if (!geom.boardingHexBlocked(map, doors, q, r)) cells.push({ q, r });
    }
  }
  return cells;
}

function checkConnectivity(map, doors, cells) {
  const queue = [cells[0]];
  const seen = new Set([geom.boardingHexKey(cells[0].q, cells[0].r)]);
  while (queue.length) {
    const here = queue.shift();
    for (const hex of geom.boardingHexNeighbours(map, here)) {
      const key = geom.boardingHexKey(hex.q, hex.r);
      if (seen.has(key) || !geom.boardingCanTraverse(map, doors, here, hex)) continue;
      seen.add(key);
      queue.push(hex);
    }
  }
  assert.equal(seen.size, cells.length, 'all rooms accessible: ' + map.id);
}

function checkDoor(map, door, open, closedCells) {
  const wall = map.deckWalls.find((segment) => segment.doorId === door.id);
  assert(wall);
  const midX = (wall.x1 + wall.x2) / 2;
  const midZ = (wall.z1 + wall.z2) / 2;
  const sides = new Set();
  for (const cell of closedCells) {
    if (!geom.boardingCanOpenDoor(map, {}, cell, door)) continue;
    const point = core.boardingDeckPoint(cell);
    sides.add(Math.sign(wall.x1 === wall.x2 ? point.x - midX : point.z - midZ));
  }
  assert(sides.has(-1) && sides.has(1), 'door opens from both sides: ' + map.id + door.id);
  const closed = { ...open, [door.id]: false };
  const crossings = openCells(map, open).some((cell) => {
    return geom.boardingHexNeighbours(map, cell).some((next) => {
      const canPass = geom.boardingCanTraverse(map, open, cell, next);
      return canPass && !geom.boardingCanTraverse(map, closed, cell, next);
    });
  });
  assert(crossings, 'closed door blocks a real step: ' + map.id + door.id);
}

function checkSpawns(map) {
  const units = (team) =>
    Array.from({ length: 6 }, (_, index) => ({
      id: team + index,
      name: team + index,
      team,
    }));
  const service = createBoardingTacticalService({
    seed: 1,
    mapId: map.id,
    playerUnits: units('player'),
    enemyUnits: units('enemy'),
  });
  const snapshot = service.getSnapshot();
  const positions = new Set(snapshot.units.map((unit) => unit.q + ',' + unit.r));
  assert.equal(positions.size, 12, 'unique spawn positions: ' + map.id);
  for (const unit of snapshot.units) {
    assert(!geom.boardingHexBlocked(map, snapshot.doorStates, unit.q, unit.r));
  }
  if (map.extraction) {
    assert(geom.boardingInExtractionZone(map, snapshot.units[0]));
    assert.equal(service.retreat().outcome, 'active');
    assert.equal(service.getSnapshot().units[0].withdrawn, true);
  }
}

const all = [...maps.boardingMaps, ...maps.boardingWreckDecks];
assert.equal(all.length, 13);
assert.equal(new Set(all.map((map) => map.id)).size, 13);
for (const map of all) {
  assert(map.deckBounds && map.deckWalls.length > 4);
  assert(map.extraction && map.enemyEntry);
  for (const x of [map.deckBounds.minX, map.deckBounds.maxX]) {
    const boundary = map.deckWalls.filter((wall) => wall.x1 === x && wall.x2 === x);
    assert.equal(boundary.length, 1, 'one gate-bearing boundary per side: ' + map.id);
  }
  assert(map.deckWalls.every((wall) => wall.x1 === wall.x2 || wall.z1 === wall.z2));
  assert.equal(map.cover.length, 0);
  const doors = Object.fromEntries(map.doors.map((door) => [door.id, true]));
  const cells = openCells(map, doors);
  checkConnectivity(map, doors, cells);
  const closedCells = openCells(map, {});
  for (const door of map.doors) checkDoor(map, door, doors, closedCells);
  checkSpawns(map);
  for (const key of map.pillars) {
    const [q, r] = key.split(',').map(Number);
    assert(geom.boardingHexBlocked(map, doors, q, r));
    const neighbors = geom.boardingHexNeighbours(map, { q, r });
    const free = neighbors.filter((hex) => !geom.boardingHexBlocked(map, doors, hex.q, hex.r));
    assert(free.length >= 5);
  }
}

// Two free adjacent hex centers may still have a real wall between them.
const between = {
  columns: 5,
  rows: 5,
  walls: [],
  doors: [],
  cover: [],
  deckWalls: [{ x1: 3, z1: 0, x2: 3, z2: 5, pipes: false }],
};
const first = { q: 1, r: 0 };
const second = { q: 2, r: 0 };
assert(!geom.boardingHexBlocked(between, {}, first.q, first.r));
assert(!geom.boardingHexBlocked(between, {}, second.q, second.r));
assert(!geom.boardingCanTraverse(between, {}, first, second));
assert(!geom.boardingHasLineOfSight(between, {}, first, second));
console.log('PASS orthogonal walls, all 13 connected decks, door access, spawns and pillars');
