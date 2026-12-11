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
const ctx = { filter: 'none' };
assert.equal(api.detailLightingPreferences().enabled, false);
api.beginDetailLighting(ctx, () => {
  throw new Error('classic mode must not collect light sources');
});
assert.equal(api.detailLightingActive(ctx), false);
assert.equal(api.detailBodyBrightness(ctx, hull.center), 1);
api.applyDetailBodyLighting(ctx, hull.center);
api.applyDetailAmbient(ctx);
api.drawDetailDarkness(ctx, 800, 600);
api.drawDetailHullLamps(ctx, hull);
api.drawDetailSurfaceLight(ctx, hull.center, 20);
assert.equal(ctx.filter, 'none');

api.setDetailLightingPreferences(0.18, true, true);
api.beginDetailLighting(ctx, lights);
assert.equal(api.detailLightingActive(ctx), true);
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
api.setDetailLightingPreferences(0.25, false, false);
assert.equal(api.detailLightingActive(ctx), false);
assert.equal(api.detailBodyBrightness(ctx, hull.center), 1);
assert.deepEqual(api.detailHeadlightReflections(ctx, hull, { x: -50, y: -20 }), []);
api.setDetailLightingPreferences(0.25, false, true);
api.beginDetailLighting(ctx, lights);
assert.deepEqual(api.detailLightingPreferences(), {
  enabled: true,
  ambient: 0.25,
  headlights: false,
});
assert.equal(api.detailBodyBrightness(ctx, hull.center), 0.25);
api.endDetailLighting(ctx);
assert.equal(api.detailBodyBrightness(ctx, { x: 100, y: 0 }), 1);
console.log('PASS detail-space lighting geometry, falloff, preferences and scene scope');

const calibrated = api.shipDetailLights(hull, 'miner', {
  sourceWidth: 200,
  sourceHeight: 100,
  pivot: { x: 100, y: 50 },
  headlights: [
    {
      id: 'test',
      x: 160,
      y: 50,
      width: 4,
      angleDegrees: 90,
      arcDegrees: 40,
      range: 3,
      intensity: 0.8,
      color: '#ffffff',
      softness: 0.9,
      spill: 0.6,
    },
  ],
});
assert.equal(calibrated.length, 1);
assert.deepEqual(calibrated[0].origin, { x: 30, y: 0 });
assert.equal(calibrated[0].angle, Math.PI / 2);
assert.equal(calibrated[0].range, 300);
assert(api.detailLightContribution(calibrated[0], { x: 30, y: 50 }) > 0.5);
assert.equal(api.detailLightContribution(calibrated[0], { x: 30, y: 300 }), 0);
assert.deepEqual(api.shipDetailLights(hull, 'miner', { headlights: [] }), []);

const { beamLightFalloff } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/space/soft-light-beam.ts'
);
const profile = { halfAngle: 0.5, softness: 0.85 };
assert(beamLightFalloff(0.2, 0, profile) > beamLightFalloff(0.6, 0, profile));
assert(beamLightFalloff(0.3, 0.1, profile) > beamLightFalloff(0.3, 0.4, profile));
assert(beamLightFalloff(0.3, 0.49, profile) < 0.01);
assert(beamLightFalloff(0.99, 0, profile) < 0.01);
assert.equal(beamLightFalloff(1, 0, profile), 0);
assert.equal(beamLightFalloff(0.3, 0.5, profile), 0);
