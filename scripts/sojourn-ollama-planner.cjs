'use strict';

const { randomUUID } = require('node:crypto');
const { catalogKey } = require('./sojourn-ai-memory.cjs');
const { createAgentTransport } = require('./sojourn-ollama-transport.cjs');

const MODEL_TIMEOUT_MS = 360000;

const SYSTEM = [
  'You command Team B in Project Sojourn. The current opponent is hidden. Select a fleet to win.',
  'Choose only the supplied numbered ship designs; Sojourn already validated their equipment and power.',
  'Return JSON with action SUBMIT, selections [{previewId,count}], and a short German rationale.',
  'Combine up to six ships. Total cost must not exceed the budget; maxCopies is an individual limit, not a combined limit.',
  'Compare shield and hull damage, range, fire arcs, speed, durability, crew and map. Specialization is allowed; do not blindly maximize one stat or spend all money.',
  'Read candidate and weapon rows using their column headers. Each candidate lists [weaponRef, count] pairs; weaponRef identifies a row in weaponRows. Damage is per weapon cycle, not guaranteed combat DPS. Real combat depends on shared fire control, arcs, aiming and obstacles.',
  'Historical battles are evidence, not the current opponent or proof of optimality.',
].join('\n');

function selectionFormat(candidates) {
  return {
    type: 'object',
    properties: {
      action: { type: 'string', enum: ['SUBMIT'] },
      selections: {
        type: 'array',
        minItems: 1,
        maxItems: 6,
        items: {
          type: 'object',
          properties: {
            previewId: { type: 'integer', enum: [...candidates.keys()] },
            count: { type: 'integer', minimum: 1, maximum: 6 },
          },
          required: ['previewId', 'count'],
          additionalProperties: false,
        },
      },
      rationale: { type: 'string', maxLength: 400 },
    },
    required: ['action', 'selections', 'rationale'],
    additionalProperties: false,
  };
}

function decodePlanAction(content) {
  const decision = JSON.parse(content);
  if (decision?.action !== 'SUBMIT' || !Array.isArray(decision.selections))
    throw new Error('Return SUBMIT with selections of the supplied preview IDs and counts');
  return {
    action: 'SUBMIT',
    selections: decision.selections,
    rationale: typeof decision.rationale === 'string' ? decision.rationale.slice(0, 400) : '',
  };
}

function combineSelection(selections, candidates, budget) {
  if (!selections.length || selections.length > 6) throw new Error('Select one to six ships');
  const fleet = [];
  let cost = 0;
  for (const { previewId, count } of selections) {
    const candidate = candidates.get(previewId);
    if (!candidate || !Number.isInteger(count) || count < 1 || count > 6)
      throw new Error('Select an existing preview ID and a count of 1–6');
    if (fleet.length + count > 6) throw new Error('Maximum six ships');
    cost += candidate.cost * count;
    if (cost > budget) throw new Error('Fleet costs ' + cost + ' CR, exceeding budget ' + budget);
    for (let i = 0; i < count; i++) fleet.push(structuredClone(candidate.draft));
  }
  return { fleet, cost };
}

function rounded(value) {
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
}

function candidateSummary(candidate, budget) {
  const { previewId, draft, cost, shieldHp, hullHp, power, combatSpeed, flightBench, weapons } =
    candidate;
  return {
    previewId,
    profile: candidate.profile,
    hull: draft.shipId,
    stage: draft.upgradeStage,
    crew: draft.crewId,
    cost,
    maxCopies: Math.min(6, Math.floor(budget / Math.max(1, cost))),
    hp: [rounded(shieldHp), rounded(hullHp)],
    power: [power?.combat, power?.output],
    speed: rounded(combatSpeed),
    stoppingDistance: rounded(flightBench?.stoppingDistanceMeters),
    weapons: weapons?.map((weapon) => [
      weapon.id,
      rounded(weapon.nativeDamage?.shieldDamage),
      rounded(weapon.nativeDamage?.hullDamage),
      rounded(weapon.effectiveSingleWeaponCycleSeconds),
      weapon.rangeMeters,
      weapon.arcDegrees,
    ]),
    mines: candidate.mineCount,
    armor: candidate.armor,
    hitChance: rounded(candidate.hitChance),
    dodge: rounded(candidate.dodgeChance),
    damageMultiplier: rounded(candidate.damageMultiplier),
  };
}

