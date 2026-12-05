'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { CombatCamera } = loadStandaloneTypeScriptModule(root, 'src/ui/combat/combat-camera.ts');
const { CinematicDirector } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/combat/cinematic/cinematic-director.ts'
);
const camera = new CombatCamera();
camera.restorePose({ zoom: 2, offsetX: 75, offsetY: -30 });
const original = camera.pose();
const director = new CinematicDirector();
const arena = { width: 4200, height: 2600 };
const ship = (id, x, y, hullHp = 100, shieldHp = 100) => ({
  id,
  position: { x, y },
  hullHp,
  shieldHp,
});
const duel = (a, b) => ({ attacker: a, defender: b, arena, winner: null });
const first = duel(ship('a', 1000, 600), ship('b', 1400, 600));
const second = duel(ship('c', 3100, 1900), ship('d', 3500, 1900));
const battles = [first, second];
const frozen = JSON.stringify(battles);
const escaped = new Set();

director.update(camera, battles, escaped, 1600, 900, 0);
assert.deepEqual(camera.pose(), original, 'disabled mode cannot change the camera');
director.start(camera, 0);
for (let frame = 0; frame < 180; frame++)
  director.update(camera, battles, escaped, 1600, 900, frame / 60);
const midpoint = camera.project({ x: 1200, y: 600 }, 1600, 900, arena.width, arena.height);
assert(Math.abs(midpoint.x - 800) < 3);
assert(Math.abs(midpoint.y - 450) < 3);
assert(camera.zoom > 2 && camera.zoom <= 8);
assert.equal(JSON.stringify(battles), frozen, 'snapshots are read-only');

for (let frame = 180; frame < 510; frame++)
  director.update(camera, battles, escaped, 1600, 900, frame / 60);
const followed = camera.project(first.attacker.position, 1600, 900, arena.width, arena.height);
assert(Math.abs(followed.x - 800) < 3);
assert(Math.abs(followed.y - 450) < 3);

for (let frame = 510; frame < 1200; frame++)
  director.update(camera, battles, escaped, 1600, 900, frame / 60);
const nextPair = camera.project({ x: 3300, y: 1900 }, 1600, 900, arena.width, arena.height);
assert(Math.abs(nextPair.x - 800) < 3);
assert(Math.abs(nextPair.y - 450) < 3);

const hit = duel(first.attacker, ship('b', 1400, 600, 100, 0));
for (let frame = 1200; frame < 1350; frame++)
  director.update(camera, [hit, second], escaped, 1600, 900, frame / 60);
const event = camera.project(hit.defender.position, 1600, 900, arena.width, arena.height);
assert(Math.abs(event.x - 800) < 12);
assert(Math.abs(event.y - 450) < 12);

director.stop(camera);
assert.deepEqual(camera.pose(), original, 'exiting restores the exact tactical view');
director.stop(camera);
assert.deepEqual(camera.pose(), original);
assert.equal(director.active, false);
console.log('PASS cinematic camera follows fleet combat without mutating simulation state');
