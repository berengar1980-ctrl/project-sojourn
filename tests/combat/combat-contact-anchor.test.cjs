'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { contactToLocal, contactToWorld, impactContact } = loadStandaloneTypeScriptModule(
  root,
  'src/core/combat-contact-anchor.ts'
);
const { recordRuntimeImpact } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-runtime.ts'
);
const { snapshotBeamEnd } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-runtime-snapshot.ts'
);
const target = { position: { x: 200, y: 100 }, headingRadians: 0 };
const point = { x: 180, y: 105 };
const local = contactToLocal(point, target);
assert.deepEqual(local, { x: -20, y: 5 });
const runtime = { defender: target, recentImpacts: [] };
for (const layer of ['shield', 'hull', 'miss', 'obstacle']) {
  recordRuntimeImpact(runtime, { target: 'defender', layer, position: point, damage: 1 });
}
target.position = { x: 250, y: 140 };
target.headingRadians = Math.PI / 2;
const moved = contactToWorld(local, target);
assert.deepEqual(moved, { x: 245, y: 120 });
for (const impact of runtime.recentImpacts) {
  const attached = impact.layer === 'shield' || impact.layer === 'hull';
  assert.deepEqual(impactContact(impact, target), attached ? moved : point);
  assert.deepEqual(impact.position, point, 'physical record stays unchanged');
}
const beam = { kind: 'laser', family: 'ion_laser', end: point, targetLocal: local };
assert.deepEqual(snapshotBeamEnd(beam, target), moved);
assert.deepEqual(snapshotBeamEnd({ ...beam, missed: true }, target), point);
assert.deepEqual(snapshotBeamEnd({ ...beam, targetLocal: undefined }, target), point);
assert.deepEqual(snapshotBeamEnd({ ...beam, family: 'pulse_laser' }, target), point);
assert.deepEqual(impactContact({ layer: 'hull', position: point }, target), point);
console.log('PASS ship-local hits and beam contacts follow translation and rotation; misses stay fixed');
