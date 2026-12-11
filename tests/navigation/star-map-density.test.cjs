'use strict';

const { readModuleSource } = require('../module-source.cjs');

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const { narrowsSector } = loadStandaloneTypeScriptModule(root, 'src/data/maps/narrows-sector.ts');

const count = (kind) => narrowsSector.locations.filter((location) => location.kind === kind).length;

assert.equal(count('planet'), 20, 'The Narrows should match Voidbound-scale planetary density');
assert.equal(count('moon'), 8, 'The Narrows should have eight moons like the Voidbound system');
assert.equal(
  count('asteroid-field'),
  8,
  'The Narrows should have eight asteroid fields like the Voidbound system'
);
const { isLogisticsDepotId } = loadStandaloneTypeScriptModule(root, 'src/core/logistics-depot.ts');
const depots = narrowsSector.locations.filter((location) => isLogisticsDepotId(location.id));
assert.equal(depots.length, 3, 'three additional logistics depots');
assert.equal(count('station'), 18, '15 regular stations plus three logistics depots');
assert.equal(
  narrowsSector.locations.filter(
    (location) => location.kind === 'station' && !isLogisticsDepotId(location.id)
  ).length,
  15,
  'The Narrows should retain its original station/shipyard density'
);
assert(
  narrowsSector.locations.filter((location) => location.kind === 'planet' && location.showOrbit)
    .length >= 10,
  'enough planetary orbits must remain visible to give the system spatial structure'
);

const xs = narrowsSector.locations.map((location) => location.position.x);
const ys = narrowsSector.locations.map((location) => location.position.y);
const aspect = (Math.max(...xs) - Math.min(...xs)) / (Math.max(...ys) - Math.min(...ys));
assert(
  aspect > 1.5,
  'top-down system layout should use a wide organic footprint instead of a tall compact cluster'
);

const cameraSource = fs.readFileSync(path.join(root, 'src/ui/map/map-camera.ts'), 'utf8');
const scaleSource = fs.readFileSync(path.join(root, 'src/ui/map/map-visual-scale.ts'), 'utf8');
const shipSource = fs.readFileSync(path.join(root, 'src/ui/map/player-ship-renderer.ts'), 'utf8');
const rendererSource = readModuleSource(root, 'src/ui/map/topdown-map-renderer.ts');

assert(
  cameraSource.includes('MIN_RELATIVE_ZOOM = 1') &&
    cameraSource.includes('updateViewport') &&
    rendererSource.includes('this.camera.updateViewport') &&
    rendererSource.includes('starMapContentBounds(this.model)'),
  'fully zoomed-out view must stay locked to the fitted system after viewport changes'
);
const { MapCamera } = loadStandaloneTypeScriptModule(root, 'src/ui/map/map-camera.ts');
const { starMapContentBounds } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/map/star-map-scene-guides.ts'
);
const bounds = starMapContentBounds(narrowsSector);
const fitted = new MapCamera(narrowsSector.width, narrowsSector.height);
fitted.fit(1280, 800, bounds);
for (const [viewWidth, viewHeight] of [
  [1600, 900],
  [960, 720],
  [1280, 800],
]) {
  fitted.updateViewport(viewWidth, viewHeight, bounds);
  const reference = new MapCamera(narrowsSector.width, narrowsSector.height);
  reference.fit(viewWidth, viewHeight, bounds);
  assert.equal(fitted.getRelativeZoom(), 1);
  assert.equal(fitted.getZoom(), reference.getZoom());
  assert.deepEqual(fitted.getCenter(), reference.getCenter());
  for (const location of narrowsSector.locations) {
    assert.deepEqual(
      fitted.worldToScreen(location.position, viewWidth, viewHeight),
      reference.worldToScreen(location.position, viewWidth, viewHeight)
    );
  }
}
assert(
  scaleSource.includes('Math.pow(overview, 0.45)') &&
    scaleSource.includes('closeZoomMultiplier(relativeZoom)') &&
    shipSource.includes('starMapShipCanvasWidth('),
  'strategic ship scale must remain much smaller than planets at close zoom'
);
assert(
  rendererSource.includes('drawLocationLabel') && rendererSource.includes('roundRect'),
  'dense system labels must remain readable against the physical map'
);

console.log('PASS Voidbound-scale star-map density, framing and zoom proportions');
