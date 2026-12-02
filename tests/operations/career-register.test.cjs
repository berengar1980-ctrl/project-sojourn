'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { careerPath, careerMarkup } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/operations/career-register.ts'
);
const roles = ['freighter', 'mining', 'salvage', 'patrol'];
const model = {
  patrol: { completed: 4, mandate: true, rank: 'Eskortführer', reputation: 20 },
  freight: { offers: [{ signal: false }, { signal: true }], reputation: { veylan: 5, mercator: -5 } },
  claims: [{ ownerId: 'player' }, { ownerId: 'npc' }],
  wreckClaims: [{ ownerId: 'player' }],
};
for (const shipRole of roles) {
  const current = careerPath(shipRole);
  assert.equal(current.stages.length, 7);
  assert.equal(new Set(current.stages.map((s) => s.id)).size, 7);
  assert.equal(current.stages[0].readiness, 'available');
  const html = careerMarkup({ ...model, shipRole });
  assert.ok(html.includes(current.title));
  for (const other of roles.filter((role) => role !== shipRole)) {
    assert.ok(!html.includes(careerPath(other).title));
  }
  assert.ok(html.includes('noch nicht aktiv'));
  assert.ok(html.includes('In Vorbereitung'));
}
const patrol = careerMarkup({ ...model, shipRole: 'patrol' });
assert.ok(patrol.includes('4 / 10 bis zum nächsten Dienstgrad'));
assert.ok(patrol.includes('data-tab="patrol"'));
const freight = careerMarkup({ ...model, shipRole: 'freighter' });
assert.ok(freight.includes('Frachtangebote <b>1</b>'));
assert.ok(freight.includes('data-tab="freight"'));
assert.ok(!freight.includes('Schutzbriefe'));
assert.ok(careerMarkup({ ...model, shipRole: 'freighter', underworldContact: true }).includes('Schutzbriefe'));
assert.ok(careerMarkup({ ...model, shipRole: 'mining' }).includes('Eigene Konzessionen <b>1</b>'));
assert.ok(careerMarkup({ ...model, shipRole: 'salvage' }).includes('Eigene Wrackansprüche <b>1</b>'));
