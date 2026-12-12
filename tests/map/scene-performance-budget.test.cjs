'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const file = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const { createTimedMapReportCache } = loadStandaloneTypeScriptModule(
  root,
  'src/app/game-controller-star-map-report-cache.ts'
);
const read = createTimedMapReportCache(700);
const session = {};
const otherSession = {};
let builds = 0;
const build = () => ++builds;

assert.equal(read(session, 'sector:day1', build, 1000), 1);
assert.equal(read(session, 'sector:day1', build, 1050), 1);
assert.equal(read(session, 'sector:day1', build, 1699), 1);
assert.equal(read(session, 'sector:day1', build, 1700), 2);
assert.equal(read(session, 'sector:day2', build, 1710), 3);
assert.equal(read(otherSession, 'sector:day2', build, 1710), 4);
assert.equal(read(session, 'sector:day2', build, 1715), 3);
assert.equal(builds, 4);

const scene = file('src/app/game-controller-scene-tick.ts');
assert(scene.includes('LOCAL_MAP_MIN_FRAME_MS'));
assert(scene.includes('COMBAT_MAP_MIN_FRAME_MS'));
assert(scene.includes('shouldUpdate(lastCombatUpdate'));
assert(scene.includes('shouldUpdate(lastLocalUpdate'));
assert(/state\.localSpace!?\.tick\(deltaSeconds, Boolean\(engagement\)\)/.test(scene));
assert(scene.includes('state.salvageScene?.tick(deltaSeconds)'));
const models = file('src/app/game-controller-models.ts');
assert(models.includes('journey || nav.isTravelling ? null : forecastPlayerFuelRoute(context)'));
const map = file('src/app/game-controller-star-map.ts');
assert(map.includes('return readCargoReport(economy, key'));
assert(map.includes('readWorldEventReport(economy,'));
const operations = file('src/ui/operations/operations.css');
assert(operations.includes('body:has(.star-map-shell) .operations-launch'));
assert(operations.includes('body:has(.port-shell) .operations-launch'));
const renderer = file('src/ui/map/topdown-map-renderer.ts');
assert(renderer.includes('Math.min(2, Math.max(1, window.devicePixelRatio || 1))'));
assert(renderer.includes('resizeMapCanvasBackingStore(this.canvas, this.context'));
const { resizeMapCanvasBackingStore } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/map/map-canvas-backing-store.ts'
);
const fakeCanvas = { width: 0, height: 0 };
let bufferResets = 0;
const fakeContext = {
  setTransform: () => {
    bufferResets += 1;
  },
};
resizeMapCanvasBackingStore(fakeCanvas, fakeContext, 100, 90, 2);
resizeMapCanvasBackingStore(fakeCanvas, fakeContext, 100, 90, 2);
assert.equal(bufferResets, 1, 'unchanged canvas dimensions must not reallocate');
assert.deepEqual([fakeCanvas.width, fakeCanvas.height], [200, 180]);
resizeMapCanvasBackingStore(fakeCanvas, fakeContext, 120, 90, 2);
assert.equal(bufferResets, 2);
const salvage = file('src/app/game-controller-salvage.ts');
assert(salvage.includes('SALVAGE_PRESENTATION_INTERVAL_MS'));
assert(salvage.includes('npcSalvage.tick(deltaSeconds)'));
assert(salvage.includes('lastSalvagePresentation.set(context, now)'));
const salvageRenderer = file('src/ui/salvage/salvage-space-renderer.ts');
assert(salvageRenderer.includes('resizeMapCanvasBackingStore(this.canvas, this.context'));
assert(salvageRenderer.includes('this.lifecycle.destroy()'));
assert(salvageRenderer.includes('this.sharedCombatRenderer?.destroy()'));
assert(salvageRenderer.includes('image.onload = this.lifecycle.requestRedraw'));
assert(file('src/ui/salvage/salvage-space-panel.ts').includes('renderer.destroy()'));
assert(file('src/ui/local-space/local-space-panel.ts').includes('renderer.destroy()'));
assert(file('src/ui/salvage/salvage-scene-layers.ts').includes('fieldShipInView(this.camera'));
assert(
  file('src/ui/local-space/local-space-scene-layers.ts').includes('fieldShipInView(this.camera')
);
assert(file('src/ui/ships/ship-lighting-renderer.ts').includes('MAX_LIGHTING_RASTER_EDGE = 1024'));
assert(!file('src/app/game-controller-salvage-npc-runtime.ts').includes('service.getSnapshot()'));
const { FieldSceneRenderLifecycle } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/map/field-scene-render-lifecycle.ts'
);
let redraws = 0;
let callback;
globalThis.requestAnimationFrame = (next) => {
  callback = next;
  return 7;
};
globalThis.cancelAnimationFrame = () => {
  callback = undefined;
};
try {
  const lifecycle = new FieldSceneRenderLifecycle(() => redraws++);
  lifecycle.requestRedraw();
  const first = callback;
  lifecycle.requestRedraw();
  assert.equal(callback, first, 'multiple decoded sprites share one animation frame');
  callback();
  assert.equal(redraws, 1);
  lifecycle.requestRedraw();
  lifecycle.destroy();
  assert.equal(callback, undefined, 'unmount cancels queued rendering');
  lifecycle.requestRedraw();
  assert.equal(callback, undefined, 'destroyed scene cannot schedule new rendering');
} finally {
  delete globalThis.requestAnimationFrame;
  delete globalThis.cancelAnimationFrame;
}
const planner = file('src/systems/navigation/fuel-route-planner.ts');
assert(planner.includes('const legCache = new Map<string, RoutePlan>()'));
const fuelGuard = 'if (minimumFuel * FUEL_RESERVE > current.fuel + 1e-6) return null;';
const costlyRoute = 'const segment = routeLeg(current.at, next);';
assert(planner.includes('nextState(request, current, id, routeLeg, minimumDistance)'));
assert(planner.includes(fuelGuard));
assert(planner.indexOf(fuelGuard) < planner.indexOf(costlyRoute));
console.log('PASS map reporting cache, scene frame budgets, routed travel, operations visibility');

const { runSceneZoomTransition } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/scene-transition.ts'
);
const oldDocument = global.document;
const oldWindow = global.window;
const oldRaf = global.requestAnimationFrame;
const scheduled = [];
let swaps = 0;
const rootElement = { append() {} };
global.document = {
  createElement: () => ({ classList: { add() {} }, remove() {} }),
};
global.window = { setTimeout: (callback) => scheduled.push(callback) };
global.requestAnimationFrame = (callback) => callback();
try {
  runSceneZoomTransition(rootElement, () => swaps++);
  runSceneZoomTransition(rootElement, () => swaps++);
  assert.equal(scheduled.length, 2, 'duplicate pending transitions must be ignored');
  scheduled.shift()();
  scheduled.shift()();
  assert.equal(swaps, 1);
  runSceneZoomTransition(rootElement, () => swaps++);
  scheduled.shift()();
  scheduled.shift()();
  assert.equal(swaps, 2, 'subsequent transitions remain possible');
} finally {
  global.document = oldDocument;
  global.window = oldWindow;
  global.requestAnimationFrame = oldRaf;
}