function weaponCounts(weapons, weaponRefs, weaponRows) {
  const counts = new Map();
  for (const weapon of weapons ?? []) {
    const key = JSON.stringify(weapon);
    if (!weaponRefs.has(key)) {
      const ref = weaponRows.length + 1;
      weaponRefs.set(key, ref);
      weaponRows.push([ref, ...weapon]);
    }
    const ref = weaponRefs.get(key);
    counts.set(ref, (counts.get(ref) ?? 0) + 1);
  }
  return [...counts.entries()];
}

function compactCandidates(candidates, budget) {
  const weaponRefs = new Map();
  const weaponRows = [];
  const candidateRows = [...candidates.values()].map((item) => {
    const d = candidateSummary(item, budget);
    return [
      d.previewId,
      d.profile,
      d.hull,
      d.stage,
      d.crew,
      d.cost,
      d.maxCopies,
      ...d.hp,
      ...d.power,
      d.speed,
      d.stoppingDistance,
      d.mines,
      d.armor,
      d.hitChance,
      d.dodge,
      d.damageMultiplier,
      weaponCounts(d.weapons, weaponRefs, weaponRows),
    ];
  });
  return {
    candidateColumns: [
      'previewId',
      'profile',
      'hull',
      'stage',
      'crew',
      'cost',
      'maxCopies',
      'shieldHP',
      'hullHP',
      'powerDraw',
      'powerOutput',
      'speed',
      'stoppingDistanceMeters',
      'mines',
      'armor',
      'hitChance',
      'dodge',
      'damageMultiplier',
      'weaponCounts',
    ],
    candidateRows,
    weaponColumns: [
      'ref',
      'id',
      'shieldDamage',
      'hullDamage',
      'cycleSeconds',
      'rangeMeters',
      'arcDegrees',
    ],
    weaponRows,
  };
}

function compactExperience(memories) {
  const result = [];
  let remaining = 3000;
  for (const {
    outcome,
    fleet,
    ownWeaponPerformance,
    outcomeEvidence,
    pastOpponent,
    budget,
    cost,
  } of memories) {
    const item = {
      outcome,
      fleet,
      ownWeaponPerformance,
      outcomeEvidence,
      pastOpponent,
      budget,
      cost,
    };
    const length = JSON.stringify(item).length;
    if (length <= remaining) {
      result.push(item);
      remaining -= length;
    }
  }
  return result;
}

function prompt(context, memories, candidates, feedback, lessons) {
  return [
    { role: 'system', content: SYSTEM },
    {
      role: 'user',
      content: JSON.stringify({
        match: { budget: context.budget, map: context.map, maximumShips: 6, opponent: 'hidden' },
        ...compactCandidates(candidates, context.budget),
        experience: compactExperience(memories),
        priorValidationLessons: lessons,
        correction: feedback,
      }),
    },
  ];
}

async function submit(
  transport,
  memory,
  config,
  context,
  key,
  selection,
  rationale,
  signal,
  planId
) {
  const plan = {
    id: planId,
    model: config.model,
    map: context.map.id,
    budget: context.budget,
    catalogKey: key,
    fleet: selection.fleet,
    cost: selection.cost,
    rationale,
  };
  memory.stage(plan);
  const applied = await transport.post(
    'command',
    {
      action: 'submit-ai-fleet',
      planId: plan.id,
      map: plan.map,
      budget: plan.budget,
      fleet: plan.fleet,
    },
    signal
  );
  if (
    applied.status !== 'READY' ||
    applied.planId !== plan.id ||
    applied.cost !== plan.cost ||
    JSON.stringify(applied.fleet) !== JSON.stringify(plan.fleet)
  )
    throw new Error('Submitted fleet did not match the confirmed plan');
  memory.accept(plan.id);
  return plan;
}

