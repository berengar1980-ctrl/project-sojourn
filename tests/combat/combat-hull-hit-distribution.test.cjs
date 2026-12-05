'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const {
  buildHullPixelMask,
  hullHitDepth,
  hullLongitudinalThird,
  selectWeaponHullPixel,
} = loadStandaloneTypeScriptModule(root, 'src/ui/combat/hull-hit-distribution.ts');

function makeMask(width, height, visible) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (visible(x, y)) rgba[(y * width + x) * 4 + 3] = 255;
    }
  }
  return buildHullPixelMask(width, height, rgba);
}

const width = 120;
const height = 60;
const centerY = 30;
const visible = (x, y) => x >= 12 && x < 108 && y >= 6 && y < 54;
const mask = makeMask(width, height, visible);
const counts = [0, 0, 0];
for (let id = 1; id <= 5000; id += 1) {
  const roll = hullHitDepth(id);
  assert.deepEqual(roll, hullHitDepth(id), 'hit ID gives a stable depth');
  assert(roll.depth >= roll.band / 3 && roll.depth < (roll.band + 1) / 3);
  counts[roll.band] += 1;
}
for (const [band, share] of [0.5, 0.3, 0.2].entries()) {
  assert(Math.abs(counts[band] / 5000 - share) < 0.025, 'weighted band ' + band);
}

const actual = [0, 0, 0];
for (let id = 1; id <= 1200; id += 1) {
  const contact = { x: 92, y: 54 };
  const source = { x: 92, y: 180 };
  const hit = selectWeaponHullPixel(mask, contact, source, centerY, id);
  assert(hit && visible(Math.floor(hit.x), Math.floor(hit.y)));
  assert(hit.y > centerY, 'starboard incoming shot cannot appear on port side');
  assert.equal(hullLongitudinalThird(mask, hit.x), 2, 'front third is locked');
  const depth = (53.5 - hit.y) / 23;
  const band = Math.min(2, Math.floor(depth * 3));
  assert.equal(band, hullHitDepth(id).band, 'selected opaque pixel honors the depth band');
  actual[band] += 1;
}
for (const [band, share] of [0.5, 0.3, 0.2].entries()) {
  assert(Math.abs(actual[band] / 1200 - share) < 0.05, 'actual rendered band ' + band);
}

const perforated = (x, y) =>
  visible(x, y) && !(x >= 89 && x <= 97 && y >= 36 && y <= 49);
const damagedMask = makeMask(width, height, perforated);
for (const x of [25, 60, 95]) {
  for (const side of [-1, 1]) {
    const contact = { x, y: centerY + side * 24 };
    const source = { x: x + 24, y: centerY + side * 200 };
    for (let id = 1; id <= 150; id += 1) {
      const hit = selectWeaponHullPixel(damagedMask, contact, source, centerY, id);
      assert(hit && perforated(Math.floor(hit.x), Math.floor(hit.y)));
      assert((hit.y - centerY) * side > 0, 'side never changes, including diagonal shots');
      assert.equal(hullLongitudinalThird(damagedMask, hit.x), hullLongitudinalThird(mask, x));
    }
  }
}

// A fully transparent sector must not fall back to another side or third.
const emptyFrontSide = makeMask(width, height, (x, y) => visible(x, y) && !(x >= 76 && y >= 30));
assert.equal(
  selectWeaponHullPixel(emptyFrontSide, { x: 95, y: 54 }, { x: 95, y: 180 }, centerY, 1),
  null
);
console.log('PASS weighted hull depth, locked side and third, deterministic opaque-pixel selection');
