'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const { createBoardingTacticalService } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/boarding/boarding-tactical-service.ts'
);
const { boardingHexDistance } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/boarding/boarding-geometry.ts'
);

const options = {
  seed: 21,
  mapId: 'bulkhead-door',
  playerUnits: [{ id: 'alpha', name: 'Alpha', team: 'player' }],
  enemyUnits: [{ id: 'hostile', name: 'Hostile', team: 'enemy' }],
};

const service = createBoardingTacticalService(options);
const control = createBoardingTacticalService(options);
const events = [];
service.setPresentationSink((event) => events.push(event));
const destination = Object.entries(service.reachable('alpha')).find(([, cost]) => cost === 2);
assert(destination);
const [q, r] = destination[0].split(',').map(Number);
assert.equal(service.move('alpha', { q, r }), true);
assert.equal(control.move('alpha', { q, r }), true);
assert.equal(events.length, 2);
assert(events.every((event) => event.kind === 'move' && event.unitId === 'alpha'));
assert(events.every((event) => boardingHexDistance(event.from, event.to) === 1));
assert.deepEqual(events[0].to, events[1].from);
assert.deepEqual(events[1].to, { q, r });
assert.deepEqual(service.getSnapshot(), control.getSnapshot());
assert.equal(service.move('alpha', { q: -1, r: -1 }), false);
assert.equal(events.length, 2);
service.setPresentationSink(null);
assert.deepEqual(service.getSnapshot(), control.getSnapshot());

console.log('PASS boarding presentation preserves authoritative movement and snapshots');
