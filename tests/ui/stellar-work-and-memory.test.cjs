'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { RasterCache } = load('src/ui/space/raster-cache.ts');
const { StellarWorkScheduler } = load('src/ui/map/stellar-work-scheduler.ts');
const { stellarShaderConstants } = load('src/ui/map/stellar-shader-constants.ts');
const { shipLightBucket, shipBucketDirection } = load('src/ui/ships/ship-lighting-cache.ts');
const { ShipLightingRenderer } = load('src/ui/ships/ship-lighting-renderer.ts');

const cache = new RasterCache(800, 4);
const raster = (width, height) => ({ canvas: { width, height } });
assert.equal(cache.set('a', raster(10, 10)), true);
assert.equal(cache.set('b', raster(10, 10)), true);
assert.equal(cache.bytes, 800);
cache.get('a');
cache.set('c', raster(10, 10));
assert.equal(cache.get('b'), undefined);
assert.equal(cache.size, 2);
assert.equal(cache.bytes, 800);
assert.equal(cache.set('oversized', raster(20, 20)), false);
cache.delete('a');
assert.equal(cache.bytes, 400);
cache.clear();
assert.equal(cache.bytes, 0);

const scheduler = new StellarWorkScheduler();
const work = Array.from({ length: 30 }, (_, index) => ({
  id: 'body-' + index,
  pixels: 120000,
  cold: false,
}));
assert.equal(scheduler.select(work, true).length, 0);
const visited = new Set();
for (let frame = 0; frame < 12; frame += 1) {
  const batch = scheduler.select(work);
  assert.ok(batch.length > 0 && batch.length <= 3);
  for (const item of batch) visited.add(item.id);
}
assert.equal(visited.size, work.length);
scheduler.observe(120000, 30);
assert.equal(scheduler.select(work).length, 2);
const huge = { id: 'huge', pixels: 2000000, cold: true };
assert.deepEqual(scheduler.select([huge]), [huge]);

function near(a, b) {
  assert.ok(Math.abs(a - b) < 1e-10, a + ' != ' + b);
}

for (const yaw of [0, 0.6, -2.2, Math.PI]) {
  for (const tilt of [0, 0.4, Math.PI / 3]) {
    const time = 72.3;
    const seed = 0.42;
    const values = stellarShaderConstants(yaw, tilt, time, seed, 0.6, 0.8);
    near(values.camera[0], Math.cos(yaw));
    near(values.camera[3], Math.sin(tilt));
    const hx = 0.6 + Math.sin(yaw) * Math.sin(tilt) + 0.0001;
    const hy = 0.8 + Math.cos(yaw) * Math.sin(tilt) + 0.0001;
    const hz = Math.cos(tilt) + 0.0001;
    const length = Math.hypot(hx, hy, hz);
    near(values.halfVector[0], hx / length);
    near(values.halfVector[1], hy / length);
    near(values.halfVector[2], hz / length);
    near(values.spin[0], Math.cos(time * 0.035 + seed * 6.283));
    near(values.spin[3], Math.sin(time * 0.004));
  }
}
assert.equal(shipLightBucket(0, 0), -1);
assert.deepEqual(shipBucketDirection(-1), { x: 0, y: 0 });
for (let angle = -Math.PI; angle < Math.PI; angle += 0.017) {
  const bucket = shipLightBucket(Math.cos(angle), Math.sin(angle));
  const direction = shipBucketDirection(bucket);
  const error = Math.atan2(
    direction.y * Math.cos(angle) - direction.x * Math.sin(angle),
    direction.x * Math.cos(angle) + direction.y * Math.sin(angle)
  );
  assert.ok(Math.abs(error) <= Math.PI / 180 + 1e-10);
}

// Verify the shared ship renderer retains the exact uncached path and hits a common raster.
const rasters = new Map();
const lightingCache = {
  get: (key) => rasters.get(key),
  store: (key) => {
    const value = {};
    rasters.set(key, value);
    return value;
  },
};
const painter = Object.create(ShipLightingRenderer.prototype);
painter.canvas = {};
let painted = 0;
painter.paintRaster = () => {
  painted += 1;
};
const options = {
  image: { src: 'ship.png' },
  angle: 0,
  light: { x: 1, y: 0 },
};
painter.litRaster(options, 40, 20);
painter.litRaster(options, 40, 20);
assert.equal(painted, 2);
const first = painter.litRaster({ ...options, cache: lightingCache }, 40, 20);
const second = painter.litRaster({ ...options, cache: lightingCache }, 40, 20);
assert.equal(first, second);
assert.equal(painted, 3);
painter.litRaster({ ...options, cache: lightingCache }, 80, 40);
assert.equal(painted, 4);
console.log('PASS byte LRU, GPU work fairness, shader constants and 3D ship lighting cache');
