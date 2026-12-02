'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');

const calls = [];
const offscreen = {
  clearRect() {},
  drawImage(...args) {
    calls.push(args);
  },
  createLinearGradient() {
    return { addColorStop() {} };
  },
  fillRect() {},
};
const buffer = { width: 0, height: 0, getContext: () => offscreen };
const previousDocument = global.document;
global.document = { createElement: () => buffer };
try {
  const { ShipLightingRenderer } = loadStandaloneTypeScriptModule(
    root,
    'src/ui/ships/ship-lighting-renderer.ts'
  );
  const lighting = new ShipLightingRenderer();
  const image = {};
  for (const ratio of [1, 2]) {
    const context = {
      getTransform: () => ({ a: 0, b: ratio }),
      save() {},
      restore() {},
      drawImage() {},
    };
    for (const width of [20, 50, 100]) {
      lighting.draw(context, {
        image,
        width,
        height: width / 2,
        angle: 0,
        light: { x: 1, y: 0 },
        offsetX: 0,
        offsetY: 0,
      });
      assert.equal(buffer.width, width * ratio);
      assert.equal(buffer.height, (width / 2) * ratio);
      assert.equal(context.filter, 'none');
      assert.equal(context.imageSmoothingEnabled, true);
      assert.equal(calls.at(-1)[0], image);
    }
  }
} finally {
  global.document = previousDocument;
}
console.log('PASS shared ship lighting preserves target device pixel resolution');
