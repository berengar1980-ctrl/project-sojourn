'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const moduleExports = loadStandaloneTypeScriptModule(
  root,
  'src/ui/map/stellar-surface-textures.ts'
);
const {
  StellarSurfaceTextures,
  stellarSurfaceKey,
  stellarSurfaceBytes,
  SURFACE_WIDTH,
  SURFACE_HEIGHT,
  CLOUD_WIDTH,
  CLOUD_HEIGHT,
  SURFACE_CACHE_BYTES,
} = moduleExports;
const noop = () => {};

function backend() {
  let count = 0;
  let attached = null;
  let current = null;
  let strip = null;
  let complete = true;
  const live = new Set();
  const drawn = new Map();
  const gl = {
    TEXTURE_2D: 3553,
    TEXTURE0: 33984,
    TEXTURE1: 33985,
    FRAMEBUFFER: 36160,
    COLOR_ATTACHMENT0: 36064,
    FRAMEBUFFER_COMPLETE: 36053,
    createFramebuffer: () => ({}),
    createTexture: () => {
      const texture = { id: ++count };
      live.add(texture);
      return texture;
    },
    deleteTexture: (texture) => live.delete(texture),
    getUniformLocation: (_program, name) => name,
    activeTexture: noop,
    bindTexture: (_target, texture) => {
      current = texture;
    },
    texImage2D: (_target, _level, _internal, width, height) => {
      Object.assign(current, { width, height });
    },
    texParameteri: noop,
    bindFramebuffer: noop,
    framebufferTexture2D: (_target, _attachment, _textureTarget, texture) => {
      attached = texture;
    },
    checkFramebufferStatus: () => (complete ? 36053 : 0),
    useProgram: noop,
    viewport: noop,
    scissor: (x, y, width, height) => {
      strip = { x, y, width, height };
    },
    uniform1f: noop,
    drawArrays: () => {
      const previous = drawn.get(attached) ?? [];
      previous.push(strip);
      drawn.set(attached, previous);
    },
    deleteFramebuffer: noop,
    deleteProgram: noop,
  };
  return { gl, live, drawn, fail: () => (complete = false) };
}

const request = { id: 'verdant', kind: 1, seed: 0.317 };
assert.equal(stellarSurfaceKey(request), stellarSurfaceKey({ ...request, yaw: 2, zoom: 10 }));
assert.notEqual(stellarSurfaceKey(request), stellarSurfaceKey({ ...request, kind: 2 }));
assert.equal(stellarSurfaceBytes(1), (1024 * 512 + 512 * 256) * 4);
assert.equal(stellarSurfaceBytes(6), 1024 * 512 * 4);

const fake = backend();
const textures = new StellarSurfaceTextures(fake.gl, {});
assert.equal(textures.readyCount, 0);
assert.equal(textures.has(request), false);

function finish(cache, item) {
  let steps = 0;
  while (cache.needsWork([item])) {
    cache.step([item]);
    assert.ok(++steps < 200, 'a texture must finish in finite slices');
  }
  return steps;
}

const steps = finish(textures, request);
assert.equal(steps, SURFACE_HEIGHT / 16 + CLOUD_HEIGHT / 16);
assert.ok(textures.has(request));
assert.equal(textures.bytes, stellarSurfaceBytes(1));
assert.equal(textures.readyCount, 1);
assert.equal(fake.drawn.size, 2);
for (const [texture, strips] of fake.drawn) {
  assert.ok(texture.width === SURFACE_WIDTH || texture.width === CLOUD_WIDTH);
  let y = 0;
  for (const strip of strips) {
    assert.equal(strip.x, 0);
    assert.equal(strip.y, y);
    assert.equal(strip.width, texture.width);
    y += strip.height;
  }
  assert.equal(y, texture.height, 'every row must be baked once');
}
assert.ok(textures.bind({ ...request, yaw: 2, zoom: 10 }));
assert.equal(textures.step([request]), false, 'camera changes cannot invalidate material maps');

for (let index = 0; index < 33; index += 1) {
  finish(textures, { id: 'planet-' + index, kind: 1, seed: index / 34 });
  assert.ok(textures.bytes <= SURFACE_CACHE_BYTES);
}
assert.equal(textures.has(request), false, 'LRU texture budget must evict the oldest body');
assert.equal(textures.readyCount, 32);
textures.destroy();
assert.equal(textures.bytes, 0);
assert.equal(fake.live.size, 0, 'all GPU textures must be released');

const broken = backend();
const fallback = new StellarSurfaceTextures(broken.gl, {});
broken.fail();
assert.equal(fallback.step([request]), false);
assert.equal(fallback.has(request), false);
assert.equal(fallback.needsWork([request]), false, 'incomplete framebuffer cannot spin forever');
fallback.destroy();
assert.equal(broken.live.size, 0);
console.log('PASS fixed spherical texture coverage, cache identity, memory and cleanup');
