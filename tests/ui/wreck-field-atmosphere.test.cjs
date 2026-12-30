'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const {
  WRECK_FRAGMENT_CELL_LIMIT,
  wreckFragmentGrid,
  isWreckAtmosphereArena,
  drawWreckFieldAtmosphere,
  drawWreckResidualEffects,
} = loadStandaloneTypeScriptModule(root, 'src/ui/space/wreck-field-atmosphere.ts');
const { drawFieldDust, drawFieldDustForeground } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/space/ambient-clouds.ts'
);

const scrap = { kind: 'debris', debrisVariant: 'corridor' };
const rock = { kind: 'resource' };
const destroyed = { kind: 'resource', combatWreckVariant: 'starter', destroyedShipId: 'player' };
assert.equal(isWreckAtmosphereArena([]), false);
assert.equal(isWreckAtmosphereArena([rock]), false);
assert.equal(isWreckAtmosphereArena([destroyed]), false);
assert.equal(isWreckAtmosphereArena([scrap, rock]), false);
assert.equal(isWreckAtmosphereArena([scrap]), true);
assert.equal(isWreckAtmosphereArena([scrap, destroyed]), true);
assert.equal(wreckFragmentGrid(8000, 8000, { x: 0, y: 0 }, 0, 800, 600), null);
assert.equal(wreckFragmentGrid(8000, 8000, { x: 5000, y: 5000 }, 1, 800, 600), null);
for (const scale of [0.015, 0.1, 0.5, 1, 5, 40]) {
  const grid = wreckFragmentGrid(12000, 8000, { x: -300, y: -120 }, scale, 1280, 720);
  if (!grid) continue;
  let cells = 0;
  for (
    let row = Math.ceil(grid.top / grid.stride) * grid.stride;
    row <= grid.bottom;
    row += grid.stride
  ) {
    for (
      let col = Math.ceil(grid.left / grid.stride) * grid.stride;
      col <= grid.right;
      col += grid.stride
    ) {
      cells++;
    }
  }
  assert(cells <= WRECK_FRAGMENT_CELL_LIMIT, 'hard cap is independent of zoom and map size');
}

function fakeContext() {
  const stack = [];
  return {
    globalAlpha: 1,
    images: 0,
    save() {
      stack.push(this.globalAlpha);
    },
    restore() {
      this.globalAlpha = stack.pop();
    },
    fillRect() {},
    drawImage() {
      this.images++;
    },
    translate() {},
    rotate() {},
    beginPath() {},
    ellipse() {},
    lineTo() {},
    moveTo() {},
    closePath() {},
    fill() {},
    createImageData(w, h) {
      return { data: new Uint8ClampedArray(w * h * 4) };
    },
    putImageData() {},
  };
}
let textureBuilds = 0;
global.document = {
  createElement() {
    textureBuilds++;
    return { getContext: () => fakeContext() };
  },
};
const ctx = fakeContext();
ctx.globalAlpha = 0.75;
const view = {
  width: 800,
  height: 600,
  worldWidth: 4000,
  worldHeight: 4000,
  project: (point) => point,
  scale: 1,
  seed: 77,
  time: 0,
};
let deflections = 0;
drawWreckFieldAtmosphere(ctx, view, (point) => {
  deflections++;
  return point;
});
assert(ctx.images > 1, 'cached gray haze and visible fragments are drawn');
assert(ctx.images <= 1 + WRECK_FRAGMENT_CELL_LIMIT * 3);
assert.equal(deflections, ctx.images - 1, 'only visible fragments interact with the hull');
assert.equal(ctx.globalAlpha, 0.75);
const built = textureBuilds;
drawWreckFieldAtmosphere(ctx, { ...view, time: 1 }, (point) => point);
assert.equal(textureBuilds, built, 'no textures are rebuilt each frame');

const scene = fakeContext();
drawFieldDust(scene, 800, 600, 800, 600, (point) => point, 1, 77, 0, 1);
const beforeForeground = scene.images;
drawFieldDustForeground(scene);
assert(scene.images > beforeForeground, 'regular dust still has a foreground');
drawFieldDust(scene, 800, 600, 800, 600, (point) => point, 1, 77, 1, 1, [], 'wreck');
const afterWreck = scene.images;
drawFieldDustForeground(scene);
assert.equal(scene.images, afterWreck, 'no dense dust foreground may leak into wreck maps');
const residual = fakeContext();
drawWreckResidualEffects(residual, 10, 0, 1, 0);
assert.equal(residual.images, 0, 'distant leaks are culled');
drawWreckResidualEffects(residual, 40, 0, 1, 0);
assert.equal(residual.images, 2, 'at most two cached gas wisps per eligible wreck');
delete global.document;

console.log('PASS wreck haze, capped world fragments, cached textures and dense-fog isolation');
