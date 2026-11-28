'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { drawFieldShipSprite } = load('src/ui/ships/field-ship-sprite.ts');
const { drawCombatShipBody } = load('src/ui/combat/combat-ship-detail-renderer.ts');
const localRenderer = fs.readFileSync(
  path.join(root, 'src/ui/local-space/local-space-renderer.ts'),
  'utf8'
);
const salvageRenderer = fs.readFileSync(
  path.join(root, 'src/ui/salvage/salvage-space-renderer.ts'),
  'utf8'
);

assert(localRenderer.includes('drawFieldShipSprite('));
assert(salvageRenderer.includes('drawFieldShipSprite('));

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
  drawFieldShipSprite(ctx, lighting, image, hardpoints, geometry, '#a4b2ba');
const combat = (ctx, lighting) => drawCombatShipBody(ctx, geometry, 1, image, hardpoints, lighting);

assert.deepEqual(captureDraw(field), captureDraw(combat));

const fallbackField = (ctx, lighting) =>
  drawFieldShipSprite(ctx, lighting, null, hardpoints, geometry, '#a4b2ba');
const fallbackCombat = (ctx, lighting) =>
  drawCombatShipBody(ctx, geometry, 1, null, hardpoints, lighting);
assert.deepEqual(captureDraw(fallbackField), captureDraw(fallbackCombat));

console.log('PASS field and combat ship sprite parity');
