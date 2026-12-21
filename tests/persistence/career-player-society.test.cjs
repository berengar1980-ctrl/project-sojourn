'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { createSmugglingService } = load('src/systems/economy/smuggling-service.ts');
const { createTradeCharterService } = load('src/systems/economy/trade-charter-service.ts');
const { createFactionReputationService } = load(
  'src/systems/reputation/faction-reputation-service.ts'
);
const { captureCareerPlayerSociety, stageCareerPlayerSociety } = load(
  'src/systems/persistence/career-player-society.ts'
);

const player = { credits: 100000, cargo: {} };
const original = {
  charter: createTradeCharterService(player),
  smuggling: createSmugglingService(player, []),
  reputation: createFactionReputationService(['directorate', 'pirates']),
};
assert(original.reputation.change('pirates', -10));
original.smuggling.state.suspicion = 43;
assert.equal(original.smuggling.deferIntel(21), true);
original.smuggling.state.hiddenHoldIntel = true;
original.smuggling.recordRegionalSale('port', 'narcotics', 10);
const saved = captureCareerPlayerSociety(original);
const credits = player.credits;
const next = stageCareerPlayerSociety(
  JSON.parse(JSON.stringify(saved)),
  player,
  [],
  ['test-ship'],
  ['directorate', 'pirates']
);
assert.deepEqual(captureCareerPlayerSociety(next), saved);
assert.equal(player.credits, credits, 'restore must not pay charter fees');
assert.equal(next.reputation.score('pirates'), -10);
assert.equal(next.smuggling.state.hiddenHoldIntelDeferred, true);
assert.equal(
  next.smuggling.illegalPricePressure('port'),
  original.smuggling.illegalPricePressure('port')
);
next.smuggling.recordRegionalSeizure('port', 10);
assert(
  next.smuggling.illegalPricePressure('port') < original.smuggling.illegalPricePressure('port')
);
const migrated = stageCareerPlayerSociety(
  saved,
  player,
  [],
  ['test-ship'],
  ['directorate', 'pirates', 'veylan', 'mercator']
);
assert.equal(migrated.reputation.score('veylan'), 0);
assert.equal(migrated.reputation.score('mercator'), 0);
assert.equal(migrated.reputation.score('pirates'), -10);
next.smuggling.state.suspicion = 80;
assert.equal(original.smuggling.state.suspicion, 43);
const broken = JSON.parse(JSON.stringify(saved));
broken.reputation.scores.pirates = 300;
assert.throws(
  () => stageCareerPlayerSociety(broken, player, [], ['test-ship'], ['directorate', 'pirates']),
  /reputation/
);
console.log(
  'PASS player society: faction reputation, charter and smuggling resume without charges'
);

const factionIds = ['terran_directorate', 'free_traders', 'corsairs', 'veylan', 'mercator'];
const legacy = {
  ...saved,
  reputation: {
    scores: Object.fromEntries(factionIds.map((id) => [id, id === 'corsairs' ? 45 : 0])),
  },
};
const migratedCorsairs = stageCareerPlayerSociety(
  legacy,
  player,
  [],
  ['test-ship'],
  [...factionIds, 'pirates', 'pirates2']
);
assert.equal(migratedCorsairs.reputation.score('pirates'), 45);
assert.equal(migratedCorsairs.reputation.score('pirates2'), 45);
assert.equal(migratedCorsairs.smuggling.underworldReputation('blackjaw-outpost'), 45);
migratedCorsairs.reputation.change('pirates', -10);
assert.equal(migratedCorsairs.reputation.score('pirates2'), 45);
