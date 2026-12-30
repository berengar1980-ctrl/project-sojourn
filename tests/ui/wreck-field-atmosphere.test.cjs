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
    filter: 'none',
    imageAlphas: [],
    imageFilters: [],
    images: 0,
    imageRects: [],
    imageSources: [],
    save() {
      stack.push({ alpha: this.globalAlpha, filter: this.filter });
    },
    restore() {
      const state = stack.pop();
      this.globalAlpha = state.alpha;
      this.filter = state.filter;
    },
    fillRect() {},
    drawImage(...args) {
      this.images++;
      this.imageSources.push(args[0]);
      this.imageAlphas.push(this.globalAlpha);
      this.imageFilters.push(this.filter);
      if (args.length === 5) this.imageRects.push(args.slice(1));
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
    const canvas = {
      sample: null,
      getContext() {
        const context = fakeContext();
        context.putImageData = (image) => {
          canvas.sample = [...image.data.slice(0, 3)];
        };
        return context;
      },
    };
    return canvas;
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

// At map overview, close zoom or even when panned completely beyond the map,
// the single cached veil must cover the screen, including cinematic roll.
for (const scale of [0.05, 0.5, 1, 8]) {
  const offscreen = fakeContext();
  drawWreckFieldAtmosphere(
    offscreen,
    {
      ...view,
      scale,
      project: (point) => ({ x: point.x * scale + 10000, y: point.y * scale - 10000 }),
    },
    (point) => point
  );
  assert.equal(offscreen.images, 1, 'haze remains visible without any visible map fragments');
  const [x, y, w, h] = offscreen.imageRects[0];
  const halfDiagonal = Math.hypot(view.width, view.height) / 2;
  assert(x <= view.width / 2 - halfDiagonal && x + w >= view.width / 2 + halfDiagonal);
  assert(y <= view.height / 2 - halfDiagonal && y + h >= view.height / 2 + halfDiagonal);
}
assert.equal(textureBuilds, built, 'pan and zoom reuse the same texture');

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
drawWreckResidualEffects(residual, 8, 0, 1, 0);
assert.equal(residual.images, 0, 'distant leaks are culled');
residual.filter = 'brightness(0.23)';
residual.globalAlpha = 0.38;
drawWreckResidualEffects(residual, 40, 0, 1, 0);
assert(residual.images >= 7 && residual.images <= 8, 'bounded overlapping ship-smoke puffs');
assert(
  residual.imageAlphas.some((alpha) => alpha >= 0.8),
  'gas stays visible on dim wrecks'
);
assert(
  residual.imageFilters.every((filter) => filter === 'none'),
  'gas bypasses body lighting'
);
assert.equal(residual.globalAlpha, 0.38, 'body alpha restored');
assert.equal(residual.filter, 'brightness(0.23)', 'body lighting restored');
const blue = residual.imageSources[0].sample;
assert(blue[2] > blue[1] && blue[1] > blue[0], 'blue coolant gas palette');
const greenScene = fakeContext();
drawWreckResidualEffects(greenScene, 40, 0, 1, 7);
assert(greenScene.images >= 7 && greenScene.images <= 8);
const green = greenScene.imageSources[0].sample;
assert(green[1] > green[2] && green[1] > green[0], 'green gas palette');
const dry = fakeContext();
drawWreckResidualEffects(dry, 40, 0, 1, 2);
assert.equal(dry.images, 0, 'most wrecks do not emit gas');
const afterGasTextures = textureBuilds;
drawWreckResidualEffects(greenScene, 40, 0, 2, 7);
drawWreckResidualEffects(residual, 40, 0, 2, 0);
assert.equal(textureBuilds, afterGasTextures, 'colored textures are cached');
delete global.document;

console.log('PASS wreck haze, capped world fragments, cached textures and dense-fog isolation');
