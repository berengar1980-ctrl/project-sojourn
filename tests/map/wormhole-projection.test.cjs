'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { wormholeSection, drawWormholeProjection } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/map/wormhole-projection.ts'
);

const flat = { yaw: 0, tilt: 0 };
const tilted = { yaw: 0, tilt: Math.PI / 3 };
const mouth = wormholeSection(20, 0, tilted);
const end = wormholeSection(20, 1, tilted);
assert.equal(mouth.x, 0);
assert.equal(mouth.y, 0);
assert.equal(mouth.radius, 20 * 0.69);
assert(end.y > 20 * 1.8, 'the tunnel extends behind the gate in the tilted projection');
assert(end.radius < mouth.radius * 0.2, 'tapers into a narrow throat');
assert(wormholeSection(20, 1, flat).y < 3, 'top-down view looks into the tunnel');
assert.notEqual(wormholeSection(20, 1, { ...tilted, yaw: Math.PI / 2 }).x, end.x);

function render(orientation, time) {
  const calls = [];
  const ctx = new Proxy(
    {},
    {
      get(_target, key) {
        if (key === 'createRadialGradient') return () => ({ addColorStop() {} });
        return (...args) => calls.push([key, ...args]);
      },
    }
  );
  drawWormholeProjection(ctx, { x: 100, y: 120 }, 20, time, orientation);
  const saves = calls.filter(([key]) => key === 'save');
  const restores = calls.filter(([key]) => key === 'restore');
  assert.equal(saves.length, restores.length, 'canvas transforms and styles are restored');
  assert.deepEqual(
    calls.find(([key]) => key === 'translate'),
    ['translate', 100, 120]
  );
  assert(calls.filter(([key]) => key === 'ellipse').length > 15);
  for (const call of calls) {
    assert(call.slice(1).every(Number.isFinite), 'projection contains finite geometry');
  }
  return calls;
}
const a = render(flat, 0);
const b = render(flat, 1);
const c = render(tilted, 0);
assert.notDeepEqual(a, b, 'pulse and filament movement is time dependent');
assert.notDeepEqual(a, c, 'same effect uses the projected camera orientation');
// The production station draw entry point is used in both physical and 3D map modes.
const { drawStarMapStation } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/map/stellar-scene-bodies.ts',
  { 'src/ui/map/map-visual-scale.ts': {} }
);
const hits = [];
const context = new Proxy(
  {},
  {
    get(_target, key) {
      if (key === 'createRadialGradient') return () => ({ addColorStop() {} });
      return () => hits.push(key);
    },
  }
);
const station = { draw: () => hits.push('hardware') };
const stellar = {
  drawStation: () => {
    hits.push('hardware3d');
    return true;
  },
};
const options = {
  id: 'tutorial-wormhole',
  type: 'wormhole-generator',
  point: { x: 10, y: 20 },
  radius: 20,
  light: { x: 0, y: 0 },
};
drawStarMapStation(context, station, null, options, undefined);
assert(hits.includes('ellipse'));
assert.equal(hits.at(-1), 'hardware', 'draw the aperture and tunnel behind the metal station');
hits.length = 0;
drawStarMapStation(context, station, stellar, options, tilted);
assert(hits.includes('ellipse'));
assert.equal(hits.at(-1), 'hardware3d', 'same effect runs before the cached 3D station');
hits.length = 0;
drawStarMapStation(context, station, stellar, { ...options, type: 'trade' }, tilted);
assert.deepEqual(hits, ['hardware3d'], 'ordinary stations do not acquire a wormhole');
console.log(
  'PASS wormhole: projected depth, taper, animation, canvas state and station integration'
);
