'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const lod = loadStandaloneTypeScriptModule(root, 'src/ui/salvage/salvage-mesh-lod-cache.ts');
const { drawProjectedSalvageMesh } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/salvage/salvage-container-mesh.ts'
);
const originalDocument = global.document;

let created = 0;
const draws = [];
const rotations = [];
function fakeContext() {
  return {
    translate() {},
    setTransform() {},
    fillRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    fill() {},
    save() {},
    restore() {},
    rotate(angle) {
      rotations.push(angle);
    },
    drawImage(canvas) {
      draws.push(canvas);
    },
  };
}
global.document = {
  createElement(tag) {
    assert.equal(tag, 'canvas');
    created += 1;
    return {
      width: 0,
      height: 0,
      getContext(type) {
        assert.equal(type, '2d');
        return fakeContext();
      },
    };
  },
};

const mesh = [
  {
    points: [
      [-1.5, -0.7, 0.2],
      [0.9, -0.7, 0.2],
      [0.9, 0.5, 0.2],
      [-1.5, 0.5, 0.2],
    ],
    normal: [0, 0, 1],
    color: [110, 130, 140],
  },
];
const scene = fakeContext();
try {
  assert(lod.drawCachedSalvageMesh(scene, 'corridor', mesh, 12, { x: 0.2, y: 0.1, z: 0.3 }, 192));
  assert.equal(created, 1);
  assert.equal(draws.length, 1);

  lod.drawCachedSalvageMesh(scene, 'corridor', mesh, 8, { x: 0.2, y: 0.1, z: 1.25 }, 192);
  assert.equal(created, 1, 'Z rotation and size changes must reuse one 3D view');
  assert.equal(draws[0], draws[1], 'same actual mesh raster is reused across objects');

  lod.drawCachedSalvageMesh(scene, 'corridor', mesh, 12, { x: 1.3, y: 0.1, z: 0 }, 192);
  assert.equal(created, 2, 'changed tumble tilt needs a new accurate mesh projection');

  lod.drawCachedSalvageMesh(scene, 'truss', mesh, 12, { x: 0.2, y: 0.1, z: 0 }, 192);
  assert.equal(created, 3, 'different shipwreck variants must never share one silhouette');

  lod.drawCachedSalvageMesh(scene, 'section:bridge', mesh, 12, { x: 0.2, y: 0.1, z: 0 }, 256);
  assert.equal(created, 4, 'large ship-room sections use a higher-resolution cached mesh');

  assert(
    rotations.some((rotation) => Math.abs(rotation + 1.25) < 0.001),
    'canvas rotates in the correct opposite screen-space direction'
  );
  assert.equal(draws.length, 5, 'every object must draw after the cache lookup');
  const filtered = fakeContext();
  filtered.filter = 'brightness(0.18)';
  const paintedSprites = [];
  filtered.save = function () {
    this.savedFilter = this.filter;
  };
  filtered.restore = function () {
    this.filter = this.savedFilter;
  };
  filtered.drawImage = function (canvas) {
    assert.equal(this.filter, 'none');
    paintedSprites.push(canvas);
  };
  const rotation = { x: 0.2, y: 0.1, z: 0.3 };
  lod.drawCachedSalvageMesh(filtered, 'corridor', mesh, 12, rotation, 192);
  lod.drawCachedSalvageMesh(filtered, 'corridor', mesh, 12, rotation, 192);
  assert.equal(created, 5, 'identical lighting must reuse the shaded raster');
  assert.equal(paintedSprites[0], paintedSprites[1]);
  assert.equal(filtered.filter, 'brightness(0.18)');
} finally {
  global.document = originalDocument;
}

console.log('PASS salvage mesh LOD reuses actual type-specific 3D geometry at multiple angles');

const painted = [];
const context = {
  ...fakeContext(),
  filter: 'none',
  fill() {
    painted.push({ filter: this.filter, color: this.fillStyle });
  },
};
const orientation = { x: 0, y: 0, z: 0 };
drawProjectedSalvageMesh(context, mesh, 100, orientation);
const classic = painted[0].color.match(/\d+/g).map(Number);
context.filter = 'brightness(0.18)';
drawProjectedSalvageMesh(context, mesh, 100, orientation);
assert.equal(painted[1].filter, 'none', 'each mesh face must bypass Canvas filters');
assert.equal(context.filter, 'brightness(0.18)', 'restore filter for later effects');
const lit = painted[1].color.match(/\d+/g).map(Number);
for (let index = 0; index < classic.length; index++) {
  assert(Math.abs(lit[index] - Math.round(classic[index] * 0.18)) <= 1);
}
context.filter = 'brightness(18%)';
drawProjectedSalvageMesh(context, mesh, 100, orientation);
assert.deepEqual(painted[2], painted[1]);
assert.equal(context.filter, 'brightness(18%)');
context.filter = 'blur(2px)';
drawProjectedSalvageMesh(context, mesh, 100, orientation);
assert.deepEqual(painted[3], { filter: 'blur(2px)', color: painted[0].color });
console.log('PASS projected wreck faces bake brightness without per-polygon Canvas filters');
