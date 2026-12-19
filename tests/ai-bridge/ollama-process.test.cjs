'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { createOllamaProcess, parseOllamaConfig, parsePlannerConfig } =
  loadStandaloneTypeScriptModule(root, 'tools/sojourn-ai-bridge/ollama-process.ts');
const {
  listLocalModels,
  createAgentTransport,
} = require('../../scripts/sojourn-ollama-transport.cjs');
const config = { ollama: 'http://192.168.178.51:11434', model: 'qwen3:8b' };

async function checkModels() {
  const mockFetch = async (url, init) => {
    assert.equal(url, config.ollama + '/api/tags');
    assert.equal(init.redirect, 'error');
    return {
      ok: true,
      json: async () => ({
        models: [
          { name: 'qwen3:8b' },
          { name: 'qwen3:4b', remote_host: 'https://remote.invalid' },
          { name: 'unknown:latest' },
        ],
      }),
    };
  };
  assert.deepEqual(await listLocalModels(config.ollama, AbortSignal.timeout(1000), mockFetch), [
    'qwen3:8b',
  ]);
}

function checkProcess() {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.kill = () => {
    child.stdout.end();
    child.stderr.end();
    child.emit('close', null);
    return true;
  };
  const planner = createOllamaProcess((command, args, options) => {
    assert.equal(command, process.execPath);
    assert(args[0].endsWith('sojourn-ollama-plan.cjs'));
    assert(args.includes(config.ollama));
    assert(args.includes(config.model));
    assert(!args.includes('private-token'));
    assert.equal(options.env.SOJOURN_AI_TOKEN, 'private-token');
    assert.equal(options.windowsHide, true);
    assert(!options.shell);
    return child;
  });
  assert.equal(planner.status().phase, 'idle');
  assert.deepEqual(parseOllamaConfig(config), config);
  assert.throws(() => parseOllamaConfig({ ...config, ollama: 'http://example.com' }));
  assert.throws(() => parseOllamaConfig({ ...config, model: '--help' }));
  const start = () => planner.start(config, 'http://localhost:5173/__sojourn/ai', 'private-token');
  assert.equal(start().busy, true);
  assert.throws(start, /bereits/);
  child.stdout.write('KI Schritt 1\n');
  assert(planner.status().lines.some((line) => line.includes('KI Schritt 1')));
  assert.equal(planner.cancel().phase, 'cancelled');
  assert.equal(planner.status().busy, false);
  assert(!planner.status().lines.join('\n').includes('private-token'));
}

