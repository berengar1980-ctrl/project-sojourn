'use strict';

const assert = require('node:assert/strict');
const {
  createFleetPlanner,
  fleetMenu,
  decodeChoice,
} = require('../../scripts/sojourn-ollama-planner.cjs');
const { completedBattle } = require('../../scripts/sojourn-ai-battle-result.cjs');

const context = { version: 1, budget: 100, map: { id: 'empty' }, opponent: 'hidden' };
const draft = { shipId: 'hull', crewId: 'crew', weapons: ['rail'], mines: [] };
const weapon = {
  id: 'rail',
  nativeDamage: { shieldDamage: 10, hullDamage: 25 },
  effectiveSingleWeaponCycleSeconds: 3,
  rangeMeters: 900,
  arcDegrees: 120,
};
const preview = {
  draft,
  cost: 45,
  shieldHp: 120,
  hullHp: 80,
  power: { output: 100, combat: 35 },
  weapons: [weapon, weapon],
  refitTargets: [{ type: 'weapon', slot: 0, current: 'rail' }],
};
const signal = new AbortController().signal;

function assertCompactWeapons(data) {
  assert.deepEqual(data.weaponRows, [[1, 'rail', 10, 25, 3, 900, 120]]);
  assert.deepEqual(data.candidateRows[0][data.candidateColumns.indexOf('weaponCounts')], [[1, 2]]);
}

async function planningLoop() {
  const actions = [
    { choice: 'INVALID' },
    { choice: 'A1x2' },
    { choice: 'R1:weapon:0' },
    { choice: 'C1' },
    { choice: 'READY', rationale: 'Zwei Schiffe mit gemischter Bewaffnung' },
  ];
  const errors = [];
  const staged = [];
  const accepted = [];
  let planningId;
  const improvedDraft = { ...draft, weapons: ['ion'] };
  const improved = { ...preview, draft: improvedDraft, cost: 50, id: 'ion', name: 'Ion' };
  const transport = {
    connect: async () => {},
    read: async (route) => {
      assert.equal(route, 'catalog', 'planner must not read opponent state');
      return { publicCatalog: true };
    },
    post: async (route, payload) => {
      if (route === 'command') {
        if (payload.action === 'begin-ai-planning') {
          planningId = payload.planId;
          return { status: 'PLANNING', planId: planningId };
        }
        if (payload.action === 'finish-ai-planning') {
          assert.equal(payload.planId, planningId);
          return { status: 'READY' };
        }
        assert.equal(payload.action, 'submit-ai-fleet');
        assert.equal(payload.sessionId, planningId);
        assert.equal(payload.continuing, true);
        assert.equal(payload.budget, 100);
        const initial = accepted.length === 0;
        assert.deepEqual(payload.fleet, initial ? [draft, draft] : [improvedDraft, draft]);
        return {
          status: 'READY',
          planId: payload.planId,
          cost: initial ? 90 : 95,
          fleet: payload.fleet,
        };
      }
      assert.equal(route, 'planning');
      if (payload.action === 'context') return context;
      if (payload.action === 'refit-options') {
        if (accepted.length === 1) {
          assert.deepEqual(payload.fleet, [draft, draft]);
          assert.equal(payload.shipIndex, 0);
        }
        return [improved, { ...improved, cost: 60 }];
      }
      assert.equal(payload.action, 'candidates');
      return [preview];
    },
    ask: async (messages, format, options) => {
      assert.equal(options.num_ctx, 8192);
      const data = JSON.parse(messages[1].content);
      const choices = format.properties.choice.enum;
      assert(!choices.includes('A1x3'));
      assert(JSON.stringify(messages).includes('old observation'));
      if (actions.length === 4) assert(JSON.stringify(messages).includes('listed option'));
      if (actions.length === 3) {
        assert.equal(accepted.length, 1, 'first fleet already available');
        assert.deepEqual(data.currentFleet.groups, [[1, [1, 2]]]);
        assert.equal(data.candidateRows.length, 0);
      }
      if (actions.length === 2) {
        assert.deepEqual(choices, ['KEEP', 'C1']);
        assert.equal(data.refitTarget.slot, 0);
      }
      if (actions.length === 5) assertCompactWeapons(data);
      return { content: JSON.stringify(actions.shift()), seconds: 1 };
    },
  };
  const memory = {
    recall: () => [{ outcome: 'loss', outcomeEvidence: 'old observation' }],
    recordPlanningError: (_model, _key, message) => errors.push(message),
    stage: (plan) => staged.push(plan),
    accept: (id) => accepted.push(id),
  };
  const planner = createFleetPlanner({ model: 'qwen3:8b' }, memory, transport);
  const logs = [];
  const plan = await planner.run(signal, (event) => logs.push(event));
  assert.equal(plan.cost, 95);
  assert.deepEqual(plan.fleet, [improvedDraft, draft]);
  assert.equal(staged.length, 2);
  assert.deepEqual(staged[1], plan);
  assert.deepEqual(
    accepted,
    staged.map((p) => p.id)
  );
  assert.notEqual(accepted[0], accepted[1]);
  assert.equal(errors.length, 1);
  assert.equal(actions.length, 0);
  assert.equal(logs.filter((event) => event.waitingForModel).length, 5);
  assert.equal(logs.find((event) => event.waitingForModel).timeoutSeconds, 360);
}

