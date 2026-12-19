'use strict';

const { parseArgs } = require('node:util');
const { createInterface } = require('node:readline/promises');
const { setTimeout: delay } = require('node:timers/promises');
const { openExperienceDb, DEFAULT_DB } = require('./sojourn-ai-memory.cjs');
const { createFleetPlanner } = require('./sojourn-ollama-planner.cjs');
const { completedBattle } = require('./sojourn-ai-battle-result.cjs');

function options() {
  const { values } = parseArgs({
    options: {
      provider: { type: 'string', default: 'ollama' },
      ollama: { type: 'string', default: 'http://localhost:11434' },
      bridge: { type: 'string', default: 'http://localhost:5173/__sojourn/ai' },
      model: { type: 'string', default: 'qwen3:8b' },
      database: { type: 'string', default: DEFAULT_DB },
      'plan-only': { type: 'boolean', default: false },
      collect: { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
  });
  if (values.provider === 'groq' && values.model === 'qwen3:8b')
    values.model = 'openai/gpt-oss-120b';
  return values;
}

async function requestToken() {
  if (process.env.SOJOURN_AI_TOKEN) return process.env.SOJOURN_AI_TOKEN;
  const input = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await input.question('Lokalen AI-Bridge-Token aus Sojourn einfügen: ')).trim();
  } finally {
    input.close();
  }
}

function logQuota(event) {
  if (event.usage)
    console.log(
      'Tokenverbrauch (Schritt):',
      event.usage.total_tokens ?? '–',
      '· Input:',
      event.usage.prompt_tokens ?? '–',
      '· Output:',
      event.usage.completion_tokens ?? '–'
    );
  if (event.limits)
    console.log(
      'Groq-Kontingent:',
      event.limits.requestsRemaining ?? '–',
      '/',
      event.limits.requestsLimit ?? '–',
      'Anfragen/Tag ·',
      event.limits.tokensRemaining ?? '–',
      '/',
      event.limits.tokensLimit ?? '–',
      'Token/Minute'
    );
}

function logPlanning(event) {
  if (event.decision) {
    console.log(
      'KI Schritt',
      event.step,
      (event.seconds || 0).toFixed(1) + 's',
      JSON.stringify(event.decision)
    );
    logQuota(event);
  } else if (event.waitingForModel)
    console.log(
      'Warte auf KI · Schritt ' +
        event.step +
        ' · Timeout ' +
        event.timeoutSeconds +
        's · ' +
        event.promptCharacters +
        ' Zeichen Flottendaten'
    );
  else if (event.checkpoint)
    console.log(
      'READY: ' +
        event.ships +
        ' Schiffe, ' +
        event.cost +
        ' CR. Kampf kann jetzt gestartet werden.'
    );
  else if (event.fleetProgress)
    console.log(
      'Flotte:',
      event.ships,
      'Schiffe ·',
      event.cost,
      'CR · Restbudget',
      event.remaining,
      'CR'
    );
  else if (event.refit)
    console.log(
      'Umbau Schiff',
      event.refit.shipIndex + 1,
      event.refit.type,
      'Slot',
      event.refit.slot + 1,
      '·',
      event.alternatives,
      'zulässige Alternativen'
    );
  else if (event.preparedCandidates) {
    console.log(
      'Sojourn: ' + event.preparedCandidates.length + ' geprüfte Schiffsentwürfe zur Auswahl.'
    );
    for (const candidate of event.preparedCandidates)
      console.log('Entwurf', candidate.previewId, JSON.stringify(candidate));
  } else if (event.preview)
    console.log(
      'Vorschau',
      event.preview.previewId,
      event.preview.cost,
      'CR',
      JSON.stringify(event.preview.flightBench)
    );
  else if (event.context)
    console.log(
      'Kampfbedingungen:',
      JSON.stringify(event.context),
      'Passende Erfahrungen:',
      event.memories
    );
  else if (event.error) console.warn('Korrektur nötig:', event.error);
  else console.log('Sojourn:', JSON.stringify(event));
}

async function observeResult(transport, memory, planId, signal) {
  console.log(
    'Starte den Kampf in Sojourn. Warte auf das echte Gefechtsergebnis (Strg+C zum Beenden).'
  );
  let seen = false;
  while (!signal.aborted) {
    const state = await transport.read('state', signal);
    if (state.battle) {
      if (planId && state.battle.aiPlan?.planId !== planId)
        throw new Error('Aktiver Kampf gehört nicht zum eingereichten KI-Entwurf');
      planId = state.battle.aiPlan?.planId;
      if (!planId) throw new Error('Aktiver Kampf hat keinen KI-Entwurf');
      seen = true;
    }
    const battle = state.battle ?? (await transport.read('diagnostics', signal)).lastBattle;
    const target = planId ?? battle?.aiPlan?.planId;
    if (target) {
      const result = completedBattle(battle, target);
      if (result) {
        const inserted = memory.record(result);
        console.log(
          inserted ? 'Erfahrung gespeichert:' : 'Erfahrung war bereits gespeichert:',
          result.outcome,
          result.elapsed + 's'
        );
        return;
      }
    }
    if (seen && !state.battle)
      throw new Error('Kampf vor Ende verlassen; kein Lernergebnis gespeichert');
    await delay(5000, undefined, { signal });
  }
}

async function main() {
  const config = options();
  if (config.help) {
    console.log(
      'npm run ai:plan -- --ollama http://192.168.178.51:11434 [--model qwen3:8b] [--plan-only|--collect]'
    );
    return;
  }
  const memory = openExperienceDb(config.database);
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once('SIGINT', stop);
  try {
    const token = await requestToken();
    const planner = createFleetPlanner({ ...config, token }, memory);
    if (config.collect) {
      await planner.transport.connect(controller.signal);
      await observeResult(planner.transport, memory, undefined, controller.signal);
      return;
    }
    const plan = await planner.run(controller.signal, logPlanning);
    console.log(
      'Team B zusammengestellt:',
      plan.fleet.length,
      'Schiffe ·',
      plan.cost,
      '/',
      plan.budget,
      'CR. Rest:',
      plan.budget - plan.cost,
      'CR'
    );
    console.log(plan.rationale);
    if (!config['plan-only'])
      await observeResult(planner.transport, memory, plan.id, controller.signal);
  } catch (error) {
    if (!controller.signal.aborted) throw error;
  } finally {
    process.removeListener('SIGINT', stop);
    memory.close();
  }
}

main().catch((error) => {
  console.error('KI-Flottenplaner beendet:', error.message);
  process.exitCode = 1;
});
