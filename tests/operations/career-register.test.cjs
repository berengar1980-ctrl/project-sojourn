'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { careerPath, careerMarkup, careerTabUnlocked, requiredCareerLevel, careerTabMarkup } =
  loadStandaloneTypeScriptModule(root, 'src/ui/operations/career-register.ts');
const roles = ['freighter', 'mining', 'salvage', 'patrol'];
const model = {
  patrol: { completed: 4, mandate: true, rank: 'Eskortführer', reputation: 20 },
  freight: {
    offers: [{ signal: false }, { signal: true }],
    reputation: { veylan: 5, mercator: -5 },
  },
  claims: [{ ownerId: 'player' }, { ownerId: 'npc' }],
  wreckClaims: [{ ownerId: 'player' }],
};
for (const shipRole of roles) {
  const current = careerPath(shipRole);
  assert.equal(current.stages.length, 7);
  assert.equal(new Set(current.stages.map((s) => s.id)).size, 7);
  const last = current.stages[6];
  assert.equal(last.readiness, 'available');
  assert.equal(careerTabUnlocked({ shipRole, careerLevel: 6 }, last.id), false);
  assert.equal(careerTabUnlocked({ shipRole, careerLevel: 7 }, last.id), true);
  assert.equal(current.stages[0].readiness, 'available');
  const html = careerMarkup({ ...model, shipRole });
  assert.ok(html.includes(current.title));
  for (const other of roles.filter((role) => role !== shipRole)) {
    assert.ok(!html.includes(careerPath(other).title));
  }
  assert.ok(html.includes('noch nicht aktiv'));
  assert.ok(html.includes('career-stage--locked'));
  assert.ok(html.includes('career-lock'));
  assert.ok(html.includes('Rang 01 / 07'));
  assert.match(careerMarkup({ ...model, shipRole, careerLevel: 7 }), /Rang 07 \/ 07/);
}
const patrol = careerMarkup({ ...model, shipRole: 'patrol' });
assert.ok(patrol.includes('4 / 10 bis zum nächsten Dienstgrad'));
assert.ok(patrol.includes('data-tab="patrol"'));
const freight = careerMarkup({ ...model, shipRole: 'freighter' });
assert.ok(freight.includes('Frachtangebote <b>1</b>'));
assert.ok(!freight.includes('data-tab="freight"'));
assert.ok(
  careerMarkup({ ...model, shipRole: 'freighter', careerLevel: 2 }).includes('data-tab="freight"')
);
assert.ok(!freight.includes('Schutzbriefe'));
assert.ok(
  careerMarkup({ ...model, shipRole: 'freighter', underworldContact: true }).includes(
    'Schutzbriefe'
  )
);
assert.ok(careerMarkup({ ...model, shipRole: 'mining' }).includes('Eigene Konzessionen <b>1</b>'));
assert.ok(
  careerMarkup({ ...model, shipRole: 'salvage' }).includes('Eigene Wrackansprüche <b>1</b>')
);

for (const [shipRole, tab, required] of [
  ['freighter', 'freight', 2],
  ['freighter', 'blockades', 6],
  ['mining', 'claims', 3],
  ['salvage', 'claims', 2],
  ['patrol', 'patrol', 1],
  ['patrol', 'pirate-hunt', 2],
  ['patrol', 'intervention', 3],
  ['patrol', 'customs', 4],
  ['patrol', 'bounty', 5],
  ['patrol', 'escort', 6],
]) {
  assert.equal(requiredCareerLevel(shipRole, tab), required);
  assert.equal(careerTabUnlocked({ shipRole, careerLevel: required }, tab), true);
  if (required > 1) {
    assert.equal(careerTabUnlocked({ shipRole, careerLevel: required - 1 }, tab), false);
  }
  assert.equal(careerTabUnlocked({ shipRole, careerLevel: 1 }, 'active'), true);
  assert.equal(careerTabUnlocked({ shipRole, careerLevel: 1 }, 'career'), true);
}
assert.equal(careerTabUnlocked({ shipRole: 'mining', careerLevel: 7 }, 'freight'), false);
assert.equal(careerTabUnlocked({ shipRole: 'mining', careerLevel: 0 }, 'claims'), false);

const lockedClaim = careerTabMarkup(
  { shipRole: 'mining', careerLevel: 2 },
  'career',
  'claims',
  'Konzessionen'
);
assert.ok(lockedClaim.includes('data-tab="claims"'));
assert.ok(lockedClaim.includes('disabled aria-disabled="true"'));
assert.ok(lockedClaim.includes('career-lock'));
assert.ok(lockedClaim.includes('Rang 3'));
const unlockedClaim = careerTabMarkup(
  { shipRole: 'mining', careerLevel: 3 },
  'claims',
  'claims',
  'Konzessionen'
);
assert.ok(unlockedClaim.includes('aria-pressed="true"'));
assert.ok(!unlockedClaim.includes('disabled'));
assert.ok(!unlockedClaim.includes('career-lock'));

const [distress, podRecovery] = careerPath('salvage').stages.slice(3, 5);
assert.match(distress.activity, /reparieren.*abschleppen.*evakuieren/);
assert.equal(distress.readiness, 'available');
assert.equal(podRecovery.id, 'pod-recovery');
assert.equal(podRecovery.readiness, 'available');
