'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const { readModuleSource } = require('../module-source.cjs');

const root = path.resolve(__dirname, '../..');
const fog = loadStandaloneTypeScriptModule(root, 'src/ui/map/star-map-danger-fog-field.ts');
const { narrowsSector } = loadStandaloneTypeScriptModule(root, 'src/data/maps/narrows-sector.ts');
const locationFog = loadStandaloneTypeScriptModule(root, 'src/ui/map/star-map-location-fog.ts');
const visualScale = loadStandaloneTypeScriptModule(root, 'src/ui/map/map-visual-scale.ts');
const center = { x: 520, y: 440 };
const green = {
  id: 'civilian-cloud',
  name: 'Civilian Cloud',
  center,
  radius: 350,
  dangerLevel: 1,
  lobes: [{ center, radiusX: 330, radiusY: 280 }],
};
const yellow = {
  id: 'trade-lane',
  name: 'Trade Lane',
  center: { x: 850, y: 440 },
  radius: 260,
  dangerLevel: 2,
  corridors: [{ from: { x: 520, y: 440 }, to: { x: 1200, y: 440 }, width: 180 }],
};
const red = {
  id: 'pirate-gap',
  name: 'Pirate Gap',
  center,
  radius: 120,
  dangerLevel: 3,
  lobes: [{ center, radiusX: 185, radiusY: 180 }],
};

// The atlas can skip pixels outside conservative fog bounds without changing a single color.
const bands = [green, yellow, red];
const bounds = fog.potentialDangerFogBounds(bands);
assert.equal(bounds.length, bands.length);
let excluded = 0;
for (let y = -900; y <= 1800; y += 120) {
  for (let x = -900; x <= 2100; x += 120) {
    const inside = bounds.some(([minX, minY, maxX, maxY]) => {
      return x >= minX && x <= maxX && y >= minY && y <= maxY;
    });
    const eligible = bands.filter((_, index) => {
      const [minX, minY, maxX, maxY] = bounds[index];
      return x >= minX && x <= maxX && y >= minY && y <= maxY;
    });
    assert.deepEqual(
      fog.sampleDangerFog(eligible, { x, y }),
      fog.sampleDangerFog(bands, { x, y }),
      'region pruning must preserve every fog color'
    );
    if (!inside) {
      assert.deepEqual(fog.sampleDangerFog(bands, { x, y }), { green: 0, yellow: 0, red: 0 });
      excluded += 1;
    }
  }
}
assert(excluded > 10, 'outside-cloud samples can be skipped safely');

const empty = fog.sampleDangerFog([], center);
assert.deepEqual(empty, { green: 0, yellow: 0, red: 0 });

const greenCenter = fog.sampleDangerFog([green], center).green;
const greenOutside = fog.sampleDangerFog([green], { x: 1450, y: 440 }).green;
assert(greenCenter > 0.55, 'civilian zone cores should retain visible green fog');
assert(greenOutside < 0.005, 'mist must fade away outside its real sector geography');

const yellowCenter = fog.sampleDangerFog([yellow], { x: 890, y: 440 }).yellow;
assert(yellowCenter > 0.55, 'trade corridors should form continuous yellow nebulae');
const gap = fog.sampleDangerFog([green, yellow, red], center);
const withoutGap = fog.sampleDangerFog([green, yellow], center);
assert(gap.red > 0.3, 'pirate gap must remain represented in the fog model');
assert(
  gap.green < withoutGap.green && gap.yellow < withoutGap.yellow,
  'red hotspots must carve green and yellow, not overpaint a darker red disc'
);

let previous = 0;
let largestStep = 0;
let colored = 0;
for (let x = 25; x <= 1450; x += 12) {
  const sample = fog.sampleDangerFog([green], { x, y: 440 }).green;
  if (sample > 0.05 && sample < 0.95) colored += 1;
  if (x > 25) largestStep = Math.max(largestStep, Math.abs(sample - previous));
  previous = sample;
}
assert(colored > 12, 'danger cloud must have a broad feathered edge rather than a sharp circle');
assert(largestStep < 0.3, 'danger cloud must not change abruptly between adjacent map pixels');

// Every permanent location must fit its declared band across the full overview symbol.
const anchors = locationFog.createLocationFogAnchors(narrowsSector.locations);
assert.equal(anchors.length, narrowsSector.locations.length);
for (const location of narrowsSector.locations) {
  const band = location.dangerLevel <= 1 ? 'green' : location.dangerLevel === 2 ? 'yellow' : 'red';
  const radius = Math.max(location.radius, visualScale.mapLocationVisualRadius(location, 1) / 0.17);
  for (let index = 0; index <= 16; index++) {
    const angle = (index * Math.PI) / 8;
    const distance = index === 16 ? 0 : radius + 12;
    const point = {
      x: location.position.x + Math.cos(angle) * distance,
      y: location.position.y + Math.sin(angle) * distance,
    };
    const base = fog.sampleDangerFog(narrowsSector.regions, point);
    const corrected = locationFog.applyLocationFog(base, point, anchors);
    assert(corrected[band] >= 0.75, location.id + ' must be fully in its declared band');
    for (const [other, weight] of Object.entries(corrected)) {
      if (other !== band) assert(weight < 0.01, location.id + ' must not be masked by ' + other);
    }
  }
}
const remote = { x: -1000, y: -1000 };
const remoteBase = fog.sampleDangerFog(narrowsSector.regions, remote);
assert.deepEqual(locationFog.applyLocationFog(remoteBase, remote, anchors), remoteBase);

const renderer = readModuleSource(root, 'src/ui/map/star-map-danger-regions.ts');
assert(
  renderer.includes('ctx.fillRect(0, 0, width, height)'),
  'red ambient field must cover the full current viewport without square world edges'
);
const ambientStops = [
  ...renderer.matchAll(/ambient\.addColorStop\([^\n]*rgba\(\d+,\s*\d+,\s*\d+,\s*(0\.\d+)\)/g),
].map((match) => Number(match[1]));
assert.equal(
  ambientStops.length,
  3,
  'full-viewport red ambience needs three smooth gradient stops'
);
assert(
  ambientStops.every((alpha) => alpha >= 0.19 && alpha <= 0.27),
  'red danger must remain clearly perceptible without an opaque full-screen mask'
);
assert(
  renderer.includes('originX = -paddingX') && renderer.includes('originY = -paddingY'),
  'colored cloud atlas must extend past world boundaries'
);
assert(
  renderer.includes("buffer.band === 'red' && defaultDanger === 3 ? 0"),
  'Narrows must never paint extra dark red circles on its existing red background'
);
assert(!renderer.includes('highlightedPocket'), 'old darkened red hotspots must be removed');
assert(
  renderer.includes('sampleDangerFog('),
  'map must use organically feathered cloud influence instead of hard category pixels'
);

console.log(
  'PASS full-viewport red haze, organic feathered green/yellow corridors and un-darkened red pirate pockets'
);
