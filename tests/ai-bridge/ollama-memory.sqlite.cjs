'use strict';

const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { openExperienceDb, catalogKey } = require('../../scripts/sojourn-ai-memory.cjs');
const directory = mkdtempSync(join(tmpdir(), 'sojourn-ai-db-'));
const file = join(directory, 'experience.sqlite');
const context = { version: 1, map: { id: 'empty' }, budget: 100 };
const key = catalogKey(context, { ships: ['hull'] });
const plan = {
  id: 'p',
  model: 'qwen3:8b',
  map: 'empty',
  budget: 100,
  catalogKey: key,
  cost: 90,
  fleet: [{ shipId: 'hull' }],
  rationale: 'test',
};
const battle = {
  battleId: 'b',
  planId: 'p',
  map: 'empty',
  budget: 100,
  elapsed: 10,
  seed: 12,
  outcome: 'win',
  finalTeamCounts: { a: 0, b: 1 },
  outcomeEvidence: 'active team b',
  roster: [
    { team: 'b', id: 'b1' },
    { team: 'a', id: 'a1', shipId: 'old-enemy', weapons: ['old-weapon'] },
  ],
  finalActors: [
    {
      id: 'b1',
      weapons: [{ weaponId: 'rail', shotsFired: 4, shieldDamageDealt: 10, hullDamageDealt: 20 }],
    },
  ],
};
let memory;
try {
  memory = openExperienceDb(file);
  memory.stage(plan);
  memory.recordPlanningError(plan.model, key, 'Choose valid preview IDs');
  memory.recordPlanningError(plan.model, key, 'Choose valid preview IDs');
  assert.throws(() => memory.record(battle), /unaccepted/);
  memory.accept('p');
  assert.deepEqual(memory.recall(context, key), [], 'plans alone are not lessons');
  assert.throws(() => memory.record({ ...battle, budget: 200 }), /context/);
  assert(memory.record(battle));
  assert.equal(memory.record(battle), false, 'one completed battle is counted once');
  memory.close();
  memory = openExperienceDb(file);
  assert.deepEqual(memory.lookup('p').fleet, plan.fleet);
  assert.deepEqual(
    memory.recallPlanningErrors(plan.model, key).map((row) => ({ ...row })),
    [{ message: 'Choose valid preview IDs', occurrences: 2 }]
  );
  assert.deepEqual(memory.recallPlanningErrors(plan.model, 'new-catalog'), []);
  const lessons = memory.recall(context, key);
  assert.equal(lessons.length, 1);
  assert.equal(lessons[0].outcome, 'win');
  assert.deepEqual(lessons[0].fleet, plan.fleet);
  assert.deepEqual(lessons[0].ownWeaponPerformance, [
    { id: 'rail', shots: 4, shieldDamage: 10, hullDamage: 20 },
  ]);
  assert.equal(lessons[0].pastOpponent[0].shipId, 'old-enemy');
  assert.deepEqual(memory.recall({ ...context, map: { id: 'scrap_field' } }, key), []);
  assert.deepEqual(memory.recall(context, 'changed-catalog'), []);
  assert.deepEqual(memory.recall({ ...context, budget: 1000 }, key), []);
  console.log(
    'PASS persistent SQLite plans, completed battles, duplicate protection and context recall'
  );
} finally {
  memory?.close();
  rmSync(directory, { recursive: true, force: true });
}