async function repeatStops() {
  let calls = 0;
  let failed = false;
  const transport = {
    connect: async () => {},
    read: async () => ({}),
    post: async (_route, payload) => {
      if (payload.action === 'begin-ai-planning')
        return { status: 'PLANNING', planId: payload.planId };
      if (payload.action === 'context') return context;
      if (payload.action === 'candidates') return [preview];
      assert.equal(payload.action, 'fail-ai-planning');
      failed = true;
      return {};
    },
    ask: async () => {
      calls++;
      return { content: '{"action":"QUERY","tool":"hull","offset":0}', seconds: 1 };
    },
  };
  const planner = createFleetPlanner({ model: 'qwen3:8b' }, { recall: () => [] }, transport);
  await assert.rejects(planner.run(signal), /listed option/);
  assert.equal(calls, 2);
  assert.equal(failed, true);
}

async function quotaKeepsCheckpoint() {
  let calls = 0;
  const stages = [];
  const transport = {
    connect: async () => {},
    read: async () => ({}),
    post: async (_route, payload) => {
      if (payload.action === 'begin-ai-planning')
        return { status: 'PLANNING', planId: payload.planId };
      if (payload.action === 'context') return context;
      if (payload.action === 'candidates') return [preview];
      if (payload.action === 'finish-ai-planning') return { status: 'READY' };
      assert.equal(payload.action, 'submit-ai-fleet');
      return { status: 'READY', planId: payload.planId, cost: 45, fleet: payload.fleet };
    },
    ask: async () => {
      if (calls++ === 0) return { content: '{"choice":"A1x1"}', seconds: 1 };
      throw new Error('Groq quota exhausted');
    },
  };
  const memory = { recall: () => [], stage: (plan) => stages.push(plan), accept: () => {} };
  const planner = createFleetPlanner({ model: 'openai/gpt-oss-20b' }, memory, transport);
  const result = await planner.run(signal);
  assert.equal(result.cost, 45);
  assert.deepEqual(stages, [result]);
  assert.equal(calls, 2);
}

async function timeoutStops() {
  let calls = 0;
  let failure;
  const transport = {
    connect: async () => {},
    read: async () => ({}),
    post: async (_route, payload) => {
      if (payload.action === 'begin-ai-planning')
        return { status: 'PLANNING', planId: payload.planId };
      if (payload.action === 'context') return context;
      if (payload.action === 'candidates') return [preview];
      assert.equal(payload.action, 'fail-ai-planning');
      failure = payload.error;
      return {};
    },
    ask: async () => {
      calls++;
      throw new DOMException('Timed out', 'TimeoutError');
    },
  };
  const planner = createFleetPlanner(
    { model: 'qwen3:8b', timeoutMs: 3000 },
    { recall: () => [] },
    transport
  );
  await assert.rejects(
    planner.run(signal),
    /KI-Anbieter antwortete nicht innerhalb von 3 Sekunden/
  );
  assert.equal(calls, 1);
  assert.match(failure, /KI-Anbieter antwortete nicht/);
}

function resultEvidence() {
  const battle = {
    aiPlan: { planId: 'p', battleId: 'b', budget: 100 },
    seed: 42,
    map: 'empty',
    fleet: { finished: true, elapsedSeconds: 30, escapedShipIds: [], duels: [] },
    roster: [
      { team: 'a', setup: { id: 'a1', shipId: 'a', weapons: [] } },
      { team: 'b', setup: { id: 'b1', shipId: 'b', weapons: [] } },
    ],
    finalActors: [
      { id: 'a1', hullHp: 0 },
      { id: 'b1', hullHp: 30 },
    ],
  };
  const result = completedBattle(battle, 'p');
  assert.equal(result.outcome, 'win');
  assert.equal(result.battleId, 'b');
  assert.equal(completedBattle(battle, 'other'), null);
  battle.fleet.finished = false;
  assert.equal(completedBattle(battle, 'p'), null);
  battle.fleet.finished = true;
  battle.finalActors[0].hullHp = 20;
  assert.equal(completedBattle(battle, 'p').outcome, 'inconclusive');
}

function validation() {
  const candidates = new Map([[1, preview]]);
  const empty = fleetMenu(candidates, [], 100, 0, new Set());
  assert.deepEqual([...empty.keys()], ['A1x1', 'A1x2']);
  const full = fleetMenu(candidates, [preview, preview], 100, 0, new Set());
  assert(!full.has('A1x1'));
  assert(full.has('READY'));
  assert(full.has('R1:weapon:0'));
  assert.throws(() => decodeChoice('{"choice":"A1x3"}', empty), /listed option/);
  assert(!fleetMenu(candidates, [preview], 100, 3, new Set()).has('R1:weapon:0'));
}

async function run() {
  validation();
  resultEvidence();
  await planningLoop();
  await repeatStops();
  await quotaKeepsCheckpoint();
  await timeoutStops();
  console.log(
    'PASS Ollama autonomous preview selection, over-budget correction, blind opponent and completed result evidence'
  );
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
