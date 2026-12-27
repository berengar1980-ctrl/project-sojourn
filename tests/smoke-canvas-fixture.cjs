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
module.exports = { smokeCanvasFixture };
