'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const flush = () => new Promise((resolve) => setImmediate(resolve));

class Element {
  constructor() {
    this.children = [];
    this.events = new Map();
    this.classList = { toggle() {} };
  }
  append(...children) {
    this.children.push(...children);
  }
  setAttribute() {}
  addEventListener(name, callback) {
    this.events.set(name, callback);
  }
  remove() {}
  click() {
    return this.events.get('click')();
  }
}

function registry() {
  const tools = new Map();
  return {
    tools,
    async registerTool(tool, { signal }) {
      assert(!tools.has(tool.name), 'no duplicate registrations');
      tools.set(tool.name, tool);
      signal.addEventListener('abort', () => tools.delete(tool.name), { once: true });
    },
  };
}

async function pagedRead() {
  const { createWebMcpDataReader } = load('src/ui/ai-bridge/webmcp-data.ts');
  const controller = new AbortController();
  const live = { battle: { log: 'x'.repeat(11999) + '🚀'.repeat(6000), steps: [1, 2, 3] } };
  const read = createWebMcpDataReader(() => live, controller.signal);
  const first = read('diagnostics', { path: ['battle', 'log'] });
  assert(first.nextOffset);
  live.battle.log = 'different current battle';
  let output = first.jsonChunk;
  let next = first.nextOffset;
  while (next !== null) {
    const page = read('diagnostics', {
      captureId: first.captureId,
      path: ['battle', 'log'],
      offset: next,
    });
    output += page.jsonChunk;
    next = page.nextOffset;
  }
  assert.equal(JSON.parse(output), 'x'.repeat(11999) + '🚀'.repeat(6000));
  const detached = read('diagnostics', { captureId: first.captureId, path: ['battle', 'steps'] });
  assert.deepEqual(detached.value, [1, 2, 3]);
  live.battle.steps.push(4);
  assert.deepEqual(detached.value, [1, 2, 3]);
  assert.throws(() => read('diagnostics', { path: ['constructor'] }), /not found/);
  assert.throws(() => read('diagnostics', { offset: 1 }), /captureId/);
  assert.throws(() => read('diagnostics', { captureId: first.captureId }), /expired/);
  controller.abort();
  assert.throws(() => read('diagnostics', {}), /disabled/);
}

async function clientIntegration() {
  const modelContext = registry();
  global.document = { modelContext, createElement: () => new Element() };
  global.window = { location: { search: '' }, addEventListener() {}, removeEventListener() {} };
  global.fetch = async (url) => ({
    ok: true,
    json: async () =>
      url.endsWith('/activate')
        ? { browserToken: 'browser-test-token', accessToken: 'controller-test-token' }
        : null,
  });
  const commands = [];
  const { createAiBridgeClient } = load('src/ui/ai-bridge/bridge-client.ts');
  const client = createAiBridgeClient((job) => {
    if (job.kind === 'command') commands.push(job.payload);
    return { kind: job.kind, setup: { budget: 20000000 } };
  });
  const [toggle, writeLabel, , , siteStatus] = client.element.children;
  const [write] = writeLabel.children;
  assert.equal(modelContext.tools.size, 0, 'disabled bridge exposes no tools');
  try {
    await toggle.click();
    await flush();
    assert.equal(modelContext.tools.size, 5);
    assert.match(siteStatus.textContent, /5 Site Tools bereit/);
    const getState = modelContext.tools.get('sojourn_read_state');
    const diagnostics = modelContext.tools.get('sojourn_read_diagnostics');
    const configure = modelContext.tools.get('sojourn_configure_fleet');
    const control = modelContext.tools.get('sojourn_control_battle');
    assert.equal(getState.annotations.readOnlyHint, true);
    assert.equal(control.annotations.readOnlyHint, false);
    const captured = await getState.execute({});
    assert.equal(captured.value.setup.budget, 20000000);
    assert.deepEqual((await diagnostics.execute({})).value.browserErrors, []);
    await assert.rejects(control.execute({ action: 'start' }), /Lesezugriff/);
    await assert.rejects(configure.execute({}), /Lesezugriff/);
    assert.deepEqual(commands, []);
    write.checked = true;
    await configure.execute({ budget: 20000000 });
    await control.execute({ action: 'start' });
    await assert.rejects(control.execute({ action: 'configure' }), /Unsupported/);
    assert.deepEqual(commands, [
      { action: 'configure', setup: { budget: 20000000 } },
      { action: 'start' },
    ]);
    write.checked = false;
    await assert.rejects(control.execute({ action: 'pause' }), /Lesezugriff/);
    await toggle.click();
    assert.equal(modelContext.tools.size, 0);
    await assert.rejects(getState.execute({ captureId: captured.captureId }), /disabled/);
    await assert.rejects(control.execute({ action: 'resume' }), /disabled/);
    await toggle.click();
    await flush();
    assert.equal(modelContext.tools.size, 5);
    assert.notEqual(modelContext.tools.get('sojourn_read_state'), getState);
    await assert.rejects(control.execute({ action: 'resume' }), /disabled/);
  } finally {
    client.destroy();
  }
  assert.equal(modelContext.tools.size, 0);
}

async function legacyRegistry() {
  const { createWebMcpBridge } = load('src/ui/ai-bridge/webmcp-bridge.ts');
  const tools = new Map();
  const legacy = {
    async registerTool(tool) {
      assert(!tools.has(tool.name));
      tools.set(tool.name, tool);
    },
    unregisterTool(name) {
      tools.delete(name);
    },
  };
  const bridge = createWebMcpBridge(() => ({ ok: true }), legacy);
  assert.equal(await bridge.start(), 5);
  const stale = tools.get('sojourn_read_state');
  bridge.stop();
  await assert.rejects(stale.execute({}), /disabled/);
  assert.equal(await bridge.start(), 5);
  assert.equal(tools.size, 5);
  bridge.stop();
  await flush();
  assert.equal(tools.size, 0);
}

async function noBrowserGlobals() {
  // Node 20 has no navigator. The optional browser context must be a no-op.
  const descriptors = new Map(
    ['document', 'navigator', 'window'].map((name) => [
      name,
      Object.getOwnPropertyDescriptor(globalThis, name),
    ])
  );
  for (const name of descriptors.keys()) Reflect.deleteProperty(globalThis, name);
  try {
    const { createWebMcpBridge } = load('src/ui/ai-bridge/webmcp-bridge.ts');
    const bridge = createWebMcpBridge(() => ({}));
    assert.equal(await bridge.start(), 0);
    bridge.stop();
  } finally {
    for (const [name, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    }
  }
}

async function run() {
  await noBrowserGlobals();
  await pagedRead();
  await clientIntegration();
  await legacyRegistry();
  console.log(
    'PASS WebMCP paginated captures, native page registration and shared access revocation'
  );
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
