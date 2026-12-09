'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const { MapCamera } = loadStandaloneTypeScriptModule(root, 'src/ui/map/map-camera.ts');
const { StellarDepthQueue } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/map/stellar-depth-queue.ts'
);
const { StellarStarfield } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/map/stellar-starfield.ts'
);

const camera = new MapCamera(6200, 5200);
camera.fit(1280, 800);
camera.setPerspectiveEnabled(true);
camera.setOrientation(0, Math.PI / 3);
const center = camera.getCenter();
const order = [];
const queue = new StellarDepthQueue(camera);
queue.add({ x: center.x, y: center.y + 100 }, () => order.push('near'));
queue.add({ x: center.x, y: center.y - 100 }, () => order.push('far'));
queue.add(center, () => order.push('sun'));
queue.overlay(() => order.push('labels'));
queue.flush();
assert.deepEqual(order, ['far', 'sun', 'near', 'labels']);
queue.flush();
assert.equal(order.length, 4);

function sky(seed, yaw) {
  const calls = [];
  const ctx = { fillRect: (...args) => calls.push(args) };
  new StellarStarfield(seed).draw(ctx, {
    width: 1280,
    height: 800,
    cameraCenter: center,
    cameraZoom: 1,
    orientation: { yaw, tilt: Math.PI / 6 },
    timeSeconds: 0,
  });
  return calls;
}
const stars = sky(123, 0);
assert.ok(stars.length > 100 && stars.length < 2400);
assert.deepEqual(stars, sky(123, 0));
assert.notDeepEqual(stars, sky(123, Math.PI / 2));
assert.notDeepEqual(stars, sky(124, 0));
assert.ok(stars.every((values) => values.every(Number.isFinite)));
console.log('PASS perspective depth order, deterministic spatial sky and camera rotation');
