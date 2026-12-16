'use strict';

const { parseArgs } = require('node:util');
const { createInterface } = require('node:readline/promises');
const { setTimeout: delay } = require('node:timers/promises');
const { createObserver } = require('./sojourn-ollama-agent.cjs');

function options() {
  const { values } = parseArgs({
    options: {
      ollama: { type: 'string', default: 'http://localhost:11434' },
      bridge: { type: 'string', default: 'http://localhost:5173/__sojourn/ai' },
      model: { type: 'string', default: 'qwen3:4b' },
      interval: { type: 'string', default: '10' },
      once: { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
  });
  const interval = Number(values.interval);
  if (!Number.isFinite(interval) || interval < 5 || interval > 600)
    throw new Error('Interval must be 5–600 seconds');
  return { ...values, interval };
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

function logEvent(event) {
  if (event.observation) {
    console.log('Sojourn → KI:', JSON.stringify(event.observation));
  } else {
    console.log(
      event.model,
      (event.seconds || 0).toFixed(2) + 's',
      event.action,
      event.tools ?? event.report
    );
  }
}

async function main() {
  const config = options();
  if (config.help) {
    console.log(
      'npm run ai:observe -- --ollama http://192.168.178.51:11434 --model qwen3:4b [--once]'
    );
    return;
  }
  const token = await requestToken();
  const observer = createObserver({ ...config, token });
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once('SIGINT', stop);
  try {
    await observer.connect(controller.signal);
    console.log('Sojourn und Ollama verbunden. Nur Lesezugriff. Strg+C beendet den Agenten.');
    do {
      await observer.observe(controller.signal, logEvent);
      if (config.once) break;
      await delay(config.interval * 1000, undefined, { signal: controller.signal });
    } while (!controller.signal.aborted);
  } catch (error) {
    if (!controller.signal.aborted) throw error;
  } finally {
    process.removeListener('SIGINT', stop);
  }
}

main().catch((error) => {
  console.error('Ollama-Beobachter beendet:', error.message);
  process.exitCode = 1;
});
