'use strict';

const assert = require('node:assert/strict');
const {
  createObserver,
  decodeDecision,
  localUrl,
} = require('../../scripts/sojourn-ollama-agent.cjs');
const { projectObservation } = require('../../scripts/sojourn-ollama-observation.cjs');

const token = 'bridge-private-token';
const controller = new AbortController();
const signal = controller.signal;
const ship = { id: 'alpha', shieldHp: 25, shieldMaxHp: 100, hullHp: 70, hullMaxHp: 80 };
const enemy = { id: 'beta', shieldHp: 80, shieldMaxHp: 100, hullHp: 100, hullMaxHp: 100 };
const state = {
  mode: 'combat',
  battle: {
    seed: 1,
    map: 'empty',
    roster: [
      { setup: { id: 'alpha' }, team: 'a' },
      { setup: { id: 'beta' }, team: 'b' },
    ],
    fleet: {
      elapsedSeconds: 4,
      duels: [{ attacker: ship, defender: enemy, combatLog: [] }],
      supporters: [{ attacker: enemy, defender: ship, combatLog: [] }],
    },
    diagnostics: {
      firing: [
        {
          sourceId: 'alpha',
          targetId: 'beta',
          rangeMeters: 500,
          weapons: Array.from({ length: 22 }, () => ({
            id: 'rail',
            profile: { rangeMeters: 400 },
            schedulerStatus: 'out-of-range',
            telemetry: { shotsFired: 0 },
          })),
        },
      ],
    },
  },
  setup: { teams: [[{}], [{}]] },
  secretUnprojected: 'not sent to model',
};

function reply(json, status = 200) {
  return { ok: status === 200, status, json: async () => json };
}

function fixture(decisions, { connected = true, stateStatus = 200 } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/health')) return reply({ protocol: 1, connected });
    if (url.endsWith('/api/tags')) return reply({ models: [{ name: 'qwen3:4b' }] });
    if (url.endsWith('/state')) {
      assert.equal(init.headers.Authorization, 'Bearer ' + token);
      assert.equal(init.method, undefined);
      return reply(state, stateStatus);
    }
    assert(url.endsWith('/api/chat'), 'never issue command or arbitrary requests');
    assert.equal(init.headers.Authorization, undefined);
    const body = JSON.parse(init.body);
    assert.equal(body.think, false);
    assert.equal(body.stream, false);
    assert(body.format.properties.action.enum.includes('QUERY'));
    assert.equal(init.redirect, 'error');
    assert(!init.body.includes(token));
    assert(!init.body.includes('secretUnprojected'));
    return reply({
      message: { content: JSON.stringify(decisions.shift()) },
      done_reason: 'stop',
      total_duration: 1230000000,
    });
  };
  const observer = createObserver({
    ollama: 'http://192.168.178.51:11434',
    bridge: 'http://localhost:5173/__sojourn/ai',
    model: 'qwen3:4b',
    token,
    fetchImpl,
  });
  return { observer, calls };
}

const query = (...tools) => ({ action: 'QUERY', tools, report: '' });
const report = { action: 'REPORT', tools: [], report: 'Alpha hat weniger Schild-HP.' };

async function validCycle() {
  const { observer, calls } = fixture([query('get_ships', 'get_weapons'), report]);
  await observer.connect(signal);
  const logs = [];
  assert.equal(await observer.observe(signal, (event) => logs.push(event)), report.report);
  assert.equal(
    calls.filter(({ url }) => url.endsWith('/state')).length,
    2,
    'one state per query batch plus connection check'
  );
  const secondChat = calls.filter(({ url }) => url.endsWith('/api/chat'))[1];
  const observation = JSON.parse(JSON.parse(secondChat.init.body).messages.at(-1).content);
  assert.equal(observation.observedAtSeconds, 4);
  assert.equal(observation.results.get_ships.rows.length, 2, 'deduplicate native actors');
  assert.equal(observation.results.get_ships.rows[0][2], 25);
  assert.equal(observation.results.get_weapons.omitted, 2);
  assert(!('get_events' in observation.results), 'only provide selected data');
  assert.equal(logs.length, 3);
}

async function invalidCycles() {
  const premature = fixture([report]);
  await assert.rejects(premature.observer.observe(signal), /before requesting/);
  const repeated = fixture([query('get_ships'), query('get_ships')]);
  await assert.rejects(repeated.observer.observe(signal), /repeated/);
  const disabled = fixture([], { connected: false });
  await assert.rejects(disabled.observer.connect(signal), /Activate/);
  const revoked = fixture([query('get_battle')], { stateStatus: 401 });
  await assert.rejects(revoked.observer.observe(signal), /HTTP 401/);
  const command = fixture([{ action: 'COMMAND', tools: [], report: 'attack' }]);
  await assert.rejects(command.observer.observe(signal), /Invalid REPORT/);
  assert.equal(command.calls.length, 1, 'no fabricated command may trigger a game request');
}

function validation() {
  assert.throws(() => decodeDecision(JSON.stringify(query('execute_command'))), /Unknown/);
  assert.throws(() => decodeDecision(JSON.stringify({ ...report, extra: true })), /Unexpected/);
  assert.throws(() => localUrl('https://example.com:11434'), /plain HTTP/);
  assert.throws(() => localUrl('http://8.8.8.8:11434'), /local addresses/);
  assert.throws(() => localUrl('http://192.168.178.51:5173/__sojourn/ai', true), /local addresses/);
  assert.throws(() => localUrl('http://localhost:11434/api/chat'), /Unexpected/);
  assert.throws(() => projectObservation(state, ['constructor']), /Unsupported/);
  const projection = projectObservation(state, ['get_ships']);
  ship.shieldHp = 9;
  assert.equal(projection.results.get_ships.rows[0][2], 25, 'detached observation');
  ship.shieldHp = 25;
}

async function run() {
  validation();
  await validCycle();
  await invalidCycles();
  console.log(
    'PASS Ollama autonomous read-only queries, structured reports, bounded data and revocation'
  );
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