async function checkGroq() {
  const key = 'gsk_fake_test_key_123456';
  const model = 'openai/gpt-oss-120b';
  const headers = new Headers({
    'x-ratelimit-remaining-requests': '99',
    'x-ratelimit-remaining-tokens': '7000',
    'x-ratelimit-limit-tokens': '10000',
    'x-ratelimit-reset-tokens': '0s',
  });
  assert.throws(() => parsePlannerConfig({ provider: 'groq', model }, 'invalid'));
  assert.equal(parsePlannerConfig({ provider: 'groq', model }, key).model, model);
  let retryAfter = null;
  let badRequest = false;
  const transport = createAgentTransport({
    provider: 'groq',
    groqKey: key,
    model,
    bridge: 'http://localhost:5173/__sojourn/ai',
    token: 'bridge-token',
    fetchImpl: async (url, init) => {
      assert.equal(init.redirect, 'error');
      if (url.endsWith('/health'))
        return { ok: true, json: async () => ({ connected: true, protocol: 1 }) };
      assert(url.startsWith('https://api.groq.com/openai/v1/'));
      assert.equal(init.headers.Authorization, 'Bearer ' + key);
      if (url.endsWith('/models'))
        return { ok: true, headers, json: async () => ({ data: [{ id: model }] }) };
      if (retryAfter !== null) {
        const value = retryAfter;
        retryAfter = null;
        return { ok: false, status: 429, headers: new Headers({ 'retry-after': value }) };
      }
      if (badRequest)
        return {
          ok: false,
          status: 400,
          json: async () => ({
            error: { code: 'json_validate_failed', message: 'Invalid JSON ' + key },
          }),
        };
      const body = JSON.parse(init.body);
      assert.equal(body.model, model);
      assert.equal(body.response_format.json_schema.strict, true);
      assert.deepEqual(body.response_format.json_schema.schema.properties.choice.enum, ['READY']);
      return {
        ok: true,
        headers,
        json: async () => ({
          choices: [{ finish_reason: 'stop', message: { content: '{"choice":"READY"}' } }],
          usage: { total_tokens: 123 },
        }),
      };
    },
  });
  const signal = AbortSignal.timeout(5000);
  await transport.connect(signal);
  const askReady = () =>
    transport.ask(
      [],
      { type: 'object', properties: { choice: { type: 'string', enum: ['READY'] } } },
      { temperature: 0.1 },
      signal
    );
  const answer = await askReady();
  assert.equal(answer.usage.total_tokens, 123);
  assert.equal(answer.limits.requestsRemaining, '99');
  assert.equal(answer.limits.tokensReset, '0s');
  assert(!JSON.stringify(answer).includes(key));
  retryAfter = '0';
  const retried = await askReady();
  assert.equal(retried.content, '{"choice":"READY"}');
  retryAfter = '7200';
  await assert.rejects(
    transport.ask([], { type: 'object' }, { temperature: 0.1 }, signal),
    (error) => error.code === 'GROQ_QUOTA' && /Kontingent erreicht.*7200/.test(error.message)
  );
  headers.set('x-ratelimit-remaining-tokens', '1');
  await askReady();
  headers.set('x-ratelimit-remaining-tokens', '7000');
  await askReady();
  badRequest = true;
  await assert.rejects(
    transport.ask([], { type: 'object' }, { temperature: 0.1 }, signal),
    (error) =>
      error.code === 'GROQ_MODEL_OUTPUT' &&
      error.message.includes('Invalid JSON [redacted]') &&
      !error.message.includes(key)
  );
}

async function checkGroqQuota() {
  const headers = new Headers({
    'x-ratelimit-remaining-requests': '99',
    'x-ratelimit-remaining-tokens': '1',
    'x-ratelimit-limit-tokens': '10000',
    'x-ratelimit-reset-tokens': '1m2.5s',
  });
  let calls = 0;
  const transport = createAgentTransport({
    provider: 'groq',
    groqKey: 'gsk_fake_test_key_123456',
    model: 'openai/gpt-oss-120b',
    bridge: 'http://localhost:5173/__sojourn/ai',
    token: 'bridge-token',
    fetchImpl: async () => {
      calls++;
      return {
        ok: true,
        headers,
        json: async () => ({
          choices: [{ finish_reason: 'stop', message: { content: '{}' } }],
        }),
      };
    },
  });
  const ask = (signal) => transport.ask([], { type: 'object' }, { temperature: 0.1 }, signal);
  await ask(AbortSignal.timeout(1000));
  await assert.rejects(ask(AbortSignal.timeout(20)), { name: 'AbortError' });
  assert.equal(calls, 1, 'No provider request while token quota is resetting');
}

async function checkGroqRetryBudget() {
  let calls = 0;
  const transport = createAgentTransport({
    provider: 'groq',
    groqKey: 'gsk_fake_test_key_123456',
    model: 'openai/gpt-oss-120b',
    bridge: 'http://localhost:5173/__sojourn/ai',
    token: 'bridge-token',
    fetchImpl: async () => {
      calls++;
      return { ok: false, status: 429, headers: new Headers({ 'retry-after': '0' }) };
    },
  });
  await assert.rejects(
    transport.ask([], { type: 'object' }, { temperature: 0.1 }, AbortSignal.timeout(5000)),
    { code: 'GROQ_QUOTA' }
  );
  assert.equal(calls, 4, 'Initial request plus three retries');
}

checkProcess();
checkModels()
  .then(checkGroq)
  .then(checkGroqQuota)
  .then(checkGroqRetryBudget)
  .then(() => console.log('PASS integrated planner process, cancellation and local models'))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
