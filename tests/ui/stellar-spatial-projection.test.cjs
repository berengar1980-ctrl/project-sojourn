'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

require.extensions['.ts'] = (module, filename) =>
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    filename
  );

const projection = require('../../src/ui/space/space-view-projection.ts');
const { projectSpaceOffset, transformSpacePlane } = projection;
const { MapCamera } = require('../../src/ui/map/map-camera.ts');
const bodyModule = require('../../src/ui/space/procedural-space-body-renderer.ts');
const { ProceduralSpaceBodyRenderer } = bodyModule;

const width = 1280;
const height = 800;
const camera = new MapCamera(6200, 5200);
camera.fit(width, height);

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
}

for (const yaw of [0, 0.6, -2.2, Math.PI]) {
  for (const tilt of [0, 0.4, Math.PI / 3]) {
    const orientation = { yaw, tilt };
    camera.setOrientation(yaw, tilt);
    const center = camera.getCenter();
    const offset = projectSpaceOffset(120, -80, 0, orientation);
    const screen = camera.worldToScreen(
      { x: center.x + 120 / camera.getZoom(), y: center.y - 80 / camera.getZoom() },
      width,
      height
    );
    close(screen.x, width / 2 + offset.x);
    close(screen.y, height / 2 + offset.y);
    const point = projectSpaceOffset(120, -80, 30, orientation);
    close(Math.hypot(point.x, point.y, point.depth), Math.hypot(120, -80, 30));
    let matrix;
    const context = { transform: (...values) => (matrix = values) };
    transformSpacePlane(context, { x: 120, y: 80 }, orientation);
    close(matrix[0] * 120 + matrix[2] * -80 + matrix[4], 120 + offset.x);
    close(matrix[1] * 120 + matrix[3] * -80 + matrix[5], 80 + offset.y);
  }
}

// Existing asteroid identities, texture seeds and radii must be preserved.
function field(orientation) {
  const renderer = Object.create(ProceduralSpaceBodyRenderer.prototype);
  const items = [];
  renderer.drawAsteroid = (item) => items.push(item);
  renderer.drawAsteroidField('parity-field', 100, 200, 30, { x: 1, y: 0 }, orientation);
  return items;
}

const flat = field();
const overhead = field({ yaw: 0, tilt: 0 });
const tilted = field({ yaw: 0.8, tilt: 0.6 });
assert.equal(flat.length, 18);
assert.deepEqual(overhead, flat);
assert.equal(tilted.length, flat.length);
for (const [index, item] of tilted.entries()) {
  assert.equal(item.id, flat[index].id);
  assert.equal(item.kind, flat[index].kind);
  assert.equal(item.radius, flat[index].radius);
  assert.ok(Number.isFinite(item.x) && Number.isFinite(item.y));
}
assert.ok(tilted.some((item, index) => item.x !== flat[index].x || item.y !== flat[index].y));
console.log('PASS shared spatial projection and seeded asteroid field parity');
