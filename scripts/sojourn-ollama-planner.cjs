'use strict';

const { randomUUID } = require('node:crypto');
const { catalogKey } = require('./sojourn-ai-memory.cjs');
const { createAgentTransport } = require('./sojourn-ollama-transport.cjs');

const MODEL_TIMEOUT_MS = 360000;

const SYSTEM = [
  'You command Team B in Project Sojourn. The current opponent is hidden. Select a fleet to win.',
  'Choose exactly one supplied choice ID per response. Sojourn computes legal additions and slot refits, including the remaining fleet budget.',
  'Return JSON with choice and a short German rationale. Add ship groups, optionally refit individual slots, and choose READY when satisfied. Do not waste steps on marginal changes.',
  'A2x3 adds three copies of candidate 2; R1:weapon:0 refits ship 1 weapon slot 0. CurrentFleet groups map row IDs to one-based ship numbers. C1 selects replacement candidate 1.',
  'All listed additions are affordable. You may stop with unspent credits. A refit changes exactly one slot on one ship; compare the options with the current ship.',
  'Compare shield and hull damage, range, fire arcs, speed, durability, crew and map. Specialization is allowed; do not blindly maximize one stat or spend all money.',
  'Read candidate and weapon rows using their column headers. Each candidate lists [weaponRef, count] pairs; weaponRef identifies a row in weaponRows. Damage is per weapon cycle, not guaranteed combat DPS. Real combat depends on shared fire control, arcs, aiming and obstacles.',
  'Historical battles are evidence, not the current opponent or proof of optimality.',
].join('\n');

function selectionFormat(choices) {
  return {
    type: 'object',
    properties: {
      choice: { type: 'string', enum: [...choices.keys()] },
      rationale: { type: 'string', maxLength: 400 },
    },
    required: ['choice', 'rationale'],
    additionalProperties: false,
  };
}

function decodeChoice(content, choices) {
  const decision = JSON.parse(content);
  if (!choices.has(decision?.choice)) throw new Error('Choose a listed option ID');
  return {
    choice: decision.choice,
    rationale: typeof decision.rationale === 'string' ? decision.rationale.slice(0, 400) : '',
  };
}

function fleetCost(fleet) {
  return fleet.reduce((sum, ship) => sum + ship.cost, 0);
}

function fleetMenu(candidates, fleet, budget, refits, attempted) {
  const choices = new Map();
  const remaining = budget - fleetCost(fleet);
  for (const [id, candidate] of candidates) {
    for (let count = 1; count <= 6 - fleet.length && candidate.cost * count <= remaining; count++) {
      choices.set('A' + id + 'x' + count, { add: id, count });
    }
  }
  if (fleet.length) choices.set('READY', { ready: true });
  if (refits < 3) {
    fleet.forEach((ship, shipIndex) => {
      for (const target of ship.refitTargets ?? []) {
        const id = 'R' + (shipIndex + 1) + ':' + target.type + ':' + target.slot;
        if (!attempted.has(id)) choices.set(id, { shipIndex, ...target });
      }
    });
  }
  return choices;
}

