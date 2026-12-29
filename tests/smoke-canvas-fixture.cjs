'use strict';

// Minimal Canvas API for pixel-level testing of the actual generated wisp atlas.
function smokeCanvasFixture() {
  const textures = [];
  const original = globalThis.document;
  globalThis.document = {
    createElement(tag) {
      if (tag !== 'canvas') throw new Error('expected a canvas');
      const sprite = {
        width: 0,
        height: 0,
        getContext: () => ({
          createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
          putImageData(image) {
            sprite.pixels = image.data;
          },
        }),
      };
      textures.push(sprite);
      return sprite;
    },
  };
  return {
    textures,
    restore() {
      if (original === undefined) delete globalThis.document;
      else globalThis.document = original;
    },
  };
}
// A physical canvas transform may include camera roll, translation and HiDPI.
function smokeVisibilityFixture(hidden) {
  return {
    canvas: { width: 800, height: 600 },
    globalCompositeOperation: 'source-over',
    filter: 'none',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    getTransform: () => ({ a: 2, b: 0, c: 0, d: 2, e: hidden() ? 10000 : 0, f: 100 }),
  };
}
module.exports = { smokeCanvasFixture, smokeVisibilityFixture };
