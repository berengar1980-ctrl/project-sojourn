'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { drawFieldShipSprite, projectFieldShipGeometry, FIELD_SHIP_FALLBACK_COLOR } = load(
  'src/ui/ships/field-ship-sprite.ts'
);
const { MapCamera } = load('src/ui/map/map-camera.ts');
const { drawCombatShipBody } = load('src/ui/combat/combat-ship-detail-renderer.ts');
const localRenderer = fs.readFileSync(
  path.join(root, 'src/ui/local-space/local-space-renderer.ts'),
  'utf8'
);
const salvageRenderer = fs.readFileSync(
  path.join(root, 'src/ui/salvage/salvage-space-renderer.ts'),
  'utf8'
);
const fieldNpcShip = fs.readFileSync(
  path.join(root, 'src/ui/ships/field-npc-ship-renderer.ts'),
  'utf8'
);
const combatShip = fs.readFileSync(
  path.join(root, 'src/ui/combat/combat-ship-detail-renderer.ts'),
  'utf8'
);

assert(localRenderer.includes('drawFieldShipSprite('));
assert(salvageRenderer.includes('drawFieldShipSprite('));
assert(localRenderer.includes('projectFieldShipGeometry('));
assert(salvageRenderer.includes('projectFieldShipGeometry('));
assert(combatShip.includes('drawFieldShipName('));
assert.equal(FIELD_SHIP_FALLBACK_COLOR, '#a4b2ba');
assert(fieldNpcShip.includes('FIELD_SHIP_FALLBACK_COLOR'));
assert(combatShip.includes('FIELD_SHIP_FALLBACK_COLOR'));
assert(!localRenderer.includes("'#a4b2ba'"));
assert(!salvageRenderer.includes("'#a4b2ba'"));

const camera = new MapCamera(2400, 1400);
camera.fit(1280, 720);
const ship = {
  position: { x: 800, y: 420 },
  nominalLengthMeters: 60,
  spriteAspectRatio: 2.5,
  headingRadians: Math.PI / 5,
};
const sprite = { complete: true, naturalWidth: 512, naturalHeight: 256 };
assert.deepEqual(
  projectFieldShipGeometry(camera, ship, sprite, 1280, 720),
  {
    center: camera.worldToScreen(ship.position, 1280, 720),
    width: camera.scale(ship.nominalLengthMeters),
    height: camera.scale(ship.nominalLengthMeters) / 2,
    angle: ship.headingRadians,
  },
  'loaded sprites determine the shared field ship aspect ratio'
);
assert.equal(
  projectFieldShipGeometry(camera, ship, null, 1280, 720).height,
  camera.scale(ship.nominalLengthMeters) / ship.spriteAspectRatio,
  'the view model aspect ratio is used while the sprite is loading'
);

const paddedShip = {
  ...ship,
  hardpoints: { sourceWidth: 260, visibleWidthPx: 240 },
};
const paddedGeometry = projectFieldShipGeometry(camera, paddedShip, sprite, 1280, 720);
assert.equal(paddedGeometry.width, camera.scale(65));
assert.equal(paddedGeometry.height, camera.scale(65) / 2);
assert(Math.abs((paddedGeometry.width * 240) / 260 - camera.scale(60)) < 1e-9);

function captureDraw(draw) {
  const calls = [];
  const context = {
    globalAlpha: 1,
    fillStyle: '',
    save: () => calls.push(['save']),
    restore: () => calls.push(['restore']),
    translate: (...args) => calls.push(['translate', ...args]),
    rotate: (...args) => calls.push(['rotate', ...args]),
    drawImage: (...args) => calls.push(['drawImage', ...args]),
    fillRect: (...args) => calls.push(['fillRect', context.fillStyle, ...args]),
  };
  const lighting = { draw: (_context, options) => calls.push(['lighting', options]) };
  draw(context, lighting);
  return calls;
}

const geometry = {
  center: { x: 320, y: 240 },
  width: 180,
  height: 72,
  angle: Math.PI / 3,
};
const hardpoints = {
  sourceWidth: 100,
  pivot: { x: 50, y: 50 },
  shield: { centerX: 60, centerY: 50, radiusX: 40, radiusY: 20 },
};
const image = { complete: true, naturalWidth: 512 };
const field = (ctx, lighting) =>
  drawFieldShipSprite(ctx, lighting, image, hardpoints, geometry, FIELD_SHIP_FALLBACK_COLOR);
const combat = (ctx, lighting) => drawCombatShipBody(ctx, geometry, 1, image, hardpoints, lighting);

assert.deepEqual(captureDraw(field), captureDraw(combat));

const fallbackField = (ctx, lighting) =>
  drawFieldShipSprite(ctx, lighting, null, hardpoints, geometry, FIELD_SHIP_FALLBACK_COLOR);
const fallbackCombat = (ctx, lighting) =>
  drawCombatShipBody(ctx, geometry, 1, null, hardpoints, lighting);
assert.deepEqual(captureDraw(fallbackField), captureDraw(fallbackCombat));

console.log('PASS field and combat ship sprite parity');
