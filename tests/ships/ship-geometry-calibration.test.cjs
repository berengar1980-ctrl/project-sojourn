'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const geometry = load('src/core/ship-contact-geometry.ts');
const { shipContactMassProperties } = load('src/core/ship-contact-mass.ts');
const assetScale = load('src/core/ship-asset-scale.ts');
const { tractorHardpointWorldPosition } = load('src/systems/local-space/mining-chunk-service.ts');
const { getShipDefinition } = load('src/systems/ships/ship-registry.ts');

const definition = getShipDefinition('patrol-60m-player-03');
const points = definition.sprite.hardpoints;
assert.equal(assetScale.shipAssetMetersPerPixel(points, 60), 0.25);
assert.equal(assetScale.shipAssetCanvasLengthMeters(points, 60), 65);
const original = geometry.createShieldWorldGeometry(points, 60);
const enlarged = geometry.createShieldWorldGeometry(
  { ...points, shield: { ...points.shield, radiusX: 200, radiusY: 200 } },
  60
);
assert.notEqual(original.radiusX, enlarged.radiusX);
assert.deepEqual(
  geometry.shipPhysicalContactGeometry(60, original, false),
  geometry.shipPhysicalContactGeometry(60, enlarged, false)
);
assert.equal(
  shipContactMassProperties(60, original).mass,
  shipContactMassProperties(60, enlarged).mass
);
const moved = { ...points, collectionPoints: [{ id: 'intake', x: 150, y: 83 }] };
const state = { position: { x: 10, y: 20 }, headingRadians: 0 };
assert.deepEqual(tractorHardpointWorldPosition(state, moved, 60, 'intake'), { x: 15, y: 20 });
const legacy = points.tractorBeams[0];
assert.deepEqual(
  tractorHardpointWorldPosition(state, moved, 60, legacy.id),
  assetScale.shipAssetWorldPoint(points, legacy, 60, state)
);
const shifted = { ...points, pivot: { x: 120, y: 83 } };
const shiftedGeometry = geometry.createShieldWorldGeometry(shifted, 60);
assert.equal(shiftedGeometry.hull.centerOffset.x, 2.5);
assert.equal(shiftedGeometry.centerOffset.x, 2.5);
assert.equal(shiftedGeometry.hull.radiusX, original.hull.radiusX);
assert.equal(
  shipContactMassProperties(60, shiftedGeometry).mass,
  shipContactMassProperties(60, original).mass
);
const rotated = assetScale.shipAssetWorldPoint(moved, moved.collectionPoints[0], 60, {
  ...state,
  headingRadians: Math.PI / 2,
});
assert(Math.abs(rotated.x - 10) < 1e-9);
assert(Math.abs(rotated.y - 25) < 1e-9);
console.log('PASS independent hull, shield, mass, padded scale and collection point');
