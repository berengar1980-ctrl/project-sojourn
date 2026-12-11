'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(
  path.resolve(__dirname, '../../src/ui/space/detail-space-lighting.ts'),
  'utf8'
);
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
const api = {};
new Function('exports', compiled)(api);

const hull = { center: { x: 0, y: 0 }, width: 100, height: 40, angle: 0 };
const lights = api.shipDetailLights(hull, 'miner');
assert.equal(lights.length, 3);
const light = lights[1];
assert(api.detailLightContribution(light, { x: 100, y: 0 }) > 0.5);
assert.equal(api.detailLightContribution(light, { x: -100, y: 0 }), 0);
assert.equal(api.detailLightContribution(light, { x: 1000, y: 0 }), 0);
assert.equal(api.detailLightContribution(light, { x: 100, y: 200 }), 0);
const rotated = api.shipDetailLights({ ...hull, angle: Math.PI / 2 }, 'miner')[1];
assert(api.detailLightContribution(rotated, { x: 0, y: 100 }) > 0.5);
const ctx = {};
api.beginDetailLighting(ctx, lights);
assert(api.detailBodyBrightness(ctx, { x: 100, y: 0 }) > 0.6);
assert.equal(api.detailBodyBrightness(ctx, hull.center, 20, true), 0.18);
api.setDetailLightingPreferences(0.25, false);
api.beginDetailLighting(ctx, lights);
assert.equal(api.detailBodyBrightness(ctx, { x: 100, y: 0 }), 0.25);
api.endDetailLighting(ctx);
assert.equal(api.detailBodyBrightness(ctx, { x: 100, y: 0 }), 1);
console.log('PASS detail-space lighting geometry, falloff, preferences and scene scope');
