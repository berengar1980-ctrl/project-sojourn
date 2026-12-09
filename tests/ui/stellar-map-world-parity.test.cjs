'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.resolve(__dirname, '../..');
function transpile(file) {
  return ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
}

// Load the real world definitions, not a second list of demo bodies.
require.extensions['.ts'] = (module, filename) => module._compile(transpile(filename), filename);
const { narrowsSector } = require('../../src/data/maps/narrows-sector.ts');
const {
  MapCamera,
  STANDARD_MAP_MAX_ZOOM,
  STELLAR_MAP_MAX_ZOOM,
} = require('../../src/ui/map/map-camera.ts');
const scale = require('../../src/ui/map/map-visual-scale.ts');
const sceneBodies = require('../../src/ui/map/stellar-scene-bodies.ts');
const { projectPlanetRing } = require('../../src/ui/map/planet-ring-renderer.ts');
const { drawLogisticsDepotMarker } = require('../../src/ui/map/logistics-depot-marker.ts');

const noop = () => {};
const calls = [];
const dependencies = {
  '../../core/logistics-depot': { isLogisticsDepotId: () => false },
  '../../core/performance-diagnostics': { measurePerformance: (_name, run) => run() },
  './map-visual-scale': scale,
  './stellar-scene-bodies': sceneBodies,
  './stellar-depth-queue': require('../../src/ui/map/stellar-depth-queue.ts'),
  './star-map-background': require('../../src/ui/map/star-map-background.ts'),
  './star-map-danger-regions': {
    drawStarMapDangerRegions: (_ctx, _camera, regions, bands, visible) => {
      calls.push({ type: 'fog', regions, bands, visible });
    },
  },
  './star-map-safe-destination-rings': { drawSafeDestinationRings: noop },
  './sector-event-marker': { drawSectorEventMarker: noop },
  './cargo-market-marker': { drawCargoMarketMarker: noop },
};
const sandbox = {
  exports: {},
  require: (specifier) => dependencies[specifier] ?? {},
  performance: { now: () => 1000 },
};
vm.runInNewContext(transpile(path.join(root, 'src/ui/map/topdown-map-renderer.ts')), sandbox);
const { StarMapRenderer } = sandbox.exports;

const locations = narrowsSector.locations.filter(
  (location) => location.kind === 'planet' || location.kind === 'moon'
);
assert.ok(locations.length >= 28);
assert.equal(new Set(locations.map((location) => location.id)).size, locations.length);
const worldBefore = JSON.stringify(narrowsSector);

const width = 1280;
const height = 800;
const camera = new MapCamera(narrowsSector.width, narrowsSector.height);
camera.fit(width, height);

function render(mode, yaw, tilt) {
  calls.length = 0;
  camera.setPerspectiveEnabled(mode === 'stellar-3d');
  camera.setOrientation(yaw, tilt);
  const renderer = Object.create(StarMapRenderer.prototype);
  const bodies = [];
  Object.assign(renderer, {
    canvas: { getBoundingClientRect: () => ({ width, height }) },
    context: { clearRect: noop },
    camera,
    displayMode: mode,
    model: {
      ...narrowsSector,
      locations,
      worldId: narrowsSector.id,
      playerShip: { position: narrowsSector.star.position },
    },
    backgroundRenderer: { draw: (view) => calls.push({ type: 'background', view }) },
    navRenderer: {
      drawBackground: noop,
      drawLocation: (location, point, radius) => {
        bodies.push({ id: location.id, center: point, radius, biome: location.planetBiome });
      },
    },
    dangerBands: { green: true, yellow: false, red: true },
    dangerOverlayVisible: true,
    labelsVisible: false,
    cargoOverlay: new Map(),
    orbitalProjection: { angles: () => new Map(), playerPoint: () => ({ x: 0, y: 0 }) },
    npcShips: { drawPursuitLine: noop, draw: () => [] },
    planetRings: { drawBack: noop, drawFront: noop },
    spaceBodies: {
      drawPlanet: (body) =>
        bodies.push({
          id: body.id,
          center: { x: body.x, y: body.y },
          radius: body.radius,
          biome: body.biome,
        }),
    },
    stellar:
      mode === 'stellar-3d'
        ? {
            markLocation: noop,
            countVisibleShips: noop,
            drawBackground: () => false,
            draw: (bodyContext, body) => {
              assert.equal(bodyContext, renderer.context);
              bodies.push(body);
              return true;
            },
          }
        : null,
    drawStar: noop,
    drawOrbits: noop,
    drawRoute: noop,
    drawPlayerShip: noop,
  });
  renderer.drawFrame();
  assertBodyParity(renderer, bodies, mode);
  assertOverlayParity(mode, yaw, tilt);
  return bodies;
}

