'use strict';
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { sojournAiBridgePlugin } = loadStandaloneTypeScriptModule(
  root,
  'tools/sojourn-ai-bridge/server.ts'
);

async function checkPlanning(browser, external, browserToken, accessToken) {
  const request = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'hulls', offset: 0 }),
  };
  assert.equal((await external('/planning', '', request)).status, 401);
  const pending = external('/planning', accessToken, request);
  let job = null;
  for (let i = 0; i < 10 && !job; i++) {
    job = await (await browser('/poll', browserToken)).json();
    if (!job) await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.equal(job.kind, 'planning');
  assert.deepEqual(job.payload, { action: 'hulls', offset: 0 });
  assert.equal(
    (await browser('/reply', browserToken, { id: job.id, ok: true, data: { items: [] } })).status,
    200
  );
  assert.deepEqual(await (await pending).json(), { items: [] });
}

async function run() {
  let middleware;
  const server = http.createServer((request, response) =>
    middleware(request, response, () => {
      response.writeHead(404);
      response.end();
    })
  );
  sojournAiBridgePlugin().configureServer({
    middlewares: {
      use: (fn) => {
        middleware = fn;
      },
    },
    httpServer: server,
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const base = origin + '/__sojourn/ai';
  const browser = (route, auth, payload = {}) =>
    fetch(base + route, {
      method: 'POST',
      headers: {
        origin,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
        ...(auth ? { authorization: 'Bearer ' + auth } : {}),
      },
      body: JSON.stringify(payload),
    });
  const external = (route, auth, options = {}) =>
    fetch(base + route, {
      ...options,
      headers: { ...(options.headers ?? {}), ...(auth ? { authorization: 'Bearer ' + auth } : {}) },
    });
  try {
    assert.equal((await external('/ollama-models', '', { method: 'POST' })).status, 403);
    assert.equal(
      (await browser('/ollama-models', '', { ollama: 'http://example.com', model: 'qwen3:8b' }))
        .status,
      400
    );
    assert.equal((await browser('/planner-start')).status, 401);
    assert.equal((await (await external('/health')).json()).connected, false);
    assert.equal((await external('/state')).status, 401);
    assert.equal((await external('/activate', '', { method: 'POST' })).status, 403);
    const activation = await browser('/activate');
    assert.equal(activation.status, 200);
    const { browserToken, accessToken } = await activation.json();
    assert.notEqual(browserToken, accessToken);
    assert.equal((await external('/state', browserToken)).status, 401);
    assert.equal(
      (await external('/state', accessToken, { headers: { origin: 'https://evil.invalid' } }))
        .status,
      401
    );
    assert.equal((await browser('/poll', accessToken)).status, 401);
    assert.equal((await browser('/activate')).status, 409);
    const pending = external('/state', accessToken);
    let job = null;
    for (let i = 0; i < 10 && !job; i++) {
      job = await (await browser('/poll', browserToken)).json();
      if (!job) await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.equal(job.kind, 'state');
    assert.equal(await (await browser('/poll', browserToken)).json(), null, 'one delivery only');
    assert.equal((await external('/catalog', accessToken)).status, 409);
    assert.equal(
      (await browser('/reply', browserToken, { id: 'bad', ok: true, data: {} })).status,
      409
    );
    assert.equal(
      (await browser('/reply', browserToken, { id: job.id, ok: true, data: { hello: 'Sojourn' } }))
        .status,
      200
    );
    assert.deepEqual(await (await pending).json(), { hello: 'Sojourn' });
    await checkPlanning(browser, external, browserToken, accessToken);
    assert.equal((await browser('/planner-start', browserToken)).status, 403);
    assert.equal((await browser('/deactivate', browserToken)).status, 200);
    assert.equal((await external('/state', accessToken)).status, 401);
    const integrated = await (await browser('/activate', '', { integrated: true })).json();
    assert.equal(integrated.accessToken, '');
    assert.equal((await browser('/planner-status', integrated.browserToken)).status, 200);
    assert.equal(
      (
        await browser('/planner-start', integrated.browserToken, {
          ollama: 'http://8.8.8.8',
          model: 'qwen3:8b',
        })
      ).status,
      400
    );
    assert.equal((await browser('/planner-cancel', integrated.browserToken)).status, 200);
    assert.equal((await browser('/deactivate', integrated.browserToken)).status, 200);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}
run()
  .then(() =>
    console.log(
      'PASS loopback HTTP bridge, explicit activation, isolated credentials, single delivery and revocation'
    )
  )
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
