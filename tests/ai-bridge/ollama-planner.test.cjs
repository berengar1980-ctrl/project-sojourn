'use strict';

const assert = require('node:assert/strict');
const {
  createFleetPlanner,
  combineSelection,
  decodePlanAction,
} = require('../../scripts/sojourn-ollama-planner.cjs');
const { completedBattle } = require('../../scripts/sojourn-ai-battle-result.cjs');

const context = { version: 1, budget: 100, map: { id: 'empty' }, opponent: 'hidden' };
const draft = { shipId: 'hull', crewId: 'crew', weapons: ['rail'], mines: [] };
const preview = { draft, cost: 45, shieldHp: 120, hullHp: 80, power: { output: 100, combat: 35 } };
const signal = new AbortController().signal;

async function planningLoop() {
  const actions = [
    { action: 'QUERY', tool: 'equipment', category: 'weapon' },
    { action: 'PREVIEW', draft },
    { action: 'SUBMIT', selections: [{ previewId: 1, count: 3 }] },
    { action: 'SUBMIT', selections: [{ previewId: 1, count: 2 }], rationale: 'Zwei Schiffe' },
  ];
  const staged = [];
  const accepted = [];
  let planningId;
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
        assert.equal(payload.action, 'submit-ai-fleet');
        assert.equal(payload.planId, planningId);
        assert.equal(payload.budget, 100);
        assert.equal(payload.fleet.length, 2);
        return { status: 'READY', planId: payload.planId, cost: 90, fleet: payload.fleet };
      }
      assert.equal(route, 'planning');
      if (payload.action === 'context') return context;
      if (payload.action === 'preview') return preview;
      return { items: ['stub'], nextOffset: null };
    },
    ask: async (messages, format, options) => {
      assert.equal(options.num_ctx, 8192);
      assert(format.properties.action.enum.includes('PREVIEW'));
      assert(JSON.stringify(messages).includes('old observation'));
      if (actions.length === 1) assert(JSON.stringify(messages).includes('exceeding budget'));
      return { content: JSON.stringify(actions.shift()), seconds: 1 };
    },
  };
  const memory = {
    recall: () => [{ outcome: 'loss', outcomeEvidence: 'old observation' }],
    stage: (plan) => staged.push(plan),
    accept: (id) => accepted.push(id),
  };
  const planner = createFleetPlanner({ model: 'qwen3:8b' }, memory, transport);
  const plan = await planner.run(signal);
  assert.equal(plan.cost, 90);
  assert.equal(plan.fleet.length, 2);
  assert.deepEqual(staged, [plan]);
  assert.deepEqual(accepted, [plan.id]);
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
  assert.throws(() => combineSelection([{ previewId: 2, count: 1 }], candidates, 100));
  assert.throws(() => combineSelection([{ previewId: 1, count: 3 }], candidates, 100), /budget/);
  assert.throws(() => decodePlanAction('{"action":"COMMAND","command":"start"}'));
  const selection = combineSelection([{ previewId: 1, count: 2 }], candidates, 100);
  selection.fleet[0].weapons[0] = 'changed';
  assert.equal(selection.fleet[1].weapons[0], 'rail');
  assert.equal(draft.weapons[0], 'rail');
}

async function run() {
  validation();
  resultEvidence();
  await planningLoop();
  console.log(
    'PASS Ollama autonomous preview selection, over-budget correction, blind opponent and completed result evidence'
  );
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
