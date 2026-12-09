'use strict';

const { readModuleSource } = require('../module-source.cjs');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '../..');
const background = fs.readFileSync(
  path.join(root, 'src/ui/space/space-background-renderer.ts'),
  'utf8'
);
const starMap = readModuleSource(root, 'src/ui/map/topdown-map-renderer.ts');
const localSpace = readModuleSource(root, 'src/ui/local-space/local-space-renderer.ts');
const camera = fs.readFileSync(path.join(root, 'src/ui/map/map-camera.ts'), 'utf8');

assert(background.includes('drawMilkyWay'), 'space background must render a milky-way layer');
assert(background.includes('drawNebulae'), 'space background must render drifting nebulae');
assert(background.includes('NebulaLobe'), 'nebulae must be layered irregular cloud clusters');
assert(background.includes('globalCompositeOperation'), 'nebula lobes must blend into one cloud');
assert(
  !background.includes('context.ellipse'),
  'space nebula renderer must not draw obvious ellipse clouds'
);
assert(
  background.includes('nearStars') && background.includes('view, 0.62'),
  'shared background must include a strongly separated near-star parallax layer'
);
assert(
  background.includes('view, 0.36') && background.includes('const parallax = 0.24'),
  'mid stars and nebulae must move visibly during camera panning'
);
assert(background.includes('cameraCenter'), 'background must respond to camera position');
assert(background.includes('timeSeconds'), 'background must support slow time-based drift');
assert(starMap.includes('SpaceBackgroundRenderer'), 'star map must use shared space background');
assert(
  localSpace.includes('SpaceBackgroundRenderer'),
  'local space must use shared space background'
);
assert(camera.includes('getCenter'), 'camera must expose read-only center for parallax rendering');
// Test the shared sun options directly: the animation must survive renderer extraction.
const { stellarStarOptions } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/map/stellar-scene-bodies.ts'
);
const { MapCamera } = loadStandaloneTypeScriptModule(root, 'src/ui/map/map-camera.ts');
const starCamera = new MapCamera(6200, 5200);
starCamera.fit(1280, 800);
const model = {
  star: {
    id: 'solis',
    position: { x: 3100, y: 2600 },
    colorCore: '#fff3ca',
    colorCorona: '#ffac42',
  },
};
const radiusAt = (time) => stellarStarOptions(model, starCamera, 1280, 800, time).radius;
const period = (2 * Math.PI) / 1.25;
assert.equal(radiusAt(0), 54);
assert.ok(Math.abs(radiusAt(period / 4) - 54 * 1.045) < 1e-8);
assert.ok(Math.abs(radiusAt(period * 0.75) - 54 * 0.955) < 1e-8);
assert.ok(Math.abs(radiusAt(period) - radiusAt(0)) < 1e-8);
assert(
  starMap.includes('stellarStarOptions(this.model, this.camera'),
  'star-map drawing must use the shared animated sun options'
);

console.log('PASS stronger parallax stars and layered nebula cloud rendering');
