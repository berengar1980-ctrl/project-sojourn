import { spawn, type ChildProcess } from 'node:child_process';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import {
  localUrl,
  listLocalModels,
  listGroqModels,
  validateGroqKey,
} from '../../scripts/sojourn-ollama-transport.cjs';

export function parseOllamaConfig(value: unknown) {
  const data = value as { ollama?: unknown; model?: unknown } | null;
  if (!data || typeof data.ollama !== 'string') throw new Error('Ungültige Ollama-Adresse.');
  if (data.model !== 'qwen3:4b' && data.model !== 'qwen3:8b')
    throw new Error('Nicht unterstütztes Ollama-Modell.');
  return { ollama: localUrl(data.ollama), model: data.model };
}

export async function discoverOllama(value: unknown) {
  const config = parseOllamaConfig(value);
  return { models: await listLocalModels(config.ollama, AbortSignal.timeout(10000)) };
}

export function parsePlannerConfig(value: unknown, key?: string) {
  const data = value as { provider?: unknown; model?: unknown } | null;
  if (data?.provider === 'groq') {
    if (data.model !== 'openai/gpt-oss-120b' && data.model !== 'openai/gpt-oss-20b')
      throw new Error('Nicht unterstütztes Groq-Modell.');
    return { provider: 'groq' as const, model: data.model, key: validateGroqKey(key), ollama: '' };
  }
  if (data?.provider !== undefined && data.provider !== 'ollama')
    throw new Error('Unbekannter KI-Anbieter.');
  return { provider: 'ollama' as const, ...parseOllamaConfig(value), key: '' };
}

export async function discoverGroq(value: unknown, key: string) {
  const config = parsePlannerConfig(value, key);
  if (config.provider !== 'groq') throw new Error('Groq auswählen.');
  return listGroqModels(config.key, AbortSignal.timeout(10000));
}

type ProcessPhase = 'idle' | 'running' | 'finished' | 'error' | 'cancelled';

export function createOllamaProcess(spawnProcess: typeof spawn = spawn) {
  let child: ChildProcess | null = null;
  let phase: ProcessPhase = 'idle';
  let started = 0;
  let elapsed = 0;
  let lines: string[] = [];
  function log(message: string) {
    lines.push(new Date().toISOString().slice(11, 19) + ' · ' + message.slice(0, 4000));
    if (lines.length > 200) lines.shift();
  }
  function status() {
    return {
      phase,
      busy: child !== null,
      elapsedSeconds: child ? Math.round((Date.now() - started) / 1000) : elapsed,
      lines: [...lines],
    };
  }
  function start(value: unknown, bridge: string, token: string, groqKey?: string) {
    if (child) throw new Error('Ein KI-Planer läuft bereits.');
    const config = parsePlannerConfig(value, groqKey);
    lines = [];
    started = Date.now();
    elapsed = 0;
    phase = 'running';
    log('Starte ' + config.provider + '-Planer: ' + config.ollama + ' · ' + config.model);
    const processRef = spawnProcess(
      process.execPath,
      [
        resolve('scripts/sojourn-ollama-plan.cjs'),
        '--provider',
        config.provider,
        ...(config.provider === 'ollama' ? ['--ollama', config.ollama] : []),
        '--bridge',
        bridge,
        '--model',
        config.model,
      ],
      {
        env: { ...process.env, SOJOURN_AI_TOKEN: token, GROQ_API_KEY: config.key },
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );
    child = processRef;
    for (const stream of [processRef.stdout, processRef.stderr]) {
      if (stream)
        createInterface({ input: stream }).on('line', (line) =>
          log(config.key ? line.split(config.key).join('[API-Key entfernt]') : line)
        );
    }
    processRef.once('error', (error) => {
      if (phase !== 'cancelled') phase = 'error';
      log(error.message);
    });
    processRef.once('close', (code) => {
      if (phase === 'running') phase = code === 0 ? 'finished' : 'error';
      elapsed = Math.round((Date.now() - started) / 1000);
      child = null;
      log('Planer beendet (' + phase + ', Exit ' + code + ')');
    });
    return status();
  }
  function cancel() {
    if (child) {
      phase = 'cancelled';
      log('Planung / Beobachtung abgebrochen.');
      child.kill();
    }
    return status();
  }
  return { start, status, cancel };
}
