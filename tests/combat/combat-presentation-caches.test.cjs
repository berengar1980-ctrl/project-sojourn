'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule: load } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');

function fakeCanvas(width = 100, height = 100) {
  const canvas = { width, height };
  const ctx = {
    canvas,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    filter: 'none',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    cleared: 0,
    draws: 0,
    gradients: [],
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    clearRect() {
      this.cleared++;
    },
    drawImage() {
      this.draws++;
    },
    putImageData() {},
    createImageData(w, h) {
      return { data: new Uint8ClampedArray(w * h * 4) };
    },
    getImageData(_x, _y, w, h) {
      return { data: new Uint8ClampedArray(w * h * 4).fill(255) };
    },
    createRadialGradient(...args) {
      this.gradients.push(args);
      return { addColorStop() {} };
    },
    fillRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    getTransform() {
      return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    },
  };
  canvas.getContext = () => ctx;
  return canvas;
}

const created = [];
globalThis.document = {
  createElement() {
    const canvas = fakeCanvas();
    created.push(canvas);
    return canvas;
  },
};

const { drawHullMask } = load(root, 'src/ui/combat/combat-hull-mask.ts');
const screen = fakeCanvas().getContext();
const image = { complete: true, naturalWidth: 320, naturalHeight: 160 };
const geometry = { center: { x: 50, y: 50 }, angle: 0, width: 40, height: 20 };
const scar = { id: 1, severity: 0.3, damage: 4, local: { x: 0, y: 0 } };
const paint = (scars, now = 0, pose = geometry) =>
  drawHullMask(screen, image, pose, undefined, scars, 60, now);
paint([scar]);
const layer = created[0].getContext();
assert.equal(layer.cleared, 1);
paint([structuredClone(scar)], 1, { ...geometry, width: 80, height: 40, angle: 1 });
assert.equal(layer.cleared, 1, 'unchanged scars are reused at another heading and zoom');
assert.equal(screen.draws, 2, 'the cached overlay is still drawn each frame');
paint([{ ...scar, severity: 0.4 }]);
assert.equal(layer.cleared, 2, 'changed damage invalidates the static overlay');
paint([{ ...scar, severity: 0.8 }], 1);
const flame = layer.gradients.at(-1);
paint([{ ...scar, severity: 0.8 }], 2);
assert.equal(layer.cleared, 4, 'animated flames retain the original mask repaint');
assert.notDeepEqual(layer.gradients.at(-1), flame, 'flame flicker remains time dependent');
paint([scar]);
assert.equal(layer.cleared, 5, 'transition to repaired static damage repaints');

const { drawDustCloud, drawFieldDust, drawFieldDustForeground } = load(
  root,
  'src/ui/space/ambient-clouds.ts'
);
const dust = fakeCanvas().getContext();
drawDustCloud(dust, { x: 50, y: 50 }, 10, 0, 0.7, 0, 20);
assert.equal(dust.draws, 22, 'visible wisps retain full density');
drawDustCloud(dust, { x: -10000, y: 50 }, 10, 0, 0.7, 0, 20);
assert.equal(dust.draws, 22, 'fully offscreen wisps require no draw calls');
dust.getTransform = () => ({ a: 0, b: 2, c: -2, d: 0, e: 150, f: 20050 });
drawDustCloud(dust, { x: -10000, y: 50 }, 10, 0, 0.7, 0, 20);
assert.equal(dust.draws, 44, 'culling respects both camera rotation and device scale');

let projections = 0;
const frame = fakeCanvas(500, 500).getContext();
drawFieldDust(
  frame,
  500,
  500,
  500,
  500,
  (point) => {
    projections++;
    return point;
  },
  1,
  42,
  0,
  1
);
const backgroundProjections = projections;
const backgroundDraws = frame.draws;
drawFieldDustForeground(frame);
assert.equal(projections, backgroundProjections, 'both layers share projected clouds and wakes');
assert(frame.draws > backgroundDraws, 'foreground still paints its independent wisps');
console.log('PASS cached hull overlays, unchanged visible density and transformed dust culling');

const { FleetNativeShipSprites } = load(root, 'src/ui/combat/fleet-native-ship-sprites.ts');
const sprites = new FleetNativeShipSprites(() => {});
const actor = {
  id: 'test-actor',
  shipId: 'unknown-ship',
  position: { x: 10, y: 20 },
  headingRadians: 0,
};
const arena = { width: 1000, height: 1000 };
let shipProjections = 0;
const camera = {
  scale: () => 1,
  project: (point) => {
    shipProjections++;
    return { ...point };
  },
};
const first = sprites.frameGeometry(actor, 100, 100, camera, arena);
assert.equal(sprites.frameGeometry(actor, 100, 100, camera, arena), first);
assert.equal(shipProjections, 1, 'a repeated projection reuses the current drawing cache');
const another = { ...actor, position: { x: 50, y: 60 } };
assert.notDeepEqual(sprites.frameGeometry(another, 100, 100, camera, arena).center, first.center);
actor.position = { x: 30, y: 40 };
assert.notDeepEqual(sprites.geometry(actor, 100, 100, camera, arena).center, first.center);
sprites.clearFrameGeometry();
assert.notDeepEqual(sprites.frameGeometry(actor, 100, 100, camera, arena).center, first.center);
sprites.destroy();
console.log('PASS per-frame geometry reuse, snapshot identity, uncached picking and invalidation');
