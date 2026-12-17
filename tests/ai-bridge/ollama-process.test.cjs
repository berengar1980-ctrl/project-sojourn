'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { createOllamaProcess, parseOllamaConfig } = loadStandaloneTypeScriptModule(
  root,
  'tools/sojourn-ai-bridge/ollama-process.ts'
);
const { listLocalModels } = require('../../scripts/sojourn-ollama-transport.cjs');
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

checkProcess();
checkModels()
  .then(() => console.log('PASS integrated planner process, cancellation and local models'))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
