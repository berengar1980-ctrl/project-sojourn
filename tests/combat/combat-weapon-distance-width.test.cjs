'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const lab = loadStandaloneTypeScriptModule(root, 'src/ui/combat/combat-weapon-lab03.ts');
const { ionArcVertices } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/combat/combat-weapon-fx-renderer.ts'
);

function recorder() {
  const values = [];
  const strokes = [];
  const scales = [];
  let vertices = [];
  const context = {
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale(x, y) {
      scales.push([x, y]);
    },
    beginPath() {
      vertices = [];
    },
    moveTo(x, y) {
      vertices.push({ x, y });
    },
    lineTo(x, y) {
      vertices.push({ x, y });
    },
    arc(x, y, radius) {
      vertices.push({ x, y: y - radius }, { x, y: y + radius });
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    fillRect(_x, y, _w, h) {
      values.push(y, y + h);
    },
    closePath() {},
    rect() {},
    clip() {},
    stroke() {
      strokes.push(vertices.slice());
      const pad = this.lineWidth / 2;
      for (const { y } of vertices) values.push(y - pad, y + pad);
    },
    fill() {
      for (const { y } of vertices) values.push(y);
    },
  };
  return { context, values, strokes, scales };
}

function width(record) {
  assert(record.values.length > 0, 'effect must emit visible geometry');
  return Math.max(...record.values) - Math.min(...record.values);
}

const origin = { x: 0, y: 0 };
const profiles = {
  pulse_laser: [0.64, 0.42, 0.18],
  front_repeater: [0.25, 0.045, 0.04],
  flux_projector: [0.45, 0.13, 0.08],
  ion_laser: [0.82, 0.1, 0.15],
  ion_cannon: [0.52, 0.075, 0.04],
  railgun: [1.35, 0.045, 0.02],
};

function beamAt(family, distance, scale, age, lifetime, delay) {
  const record = recorder();
  lab.labBeam(
    record.context,
    family,
    origin,
    { x: distance * scale, y: 0 },
    age,
    lifetime,
    delay,
    scale
  );
  assert.deepEqual(record.scales[0], family === 'ion_cannon' ? [scale, scale] : [1, 1]);
  return record;
}

for (const [family, [lifetime, delay, age]] of Object.entries(profiles)) {
  for (const scale of [0.25, 1, 2]) {
    const near = beamAt(family, 90, scale, age, lifetime, delay);
    const far = beamAt(family, 900, scale, age, lifetime, delay);
    assert(
      Math.abs(width(near) - width(far)) < 0.15,
      family + ' transverse width must not depend on range'
    );
    if (family === 'ion_laser') {
      assert.equal(
        far.strokes.length,
        near.strokes.length,
        'three bounded fibers use a fixed segment budget'
      );
      assert(width(near) <= 24 * Math.max(0.72, scale), 'ion fiber and contact glow stay bounded');
    }
  }
}

for (const family of ['plasma_battery', 'guided_missile', 'he_missile', 'autocannon']) {
  for (const scale of [0.25, 1, 2]) {
    const near = recorder();
    const far = recorder();
    lab.labProjectile(
      near.context,
      family,
      { x: 90 * scale, y: 0 },
      { x: 1, y: 0 },
      0.2,
      scale,
      0.8
    );
    lab.labProjectile(
      far.context,
      family,
      { x: 900 * scale, y: 0 },
      { x: 1, y: 0 },
      0.2,
      scale,
      0.8
    );
    assert.equal(width(near), width(far), family + ' body width stays fixed');
    assert.deepEqual(near.scales, family === 'plasma_battery' ? [[1, 1]] : [[scale, scale]]);
    assert.deepEqual(far.scales, near.scales);
  }
}

const arcNear = ionArcVertices(origin, { x: 90, y: 0 }, 7, 3);
const arcFar = ionArcVertices(origin, { x: 900, y: 0 }, 7, 3);
assert.deepEqual(
  arcNear.map((point) => point.y),
  arcFar.map((point) => point.y),
  'legacy arc amplitude is distance independent'
);
console.log('PASS all ten weapon families retain bounded transverse width across range and zoom');
