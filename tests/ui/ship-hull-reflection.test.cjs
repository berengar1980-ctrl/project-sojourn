'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { HullReflectionAfterglow, hardpointHullReflection } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/ships/ship-hull-reflection.ts'
);
const { ShipEngineEffectsRenderer } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/ships/ship-engine-effects-renderer.ts'
);
const { ShipManeuverEffectsRenderer } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/ships/ship-maneuver-effects-renderer.ts'
);
const point = { id: 'engine', x: 20, y: 30, width: 15 };
const source = {
  sourceWidth: 200,
  sourceHeight: 100,
  pivot: { x: 100, y: 50 },
  engines: [point],
  maneuverThrusters: [{ ...point, id: 'rcs', forceX: 0, forceY: 1, layer: 'above' }],
};
const normalized = hardpointHullReflection(source, point, 0.2, 0.8);
assert.equal(normalized.x, 0.1);
assert.equal(normalized.y, 0.3);
const engine = new ShipEngineEffectsRenderer();
assert.deepEqual(engine.hullReflections(source, 0, 0), []);
const full = engine.hullReflections(source, 1, 0)[0];
const weak = engine.hullReflections(source, 0.3, 0)[0];
assert(full.reach > weak.reach);
assert(full.strength > weak.strength);
assert.notEqual(full.reach, engine.hullReflections(source, 1, 0.1)[0].reach);
assert(engine.hullReflections(source, 1, 0, true)[0].reach > full.reach);
const rcs = new ShipManeuverEffectsRenderer();
const demand = {
  angularThrust: 0,
  turnRateRadiansPerSecond: 0,
  lateralThrust: 1,
  longitudinalThrust: 0,
};
assert.equal(rcs.hullReflections(source, demand, 0)[0].id, 'rcs');
assert.deepEqual(rcs.hullReflections(source, { ...demand, lateralThrust: 0 }, 0), []);
const fade = new HullReflectionAfterglow();
fade.update([normalized], 0);
const first = fade.update([], 0.025)[0];
assert(first.strength > 0 && first.strength < normalized.strength);
assert(fade.update([], 0.06)[0].strength < first.strength);
assert.deepEqual(fade.update([], 1), []);
console.log('PASS hull reflections use live thruster commands, asset geometry and soft afterglow');
