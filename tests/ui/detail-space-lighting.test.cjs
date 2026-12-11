'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const api = loadStandaloneTypeScriptModule(root, 'src/ui/space/detail-space-lighting.ts');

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
const ownReflections = api.detailHeadlightReflections(ctx, hull, { x: -50, y: -20 });
assert.equal(ownReflections.length, 3);
assert(Math.abs(ownReflections[1].x - 0.86) < 0.0001);
assert(Math.abs(ownReflections[1].y - 0.5) < 0.0001);
assert.deepEqual(
  api.detailHeadlightReflections(ctx, { ...hull, center: { x: 90, y: 0 } }, { x: -50, y: -20 }),
  []
);
api.setDetailLightingPreferences(0.25, false);
api.beginDetailLighting(ctx, lights);
assert.equal(api.detailBodyBrightness(ctx, { x: 100, y: 0 }), 0.25);
assert.deepEqual(api.detailHeadlightReflections(ctx, hull, { x: -50, y: -20 }), []);
api.endDetailLighting(ctx);
assert.equal(api.detailBodyBrightness(ctx, { x: 100, y: 0 }), 1);
console.log('PASS detail-space lighting geometry, falloff, preferences and scene scope');
