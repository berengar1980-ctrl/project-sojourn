'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { createSectorNpcEconomyStates } = load('src/data/economy/sector-npc-economy.ts');
const { createNpcFleetEncounter } = load('src/systems/combat/career-fleet-encounter.ts');
const {
  resolveBackgroundCombats,
  finishPlayerCombat,
  joinBackgroundCombat,
  reportJoinedCustomsBoarding,
} = load('src/systems/combat/star-map-engagement-fleet-resolution.ts');
const { finishNpcCustomsPursuit } = load('src/systems/economy/npc-smuggling-inspection.ts');

function ships() {
  const npcs = createSectorNpcEconomyStates();
  const [patrol, secondPatrol] = npcs.filter((npc) => npc.job === 'patrol' && !npc.pirate);
  const smuggler = npcs.find((npc) => npc.smuggler);
  const pirate = npcs.find((npc) => npc.pirate);
  for (const npc of [patrol, secondPatrol, pirate]) npc.aggression = 100;
  return { patrol, secondPatrol, smuggler, pirate };
}

// Exercise real existing encounter recruitment: no customs-specific reinforcement;
// a pirate may join via usual hostility, and an out-of-range ship cannot join.
{
  const { patrol, secondPatrol, smuggler, pirate } = ships();
  const all = [patrol, secondPatrol, smuggler, pirate];
  const fleet = createNpcFleetEncounter(patrol, smuggler, all);
  const origin = { x: 0, y: 0 };
  fleet.joinNearby(origin, all, (ship) => (ship === pirate ? { x: 10000, y: 0 } : origin));
  assert.equal(fleet.members.has(secondPatrol.id), false, 'no special customs backup');
  assert.equal(fleet.members.has(pirate.id), false, 'a distant pirate cannot join');
  fleet.joinNearby(origin, all, () => origin);
  assert.equal(
    fleet.members.has(pirate.id),
    true,
    'existing pirate hostility may create a third party'
  );
  fleet.joinNearby(origin, all, () => origin);
  assert.equal(
    fleet.members.has(secondPatrol.id),
    true,
    'patrol may intervene against the pirate, not as customs backup'
  );
}

function result(a, b, winner, outcomeReason, aHull = 10, bHull = 10) {
  return {
    attacker: { id: a.id, hullHp: aHull },
    defender: { id: b.id, hullHp: bHull },
    winner,
    outcomeReason,
    lastEvent: 'test',
    arena: {},
  };
}

// Deterministic final snapshots represent the real fleet resolver after changing targets.
function scenario({
  createResults,
  escaped = [],
  destroyed = false,
  boarding = [],
  join = false,
  expected,
}) {
  const { patrol, smuggler, pirate } = ships();
  smuggler.cargo = { narcotics: 8 };
  smuggler.smugglingPursuit = {
    patrolId: patrol.id,
    resist: true,
    phase: 'combat',
    progress: { initialDistance: 200 },
    evidence: [{ id: 'narcotics', qty: 8 }],
  };
  const events = [];
  const settlements = [];
  const members = new Map([patrol, smuggler, pirate].map((npc) => [npc.id, npc]));
  if (destroyed) members.delete(smuggler.id);
  const models = createResults(patrol, smuggler, pirate);
  const model = models[0];
  const combat = { getSnapshot: () => model };
  const fleet = {
    members,
    combat,
    joinNearby() {},
    tick() {},
    joinPlayer: () => combat,
    fleet: {
      getActor: () => null,
      getSnapshot: () => ({
        duels: [model],
        supporters: models.slice(1),
        escapedShipIds: escaped.map((key) => ({ patrol, smuggler, pirate })[key].id),
      }),
      drainNpcBoardingResults: () => boarding.map((fn) => fn(patrol, smuggler, pirate)),
      isFinished: () => true,
    },
  };
  const entry = {
    first: patrol,
    second: smuggler,
    combat,
    fleet,
    customs: {
      resist: true,
      onFinished(outcome) {
        events.push(outcome);
        finishNpcCustomsPursuit(smuggler, outcome, (settled, details) =>
          settlements.push([settled, details])
        );
      },
    },
  };
  const runtime = {
    backgroundCombats: new Map([['customs', entry]]),
    options: {
      sectorNpcs: {
        npcs: [...members.values()],
        livePosition: () => ({ x: 0, y: 0 }),
        recoverFromCombat() {},
      },
      log() {},
      navigation: { stopPursuit() {} },
      getPlayerCombatant: () => ({ id: 'player' }),
    },
    finishedFieldDuels: [],
  };
  if (join) {
    assert.equal(joinBackgroundCombat(runtime, pirate, {}), true);
    assert.equal(runtime.backgroundCombats.size, 0);
    assert.equal(runtime.playerCustomsCombat, entry);
    reportJoinedCustomsBoarding(runtime, models[1]);
    reportJoinedCustomsBoarding(runtime, models[1]);
  } else resolveBackgroundCombats(runtime, 0.1);
  assert.equal(
    settlements.length,
    1,
    'settlement is exactly once even if two results report capture'
  );
  assert.equal(settlements[0][0], expected);
  assert.equal(smuggler.smugglingPursuit, undefined);
  assert.equal(smuggler.cargo.narcotics, expected === 'seized' ? undefined : 8);
  assert.equal(smuggler.smugglingConfiscated ?? 0, expected === 'seized' ? 8 : 0);
  assert(events.length > 0);
}