function assertBodyParity(renderer, bodies, mode) {
  const visible = locations.filter((location) => {
    const center = camera.worldToScreen(location.position, width, height);
    const radius =
      scale.mapLocationVisualRadius(location, camera.getRelativeZoom()) *
      camera.perspectiveScale(location.position);
    return (
      mode !== 'stellar-3d' ||
      sceneBodies.stellarLocationVisible(center, radius, location.name, width, height)
    );
  });
  assert.equal(bodies.length, visible.length);
  if (mode === 'stellar-3d') {
    visible.sort((a, b) => camera.depthAt(a.position) - camera.depthAt(b.position));
  }
  assert.equal(renderer.hitAreas.length, locations.length);
  for (const [index, body] of bodies.entries()) {
    const location = visible[index];
    assert.equal(body.id, location.id);
    assert.equal(body.biome, location.planetBiome);
    assert.equal(
      body.radius,
      scale.mapLocationVisualRadius(location, camera.getRelativeZoom()) *
        camera.perspectiveScale(location.position)
    );
    const expected = camera.worldToScreen(location.position, width, height);
    assert.equal(body.center.x, expected.x);
    assert.equal(body.center.y, expected.y);
    const hit = renderer.hitAreas.find((entry) => entry.id === body.id);
    assert.equal(hit.x, body.center.x);
    assert.equal(hit.y, body.center.y);
  }
  for (const location of locations) {
    const hit = renderer.hitAreas.find((entry) => entry.id === location.id);
    const expected = camera.worldToScreen(location.position, width, height);
    assert.equal(hit.x, expected.x);
    assert.equal(hit.y, expected.y);
  }
}

function assertOverlayParity(mode, yaw, tilt) {
  const fog = calls.find((call) => call.type === 'fog');
  assert.equal(fog.regions, narrowsSector.regions);
  assert.equal(fog.bands.yellow, false);
  assert.equal(fog.visible, true);
  assert.equal(
    calls.some((call) => call.type === 'background'),
    mode !== 'nav'
  );
  const background = calls.find((call) => call.type === 'background');
  if (mode === 'stellar-3d') {
    assert.equal(background.view.orientation.yaw, yaw);
    assert.equal(background.view.orientation.tilt, tilt);
  } else if (background) {
    assert.equal(background.view.orientation, undefined);
  }
}

const flat = render('physical', 0, 0);
render('nav', 0, 0);
const stellar = render('stellar-3d', 0, 0);
for (const body of stellar) {
  const previous = flat.find((entry) => entry.id === body.id);
  assert.equal(body.center.x, previous.center.x);
  assert.equal(body.center.y, previous.center.y);
  assert.equal(body.radius, previous.radius);
}
render('stellar-3d', Math.PI / 3, Math.PI / 4);
camera.zoomAt(3, { x: width / 2, y: height / 2 }, width, height);
render('stellar-3d', -0.8, Math.PI / 3);
camera.setCloseZoomEnabled(true);
camera.focus(narrowsSector.star.position);
render('stellar-3d', 0.6, 0.4);
const closeMultiplier = STELLAR_MAP_MAX_ZOOM / STANDARD_MAP_MAX_ZOOM;
for (const location of locations) {
  const overviewRadius = scale.mapLocationVisualRadius(location, STANDARD_MAP_MAX_ZOOM);
  const closeRadius = scale.mapLocationVisualRadius(location, STELLAR_MAP_MAX_ZOOM);
  assert.ok(Math.abs(closeRadius / overviewRadius - closeMultiplier) < 1e-8);
}
assert.equal(JSON.stringify(narrowsSector), worldBefore);

// Rotation must preserve the true radius of a ring, including its depth component.
for (const yaw of [0, 0.6, -2.2, Math.PI]) {
  for (const tilt of [0, 0.4, Math.PI / 3]) {
    const orientation = { yaw, tilt };
    for (const ratio of [0.33, 0.38]) {
      for (let index = 0; index < 36; index += 1) {
        const angle = (index * Math.PI) / 18;
        const point = projectPlanetRing(angle, 60, ratio, orientation);
        assert.ok(Math.abs(Math.hypot(point.x, point.y, point.depth) - 60) < 1e-8);
      }
    }
  }
}

const front = projectPlanetRing(Math.PI / 2, 60, 0.33, { yaw: 0, tilt: 0 });
const back = projectPlanetRing((3 * Math.PI) / 2, 60, 0.33, { yaw: 0, tilt: 0 });
assert.ok(front.depth > 0 && back.depth < 0);
assert.ok(Math.abs(front.depth + back.depth) < 1e-8);

// The existing depot marker must draw projected faces and keep its centre unchanged.
const depotCalls = [];
const depotContext = {
  save: noop,
  restore: noop,
  beginPath: noop,
  closePath: noop,
  fill: noop,
  stroke: noop,
  translate: (x, y) => depotCalls.push(['center', x, y]),
  moveTo: (x, y) => depotCalls.push(['move', x, y]),
  lineTo: (x, y) => depotCalls.push(['line', x, y]),
};
drawLogisticsDepotMarker(depotContext, { x: 120, y: 80 }, 30, false, {
  yaw: 0.8,
  tilt: 0.6,
});
assert.deepEqual(depotCalls[0], ['center', 120, 80]);
assert.ok(depotCalls.length > 20);
assert.ok(depotCalls.every(([, x, y]) => Number.isFinite(x) && Number.isFinite(y)));

console.log(
  `PASS all ${locations.length} Narrows celestial bodies, picking and shared nebula paths`
);
