'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const { snapshotBeamOrigin } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-runtime-snapshot.ts'
);
const source = {
  setup: {
    id: 'test-ship',
    weaponMounts: [
      { slotIndex: 0, x: -7, y: 3 },
      { slotIndex: 2, x: 12, y: -4 },
    ],
  },
  position: { x: 100, y: 200 },
  headingRadians: 0,
};
const origin = { x: 112, y: 196 };
const beam = {
  kind: 'laser',
  family: 'ion_laser',
  weaponIndex: 2,
  origin,
  end: { x: 400, y: 200 },
};
assert.deepEqual(snapshotBeamOrigin(beam, source), origin);
source.position = { x: 140, y: 230 };
assert.deepEqual(snapshotBeamOrigin(beam, source), { x: 152, y: 226 });
source.headingRadians = Math.PI / 2;
const rotated = snapshotBeamOrigin(beam, source);
assert(Math.abs(rotated.x - 144) < 1e-8);
assert(Math.abs(rotated.y - 242) < 1e-8);
assert.deepEqual(beam.origin, origin, 'render projection must not mutate the launch event');
assert.deepEqual(beam.end, { x: 400, y: 200 }, 'the recorded hit endpoint stays unchanged');
for (const family of ['railgun', 'ion_cannon', 'pulse_laser', 'front_repeater', 'flux_projector']) {
  assert.deepEqual(
    snapshotBeamOrigin({ ...beam, family }, source),
    origin,
    family + ' stays on its actual launch trajectory'
  );
}
assert.deepEqual(snapshotBeamOrigin({ ...beam, kind: 'tractor' }, source), source.position);
console.log('PASS sustained ion beam follows the live mount; detached shots keep launch origin');