async function askForSelection(transport, messages, format, step, timeoutMs, signal, log) {
  log({
    waitingForModel: true,
    step,
    timeoutSeconds: timeoutMs / 1000,
    promptCharacters: messages[1].content.length,
  });
  try {
    return await transport.ask(
      messages,
      format,
      { num_ctx: 8192, num_predict: 256, temperature: 0.1 },
      signal
    );
  } catch (error) {
    if (error.name === 'TimeoutError' && !signal.aborted)
      throw new Error(
        'Ollama antwortete nicht innerhalb von ' +
          timeoutMs / 1000 +
          ' Sekunden. Modell auf dem KI-Rechner prüfen oder qwen3:4b wählen.',
        { cause: error }
      );
    throw error;
  }
}

function createFleetPlanner(
  config,
  memory,
  transport = createAgentTransport({ ...config, timeoutMs: config.timeoutMs ?? MODEL_TIMEOUT_MS })
) {
  async function run(signal, log = () => {}) {
    await transport.connect(signal);
    const planId = randomUUID();
    try {
      const session = await transport.post(
        'command',
        { action: 'begin-ai-planning', planId },
        signal
      );
      if (session.status !== 'PLANNING' || session.planId !== planId)
        throw new Error('AI planning session was not confirmed');
      return await planFleet(signal, log, planId);
    } catch (error) {
      await transport
        .post(
          'command',
          { action: 'fail-ai-planning', planId, error: error.message },
          AbortSignal.timeout(12000)
        )
        .catch(() => {});
      throw error;
    }
  }

  async function planFleet(signal, log, planId) {
    const context = await transport.post('planning', { action: 'context' }, signal);
    const key = catalogKey(context, await transport.read('catalog', signal));
    const memories = memory.recall(context, key);
    const previews = await transport.post('planning', { action: 'candidates' }, signal);
    const candidates = new Map(
      previews.map((preview, index) => [index + 1, { ...preview, previewId: index + 1 }])
    );
    if (!candidates.size) throw new Error('No armed ship fits the current budget');
    const lessons = memory.recallPlanningErrors?.(config.model, key) ?? [];
    log({ context, memories: memories.length });
    log({
      preparedCandidates: [...candidates.values()].map((item) =>
        candidateSummary(item, context.budget)
      ),
    });
    return chooseFleet({ signal, log, planId, context, key, memories, candidates, lessons });
  }

  async function chooseFleet({ signal, log, planId, context, key, memories, candidates, lessons }) {
    const rejected = new Set();
    let feedback = '';
    for (let step = 0; step < Math.min(config.maxSteps ?? 3, 3); step++) {
      const answer = await askForSelection(
        transport,
        prompt(context, memories, candidates, feedback, lessons),
        selectionFormat(candidates),
        step + 1,
        config.timeoutMs ?? MODEL_TIMEOUT_MS,
        signal,
        log
      );
      let decision;
      let selection;
      try {
        decision = decodePlanAction(answer.content);
        log({ step: step + 1, seconds: answer.seconds, decision });
        selection = combineSelection(decision.selections, candidates, context.budget);
      } catch (error) {
        const signature = JSON.stringify(decision?.selections ?? answer.content);
        feedback =
          error.message + '. Select only listed IDs, at most six ships, within total budget.';
        memory.recordPlanningError?.(config.model, key, feedback);
        log({ error: feedback });
        if (rejected.has(signature))
          throw new Error('Repeated invalid fleet selection; planning stopped', { cause: error });
        rejected.add(signature);
        continue;
      }
      return submit(
        transport,
        memory,
        config,
        context,
        key,
        selection,
        decision.rationale,
        signal,
        planId
      );
    }
    throw new Error('Three invalid selection attempts; no fleet submitted');
  }
  return { run, transport };
}

module.exports = { createFleetPlanner, combineSelection, decodePlanAction };
