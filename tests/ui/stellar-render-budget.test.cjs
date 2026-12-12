'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const budgetModule = loadStandaloneTypeScriptModule(root, 'src/ui/map/stellar-render-budget.ts');
const { packStellarTiles, StellarRenderBudget } = budgetModule;
const stellarModule = loadStandaloneTypeScriptModule(root, 'src/ui/map/stellar-3d-renderer.ts');
const { Stellar3dRenderer } = stellarModule;
const sceneModule = loadStandaloneTypeScriptModule(root, 'src/ui/map/stellar-scene-bodies.ts');
const { stellarLocationVisible } = sceneModule;
const schedulerModule = loadStandaloneTypeScriptModule(
  root,
  'src/ui/map/stellar-work-scheduler.ts'
);
const { StellarWorkScheduler } = schedulerModule;
const rasterModule = loadStandaloneTypeScriptModule(root, 'src/ui/space/raster-cache.ts');
const { RasterCache } = rasterModule;

const sizes = [80, 50, 40, 100, 60, 120, 20, 45, 70];
const pages = packStellarTiles(sizes, 128);
const packedSizes = pages.flat().map((tile) => tile.size);
assert.deepEqual(packedSizes, sizes);
for (const page of pages) {
  for (const [index, a] of page.entries()) {
    assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.size <= 128 && a.y + a.size <= 128);
    for (const b of page.slice(index + 1)) {
      const separateX = a.x + a.size <= b.x || b.x + b.size <= a.x;
      const separateY = a.y + a.size <= b.y || b.y + b.size <= a.y;
      assert.ok(separateX || separateY);
    }
  }
}
assert.deepEqual(packStellarTiles([], 128), []);
assert.throws(() => packStellarTiles([129], 128), /Invalid stellar atlas tile/);

const budget = new StellarRenderBudget();
assert.equal(budget.resolutionScale, 1.5);
for (let frame = 1; frame <= 30; frame += 1) budget.record(frame * 35, 30);
assert.equal(budget.resolutionScale, 0.75);
assert.equal(budget.animationMultiplier, 3);
assert.equal(budget.stationLayers, 4);
budget.quality = 'full';
assert.equal(budget.resolutionScale, 1.5);
assert.equal(budget.animationMultiplier, 1);
assert.equal(budget.stationLayers, 12);
budget.quality = 'auto';
for (let frame = 1; frame <= 400; frame += 1) budget.record(1050 + frame * 17, 3);
assert.equal(budget.resolutionScale, 1.5);
assert.equal(budget.animationMultiplier, 1);
assert.ok(budget.framesPerSecond > 55);

assert.ok(stellarLocationVisible({ x: -40, y: 30 }, 20, 'Planet', 800, 600));
assert.equal(stellarLocationVisible({ x: -1000, y: 30 }, 20, 'Planet', 800, 600), false);

// Exercise the real atlas/cache orchestration with a deterministic fake graphics backend.
const renderer = Object.create(Stellar3dRenderer.prototype);
const transfers = [];
const draws = [];
const painted = [];
Object.assign(renderer, {
  gl: { isContextLost: () => false },
  gpuTimer: {
    poll() {},
    begin: () => false,
    end() {},
    milliseconds: null,
    sample: 0,
    busy: false,
  },
  budget: new StellarRenderBudget(),
  prepared: new Map(),
  bodyCache: new RasterCache(32 * 1024 * 1024, 96),
  textures: { has: () => true, needsWork: () => false, bytes: 0, readyCount: 0 },
  scheduler: new StellarWorkScheduler(),
  lastGpuSample: 0,
  stations: { bytes: 0 },
  shipLighting: { bytes: 0 },
  atlasExtent: 512,
  canvas: {},
  staging: {
    width: 0,
    height: 0,
    getContext: () => ({
      clearRect() {},
      drawImage: (...args) => transfers.push(args),
    }),
  },
  renderBody: (job, tile) => painted.push({ id: job.options.id, tile }),
  cacheTile(job) {
    this.bodyCache.set(job.options.id, {
      stamp: job.stamp,
      canvas: { width: job.size, height: job.size },
    });
  },
});
const bodies = Array.from({ length: 10 }, (_, index) => ({
  id: 'planet-' + index,
  biome: 'temperate',
  center: { x: 30 + index * 40, y: 100 },
  radius: 15,
  viewportWidth: 800,
  viewportHeight: 600,
  light: { x: 1, y: 0 },
  yaw: 0,
  tilt: 0.5,
  time: 10,
}));
const offscreen = { ...bodies[0], id: 'offscreen', center: { x: -2000, y: 100 } };
renderer.prepare([...bodies, offscreen]);
assert.equal(renderer.statistics.visible, bodies.length);
assert.equal(renderer.statistics.rendered, bodies.length);
assert.equal(renderer.statistics.copies, 1);
assert.equal(transfers.length, 1);
assert.equal(painted.length, bodies.length);
for (const body of bodies) {
  assert.equal(renderer.draw({ drawImage: (...args) => draws.push(args) }, body), true);
}
assert.equal(draws.length, bodies.length);
assert.equal(transfers.length, 1, 'ordered composition must reuse prepared tiles');
renderer.prepare(bodies);
assert.equal(renderer.statistics.rendered, 0);
assert.equal(renderer.statistics.copies, 0);
renderer.prepare(bodies.map((body) => ({ ...body, yaw: 0.9 })));
assert.equal(renderer.statistics.rendered, bodies.length);
assert.equal(renderer.statistics.copies, 1);
// A pending GPU batch cannot trigger an unbudgeted render from ordered composition.
renderer.gpuTimer.busy = true;
const rotated = bodies.map((body) => ({ ...body, yaw: 1.4 }));
renderer.prepare(rotated);
assert.equal(renderer.statistics.deferred, bodies.length);
assert.equal(renderer.statistics.rendered, 0);
const before = transfers.length;
assert.equal(renderer.draw({ drawImage() {} }, rotated[0]), true);
assert.equal(transfers.length, before);
const cold = { ...rotated[0], id: 'cold' };
assert.equal(renderer.draw({ drawImage() {} }, cold), false);
assert.equal(transfers.length, before);
renderer.gpuTimer.busy = false;
renderer.prepare(rotated);
assert.equal(renderer.statistics.deferred, 0);

// A slow bake query must not monopolize all future frames.
renderer.textures.needsWork = () => true;
renderer.bakeTurn = true;
let baked = 0;
renderer.bakeSurface = () => {
  baked += 1;
};
const nextRotation = bodies.map((body) => ({ ...body, yaw: 2 }));
renderer.prepare(nextRotation);
assert.equal(baked, 1);
assert.equal(renderer.statistics.rendered, 0);
renderer.gpuTimer.busy = true;
renderer.prepare(nextRotation);
assert.equal(baked, 1);
renderer.gpuTimer.busy = false;
renderer.prepare(nextRotation);
assert.equal(baked, 1);
assert.ok(renderer.statistics.rendered > 0, 'completed bake must yield to display work');
console.log('PASS stellar batching, cache reuse, culling, adaptive resolution and deferred work');

const releasedCache = new RasterCache(1024, 4);
const releasedCanvas = { width: 8, height: 8 };
assert(releasedCache.set('owned', { canvas: releasedCanvas }));
releasedCache.clear();
assert.equal(releasedCache.bytes, 0);
assert.deepEqual(releasedCanvas, { width: 0, height: 0 });
