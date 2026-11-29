'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const { MapCamera } = loadStandaloneTypeScriptModule(root, 'src/ui/map/map-camera.ts');
const { centerLocalFieldCamera } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/map/local-field-camera-centering.ts'
);
const localSpace = fs.readFileSync(
  path.join(root, 'src/ui/local-space/local-space-renderer.ts'),
  'utf8'
);
const salvage = fs.readFileSync(
  path.join(root, 'src/ui/salvage/salvage-space-renderer.ts'),
  'utf8'
);

for (const ship of [
  { x: 180, y: 280 },
  { x: 1920, y: 1120 },
]) {
  const camera = new MapCamera(2400, 1400);
  centerLocalFieldCamera(camera, ship, 1280, 720);
  const projected = camera.worldToScreen(ship, 1280, 720);
  assert(Math.abs(projected.x - 640) < 1e-8);
  assert(Math.abs(projected.y - 360) < 1e-8);
}

assert(localSpace.includes('centerLocalFieldCamera('));
assert(salvage.includes('centerLocalFieldCamera('));
console.log('PASS mining and salvage fields start with the player ship centered');