scenario({
  createResults: (p, s, r) => [
    result(p, r, 'attacker', 'destruction'),
    result(s, p, 'defender', 'surrender'),
  ],
  expected: 'seized',
});
scenario({
  createResults: (p, s, r) => [
    result(p, r, 'attacker', 'destruction'),
    result(r, s, 'attacker', 'boarding'),
  ],
  expected: 'interrupted',
});
scenario({
  createResults: (p, s) => [result(p, s, 'attacker', 'destruction', 10, 0)],
  destroyed: true,
  boarding: [(p, s) => result(p, s, 'attacker', 'destruction', 10, 0)],
  expected: 'interrupted',
});
scenario({
  createResults: (p, s) => [result(p, s, 'defender', 'escape')],
  escaped: ['patrol'],
  expected: 'escaped',
});
scenario({
  createResults: (p, s) => [result(p, s, 'attacker', 'escape')],
  escaped: ['smuggler'],
  expected: 'escaped',
});
scenario({
  createResults: (p, s, r) => [
    result(p, r, 'attacker', 'destruction'),
    result(p, s, 'attacker', 'boarding'),
  ],
  boarding: [(p, s) => result(p, s, 'attacker', 'boarding')],
  expected: 'seized',
});
scenario({
  createResults: (p, s, r) => [result(p, r, null, null), result(p, s, 'attacker', 'boarding')],
  join: true,
  expected: 'seized',
});

function playerLoss({ opponent, reason, hull, boardingOutcome, thirdParty, expected }) {
  const { patrol, pirate } = ships();
  const player = { id: 'player' };
  const model = result(player, opponent === 'patrol' ? patrol : pirate, 'defender', reason, hull);
  const combat = { getSnapshot: () => model };
  const members = new Map([[patrol.id, patrol], ...(thirdParty ? [[pirate.id, pirate]] : [])]);
  const captures = [];
  const runtime = {
    playerCombat: combat,
    playerEnemy: patrol,
    playerFleet: {
      members,
      fleet: {
        getActor: () => ({ hullHp: hull }),
        fieldActors: () => Array.from({ length: thirdParty ? 3 : 2 }),
        hasEscaped: () => false,
        getSnapshot: () => ({ duels: [model], escapedShipIds: [] }),
      },
    },
    options: {
      onPlayerCombatEnded: (id, captured) => captures.push([id, captured]),
      sectorNpcs: { recoverFromCombat() {} },
      navigation: { recoverToNearestDock: () => ({ currentLocationId: 'haven' }) },
      log() {},
    },
  };
  finishPlayerCombat(runtime, boardingOutcome);
  assert.deepEqual(captures, [[patrol.id, expected]]);
}
playerLoss({ opponent: 'patrol', reason: 'surrender', hull: 5, thirdParty: true, expected: true });
playerLoss({ opponent: 'pirate', reason: 'surrender', hull: 5, thirdParty: true, expected: false });
playerLoss({
  opponent: 'pirate',
  reason: 'destruction',
  hull: 0,
  thirdParty: true,
  expected: false,
});
playerLoss({
  opponent: 'patrol',
  reason: 'destruction',
  hull: 0,
  thirdParty: true,
  expected: false,
});
playerLoss({
  opponent: 'patrol',
  reason: 'destruction',
  hull: 0,
  thirdParty: false,
  expected: true,
});
playerLoss({
  opponent: 'pirate',
  reason: 'boarding',
  hull: 5,
  boardingOutcome: 'enemy_win',
  thirdParty: true,
  expected: false,
});
playerLoss({
  opponent: 'patrol',
  reason: 'boarding',
  hull: 5,
  boardingOutcome: 'enemy_win',
  thirdParty: true,
  expected: true,
});

console.log(
  'PASS customs fleet outcomes: real recruitment, changing opponents, player intervention and exactly-once seizures'
);
