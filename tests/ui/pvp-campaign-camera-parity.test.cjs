'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { CombatCamera } = load('src/ui/combat/combat-camera.ts');
const { PvPMapCamera } = load('src/ui/combat/pvp-map-camera.ts');
const dimensions = load('src/core/combat-map-dimensions.ts');

const width = dimensions.COMBAT_MAP_WIDTH;
const height = dimensions.COMBAT_MAP_HEIGHT;
assert.equal(width, 4200);
assert.equal(height, 2600);

const native = new CombatCamera();
const campaign = new PvPMapCamera(width, height);
campaign.setViewDimensions(1600, 900);
campaign.fit(1600, 900);
const point = { x: 1800, y: 900 };
assert.deepEqual(
  campaign.worldToScreen(point, 1600, 900),
  native.project(point, 1600, 900, width, height)
);

native.zoomAt(2, 700, 420, 1600, 900);
campaign.zoomAt(2, { x: 700, y: 420 }, 1600, 900);
native.pan(42, -35);
campaign.pan(42, -35);
native.zoomAt(100, 700, 420, 1600, 900);
campaign.zoomAt(100, { x: 700, y: 420 }, 1600, 900);
assert.equal(native.zoom, 8);
assert.equal(campaign.getRelativeZoom(), 8);
const cameraPose = campaign.pose();
const reentered = new PvPMapCamera(width, height);
reentered.setViewDimensions(1600, 900);
reentered.restorePose(cameraPose);
assert.deepEqual(reentered.pose(), cameraPose);
assert.deepEqual(
  reentered.worldToScreen(point, 1600, 900),
  campaign.worldToScreen(point, 1600, 900)
);
const screen = campaign.worldToScreen(point, 1600, 900);
assert.deepEqual(screen, native.project(point, 1600, 900, width, height));
const expectedScale = native.scale(1600, 900, width, height);
assert.equal(campaign.getZoom(), expectedScale);
const world = campaign.screenToWorld(screen, 1600, 900);
assert(Math.abs(world.x - point.x) < 1e-7);
assert(Math.abs(world.y - point.y) < 1e-7);

const mining = fs.readFileSync(
  path.join(root, 'src/ui/local-space/local-space-renderer.ts'),
  'utf8'
);
const salvage = fs.readFileSync(
  path.join(root, 'src/ui/salvage/salvage-space-renderer.ts'),
  'utf8'
);
for (const source of [mining, salvage]) {
  assert(source.includes('new PvPMapCamera(model.width, model.height)'));
  assert(source.includes('new FleetNativeCombatRenderer('));
  assert(source.includes('model.combat,'));
}

// FleetCombat must not create a substitute battle before a hostile world contact.
// The same physical canvas and camera carry neutral world and native combat.
const exercise = fs.readFileSync(path.join(root, 'src/app/fleet-field-session.ts'), 'utf8');
assert(exercise.includes('createGameController('));
assert(!exercise.includes('new CombatCamera('));
assert(!fs.existsSync(path.join(root, 'src/ui/start/fleet-idle-world-canvas.ts')));
campaign.combat.pan(50, -30);
assert.deepEqual(
  campaign.worldToScreen(point, 1600, 900),
  campaign.combat.project(point, 1600, 900, width, height)
);
console.log('PASS PvP camera and the same FleetNative renderer used in mining/salvage career maps');