function applyAddition(fleet, candidate, count) {
  for (let i = 0; i < count; i++) fleet.push(structuredClone(candidate));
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
    mineDamage: candidate.mineDamage,
    sensorRange: rounded(candidate.sensorRangeMeters),
    tractorRange: rounded(candidate.tractorRangeMeters),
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
      d.mineDamage,
      d.sensorRange,
      d.tractorRange,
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
      'mineDamage',
      'sensorRangeMeters',
      'tractorRangeMeters',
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

function indexedFleet(fleet) {
  const groups = new Map();
  fleet.forEach((ship, index) => {
    const key = JSON.stringify(ship.draft);
    if (!groups.has(key)) groups.set(key, { ...ship, previewId: index + 1, shipIndices: [] });
    groups.get(key).shipIndices.push(index + 1);
  });
  return new Map([...groups.values()].map((ship) => [ship.previewId, ship]));
}

function prompt(context, memories, candidates, fleet, choices, lessons, correction, extra) {
  const grouped = indexedFleet(fleet);
  return [
    { role: 'system', content: SYSTEM },
    {
      role: 'user',
      content: JSON.stringify({
        match: {
          budget: context.budget,
          map: context.map,
          mapSizeMeters: context.mapSizeMeters,
          maximumShips: 6,
          opponent: 'hidden',
        },
        remainingBudget: context.budget - fleetCost(fleet),
        currentFleet: {
          ...compactCandidates(grouped, context.budget),
          groups: [...grouped.values()].map((ship) => [ship.previewId, ship.shipIndices]),
        },
        ...compactCandidates(candidates, context.budget),
        choices: [...choices.keys()],
        experience: compactExperience(memories),
        priorValidationLessons: lessons,
        correction,
        ...extra,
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
  sessionId
) {
  signal.throwIfAborted();
  const plan = {
    id: randomUUID(),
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
      sessionId,
      continuing: true,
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
        'KI-Anbieter antwortete nicht innerhalb von ' +
          timeoutMs / 1000 +
          ' Sekunden. Verbindung und gewähltes Modell prüfen.',
        { cause: error }
      );
    throw error;
  }
}

async function chooseOption(state, candidates, choices, extra = {}) {
  const { config, context, memory, key, memories, lessons, fleet, transport, signal, log } = state;
  let correction = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    state.step++;
    let answer;
    try {
      answer = await askForSelection(
        transport,
        prompt(context, memories, candidates, fleet, choices, lessons, correction, extra),
        selectionFormat(choices),
        state.step,
        config.timeoutMs ?? MODEL_TIMEOUT_MS,
        signal,
        log
      );
    } catch (error) {
      if (error.code !== 'GROQ_MODEL_OUTPUT' || signal.aborted) throw error;
      log({ error: error.message });
      if (attempt === 1) throw error;
      correction = 'Return only valid JSON with one listed choice ID and a short rationale.';
      continue;
    }
    try {
      const decision = decodeChoice(answer.content, choices);
      log({
        step: state.step,
        seconds: answer.seconds,
        decision,
        usage: answer.usage,
        limits: answer.limits,
      });
      return { ...choices.get(decision.choice), rationale: decision.rationale };
    } catch (error) {
      correction = error.message;
      memory.recordPlanningError?.(config.model, key, correction);
      log({ error: correction });
      if (attempt === 1) throw error;
    }
  }
  throw new Error('No valid option selected');
}

async function refitCandidates(state, target) {
  const { fleet, context, transport, signal } = state;
  const options = await transport.post(
    'planning',
    {
      action: 'refit-options',
      fleet: fleet.map((ship) => ship.draft),
      shipIndex: target.shipIndex,
      category: target.type,
      slot: target.slot,
    },
    signal
  );
  const cap = context.budget - fleetCost(fleet) + fleet[target.shipIndex].cost;
  const candidates = new Map();
  for (const option of options) {
    if (
      option.cost > cap ||
      option.power.combat > option.power.output ||
      JSON.stringify(option.draft) === JSON.stringify(fleet[target.shipIndex].draft)
    )
      continue;
    const id = candidates.size + 1;
    candidates.set(id, { ...option, previewId: id, profile: option.name });
  }
  return candidates;
}

async function refitShip(state, target, prepared) {
  const candidates = prepared ?? (await refitCandidates(state, target));
  const choices = new Map([['KEEP', { keep: true }]]);
  for (const [id, option] of candidates)
    choices.set('C' + id, { replacement: id, component: option.id });
  state.log({ refit: target, alternatives: candidates.size });
  if (!candidates.size) return false;
  const choice = await chooseOption(state, candidates, choices, { refitTarget: target });
  if (choice.keep) return false;
  state.fleet[target.shipIndex] = candidates.get(choice.replacement);
  return true;
}

async function buildFleet(state, candidates, publish) {
  const { context, fleet, log } = state;
  const attempted = new Set();
  let refits = 0;
  for (;;) {
    state.signal.throwIfAborted();
    const choices = fleetMenu(candidates, fleet, context.budget, refits, attempted);
    if (!choices.size) throw new Error('No affordable ship');
    const additions = new Map(
      [...candidates].filter(([id]) => [...choices.values()].some((choice) => choice.add === id))
    );
    // When no additional ship fits, don't send a large candidate catalog again.
    // Check refit feasibility locally before asking the model for another decision.
    if (!additions.size) {
      const seen = new Set();
      for (const [id, target] of choices) {
        if (target.shipIndex === undefined) continue;
        const key = JSON.stringify([fleet[target.shipIndex].draft, target.type, target.slot]);
        if (seen.has(key)) {
          choices.delete(id);
          continue;
        }
        seen.add(key);
        const options = await refitCandidates(state, target);
        if (!options.size) choices.delete(id);
        else target.options = options;
      }
    }
    if (choices.size === 1 && choices.has('READY')) break;
    const choice = await chooseOption(state, additions, choices);
    if (choice.ready) break;
    if (choice.add) {
      applyAddition(fleet, candidates.get(choice.add), choice.count);
      attempted.clear();
    } else {
      refits++;
      const id = 'R' + (choice.shipIndex + 1) + ':' + choice.type + ':' + choice.slot;
      attempted.add(id);
      const changed = await refitShip(state, choice, choices.get(id)?.options);
      if (!changed) continue;
    }
    await publish({
      fleet: fleet.map((ship) => ship.draft),
      cost: fleetCost(fleet),
      rationale: choice.rationale,
    });
    log({
      fleetProgress: true,
      ships: fleet.length,
      cost: fleetCost(fleet),
      remaining: context.budget - fleetCost(fleet),
    });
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
    const state = {
      config,
      context,
      memory,
      key,
      memories,
      lessons,
      transport,
      signal,
      log,
      fleet: [],
      step: 0,
    };
    let accepted;
    const publish = async (selection) => {
      state.signal.throwIfAborted();
      accepted = await submit(
        transport,
        memory,
        config,
        context,
        key,
        selection,
        selection.rationale,
        signal,
        planId
      );
      log({
        checkpoint: accepted.id,
        ready: true,
        ships: accepted.fleet.length,
        cost: accepted.cost,
      });
    };
    // Only the read-only session probe is used to cancel an outstanding model request.
    // The bridge never exposes the opponent to the planner during selection.
    const controller = new AbortController();
    state.signal = AbortSignal.any([signal, controller.signal]);
    const monitor = transport.watchSession?.(planId, controller);
    try {
      await buildFleet(state, candidates, publish);
    } catch (error) {
      if (!accepted) throw error;
      log({ error: 'Gültige Flotte bleibt erhalten: ' + error.message });
    } finally {
      controller.abort();
      await monitor;
    }
    await transport
      .post('command', { action: 'finish-ai-planning', planId }, signal)
      .catch(() => {});
    return accepted;
  }
  return { run, transport };
}

module.exports = { createFleetPlanner, fleetMenu, decodeChoice };
