'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../../src/ui/map/map-camera.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const sandbox = { exports: {} };
vm.runInNewContext(compiled, sandbox);
const { MapCamera, STANDARD_MAP_MAX_ZOOM, STELLAR_MAP_MAX_ZOOM } = sandbox.exports;

const width = 1280;
const height = 800;
const camera = new MapCamera(6200, 5200);
camera.fit(width, height);

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
}

function closePoint(actual, expected) {
  close(actual.x, expected.x);
  close(actual.y, expected.y);
}

const world = { x: 2150, y: 4600 };
const flat = camera.worldToScreen(world, width, height);
const center = camera.getCenter();
close(flat.x, (world.x - center.x) * camera.getZoom() + width / 2);
close(flat.y, (world.y - center.y) * camera.getZoom() + height / 2);

for (const yaw of [0, 0.6, -2.2, Math.PI]) {
  for (const tilt of [0, 0.4, Math.PI / 3]) {
    camera.setOrientation(yaw, tilt);
    const screen = camera.worldToScreen(world, width, height);
    closePoint(camera.screenToWorld(screen, width, height), world);
    const next = camera.worldToScreen({ x: world.x + 1, y: world.y }, width, height);
    const heading = camera.screenHeading(0);
    close(Math.sin(heading), Math.sin(Math.atan2(next.y - screen.y, next.x - screen.x)));
    close(Math.cos(heading), Math.cos(Math.atan2(next.y - screen.y, next.x - screen.x)));
  }
}

camera.setOrientation(0.7, 0.9);
const anchor = { x: 310, y: 280 };
const beforeZoom = camera.screenToWorld(anchor, width, height);
camera.zoomAt(2, anchor, width, height);
closePoint(camera.screenToWorld(anchor, width, height), beforeZoom);

const beforePan = camera.worldToScreen(world, width, height);
camera.pan(34, -22);
const afterPan = camera.worldToScreen(world, width, height);
closePoint(afterPan, { x: beforePan.x + 34, y: beforePan.y - 22 });

camera.setOrientation(0, 4);
close(camera.getOrientation().tilt, Math.PI / 3);
camera.setOrientation(0, 0);
camera.fit(width, height);
closePoint(camera.worldToScreen(world, width, height), flat);
camera.setCloseZoomEnabled(true);
camera.focus(world);
close(camera.getRelativeZoom(), STELLAR_MAP_MAX_ZOOM);
closePoint(camera.worldToScreen(world, width, height), { x: width / 2, y: height / 2 });
camera.updateViewport(width, height);
close(camera.getRelativeZoom(), STELLAR_MAP_MAX_ZOOM);
camera.setCloseZoomEnabled(false);
close(camera.getRelativeZoom(), STANDARD_MAP_MAX_ZOOM);
closePoint(camera.getCenter(), world);

console.log('PASS shared star-map camera projection, zoom, focus and round-trip input');
