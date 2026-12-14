'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const maps = loadStandaloneTypeScriptModule(root, 'src/data/boarding/boarding-maps.ts');
const geom = loadStandaloneTypeScriptModule(root, 'src/systems/boarding/boarding-geometry.ts');

const all = [...maps.boardingMaps, ...maps.boardingWreckDecks];
assert.equal(all.length, 13);
assert.equal(new Set(all.map((map) => map.id)).size, 13);
assert(new Set(all.map((map) => map.columns + 'x' + map.rows)).size > 1);

for (const map of all) {
  const doors = Object.fromEntries(map.doors.map((door) => [door.id, true]));
  const open = [];
  for (let q = 0; q < map.columns; q += 1) {
    for (let r = 0; r < map.rows; r += 1) {
      if (!geom.boardingHexBlocked(map, doors, q, r)) open.push({ q, r });
    }
  }
  const queue = [open[0]];
  const seen = new Set([geom.boardingHexKey(open[0].q, open[0].r)]);
  while (queue.length) {
    const here = queue.shift();
    for (const hex of geom.boardingHexNeighbours(map, here)) {
      const key = geom.boardingHexKey(hex.q, hex.r);
      if (seen.has(key) || geom.boardingHexBlocked(map, doors, hex.q, hex.r)) continue;
      seen.add(key);
      queue.push(hex);
    }
  }
  assert.equal(seen.size, open.length, 'all rooms accessible: ' + map.id);
  for (const side of ['player', 'enemy']) {
    const count = open.filter((hex) => {
      const inZone = side === 'player' ? hex.q < 3 : hex.q >= map.columns - 3;
      return inZone && !map.doors.some((door) => door.q === hex.q && door.r === hex.r);
    }).length;
    assert(count >= 6, 'spawn capacity: ' + map.id);
  }
  for (const cover of map.cover) {
    assert(!geom.boardingHexBlocked(map, doors, cover.q, cover.r));
    assert(cover.side >= 0 && cover.side <= 5);
  }
  for (const key of Object.keys(map.wallVisuals)) {
    assert(map.walls.includes(key) || map.doors.some((door) => door.q + ',' + door.r === key));
  }
}
console.log('PASS all 13 boarding deck plans, connected rooms, and spawn capacity');
