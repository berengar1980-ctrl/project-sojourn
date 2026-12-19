'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { createFleetAiPlanning, readFleetPlanning } = load('src/ui/start/fleet-ai-planning.ts');
const { recommendPlayerFleet } = load('src/ui/start/fleet-ai-candidates.ts');
const { previewFleetFlight } = load('src/ui/start/fleet-ai-flight-preview.ts');
const { newFleetBudgetDraft, fleetTeamCost, fleetTeamError } = load(
  'src/ui/start/fleet-budget-roster.ts'
);
const { parseFleetBridgeTeam } = load('src/ui/start/fleet-bridge-config.ts');
const { duelCombatant } = load('src/ui/start/duel-combatant-setup.ts');
const { getPlayerShipDefinition } = load('src/systems/ships/index.ts');

const context = { budget: 20000000, map: 'asteroid_field' };
const draft = newFleetBudgetDraft();
const normalized = parseFleetBridgeTeam([draft], context.budget)[0];
const request = {
  action: 'submit-ai-fleet',
  planId: '01234567-0123-4567-89ab-0123456789ab',
  ...context,
  fleet: [draft],
};

function catalogAndPreview() {
  const match = readFleetPlanning({ action: 'context' }, context);
  assert.equal(match.opponent, 'hidden');
  assert.equal(match.team, 'b');
  assert.equal(match.map.id, context.map);
  const hulls = readFleetPlanning({ action: 'hulls' }, context);
  assert(hulls.total >= hulls.items.length && hulls.items.length <= 12);
  const hull = readFleetPlanning({ action: 'hull', shipId: draft.shipId }, context);
  assert(hull.mounts.length > 0);
  const railguns = readFleetPlanning(
    { action: 'equipment', category: 'weapon', family: 'railgun', tier: 1 },
    context
  );
  assert.equal(railguns.items[0].nativeDamage.hullDamage, 54);
  assert.equal(railguns.items[0].weapon.rangeMeters, 1600);
  assert(readFleetPlanning({ action: 'crew' }, context).items.length > 0);
  const expected = duelCombatant(0, normalized, getPlayerShipDefinition(draft.shipId));
  const preview = readFleetPlanning({ action: 'preview', draft }, context);
  assert.deepEqual(preview.draft, normalized);
  assert.equal(preview.cost, fleetTeamCost([normalized]));
  assert.equal(preview.combatSpeed, expected.combatSpeed);
  assert.equal(preview.shieldHp, expected.shieldHp);
  assert.deepEqual(preview.power, expected.power);
  assert(preview.flightBench.stoppingDistanceMeters > 0);
  assert(preview.flightBench.coastDuring180Meters > 0);
  assert.throws(() =>
    readFleetPlanning({ action: 'preview', draft: { ...draft, crewId: 'fake' } }, context)
  );
  assert.throws(() =>
    readFleetPlanning({ action: 'preview', draft: { ...draft, weapons: ['fake'] } }, context)
  );
}

function candidateShortlist() {
  const candidates = readFleetPlanning({ action: 'candidates' }, context);
  assert(candidates.length > 1 && candidates.length <= 20);
  assert(new Set(candidates.map((item) => item.profile)).size > 1);
  for (const candidate of candidates) {
    assert(candidate.cost <= context.budget);
    assert(candidate.weapons.length > 0);
    assert(candidate.power.combat <= candidate.power.output);
    assert.deepEqual(parseFleetBridgeTeam([candidate.draft], context.budget), [candidate.draft]);
    assert.equal(fleetTeamCost([candidate.draft]), candidate.cost);
  }
  assert.equal(readFleetPlanning({ action: 'candidates' }, { ...context, budget: 1 }).length, 0);
}

function playerRecommendation() {
  const fleet = recommendPlayerFleet(context.budget, context.map);
  assert(fleet.length >= 1 && fleet.length <= 6);
  assert.equal(fleetTeamError(fleet, context.budget), null);
  for (const ship of fleet) {
    if (ship.shipId.startsWith('patrol-')) assert.equal(ship.shipId, 'patrol-60m-player-03');
    if (ship.shipId.startsWith('salvage-')) assert.equal(ship.shipId, 'salvage-100m-player-03');
    const setup = duelCombatant(0, ship, getPlayerShipDefinition(ship.shipId));
    assert(setup.weapons.length > 0);
    assert(setup.power.combat <= setup.power.output);
  }
  const repeated = recommendPlayerFleet(context.budget, context.map);
  assert.deepEqual(repeated, fleet);
  assert.notEqual(repeated[0].weapons, fleet[0].weapons);
  if (fleet.length > 1) assert.notEqual(fleet[0].weapons, fleet[1].weapons);
  assert.deepEqual(recommendPlayerFleet(1, 'empty'), []);
  assert.deepEqual(recommendPlayerFleet(NaN, 'empty'), []);
}

function refitOptions() {
  const candidates = readFleetPlanning({ action: 'candidates' }, context);
  const base = candidates.find((candidate) => candidate.draft.upgradeStage === 1);
  assert(base);
  assert(!base.refitTargets.some((target) => target.type === 'armor'));
  assert.equal(base.refitTargets.filter((target) => target.type === 'mine').length, 1);
  const target = base.refitTargets.find((entry) => entry.type === 'weapon');
  const fleet = [base.draft];
  const original = structuredClone(fleet);
  const query = {
    action: 'refit-options',
    fleet,
    shipIndex: 0,
    category: 'weapon',
    slot: target.slot,
  };
  const options = readFleetPlanning(query, context);
  assert(options.length > 0);
  for (const option of options) {
    assert.notEqual(option.draft.weapons[target.slot], base.draft.weapons[target.slot]);
    assert(option.power.combat <= option.power.output);
    assert.deepEqual(parseFleetBridgeTeam([option.draft], context.budget), [option.draft]);
    assert.equal(fleetTeamCost([option.draft]), option.cost);
    assert.deepEqual(
      option.draft.weapons.filter((_id, index) => index !== target.slot),
      base.draft.weapons.filter((_id, index) => index !== target.slot)
    );
  }
  assert.deepEqual(fleet, original);
  assert.throws(() => readFleetPlanning({ ...query, category: 'armor', slot: 0 }, context));
  const exact = { ...context, budget: base.cost };
  for (const option of readFleetPlanning(query, exact)) assert(option.cost <= exact.budget);
}

function stagedSubmission() {
  const teamA = [structuredClone(draft)];
  let teamB = [structuredClone(draft)];
  let budget = context.budget;
  let active = false;
  let experimental = false;
  const planning = createFleetAiPlanning({
    context: () => ({ ...context, budget }),
    active: () => active,
    experimental: () => experimental,
    drafts: () => teamB,
    replace: (next) => {
      teamB = next;
    },
  });
  const originalA = structuredClone(teamA);
  const originalB = structuredClone(teamB);
  assert.equal(planning.status().status, 'WAITING');
  assert.equal(planning.tagForLaunch(), undefined);
  assert.throws(() => planning.submit(request), /session/);
  active = true;
  assert.throws(() => planning.begin(request), /lobby/);
  active = false;
  experimental = true;
  assert.throws(() => planning.read({ action: 'context' }), /experiment/);
  experimental = false;
  assert.equal(planning.begin(request).status, 'PLANNING');
  assert.throws(() => planning.begin(request), /progress/);
  assert.equal(planning.tagForLaunch(), undefined);
  assert.throws(() => planning.submit({ ...request, budget: 1 }), /changed/);
  assert.equal(planning.status().status, 'ERROR');
  assert.deepEqual(teamB, originalB);
  planning.begin(request);
  assert.throws(() => planning.submit({ ...request, fleet: [{ ...draft, reactorId: 'fake' }] }));
  assert.deepEqual(teamB, originalB);
  planning.begin(request);
  budget = 1;
  assert.equal(planning.status().status, 'WAITING');
  assert.throws(() => planning.submit(request), /session/);
  assert.deepEqual(teamB, originalB);
  budget = context.budget;
  planning.begin(request);
  teamA.push(structuredClone(draft));
  assert.equal(planning.status().status, 'PLANNING', 'Team A can be edited during planning');
  teamA.pop();
  const applied = planning.submit(request);
  assert.equal(applied.status, 'READY');
  assert.equal(planning.status().status, 'READY');
  assert.deepEqual(teamA, originalA);
  assert.deepEqual(teamB, [normalized]);
  assert.equal(applied.cost, fleetTeamCost(teamB));
  assert.equal(planning.tagForLaunch().planId, request.planId);
  assert.notEqual(planning.tagForLaunch().battleId, planning.tagForLaunch().battleId);
  teamB[0].crewId = 'changed';
  assert.equal(planning.tagForLaunch(), undefined);
  assert.equal(planning.status().status, 'WAITING');
  teamB = [normalized];
  assert.equal(planning.tagForLaunch(), undefined);
  planning.begin(request);
  assert.equal(planning.fail({ ...request, error: 'Offline' }).status, 'ERROR');
  assert.equal(planning.tagForLaunch(), undefined);
  assert.deepEqual(teamA, originalA, 'Team A remains independently editable');
  planning.begin(request);
  const secondId = '12345678-1234-1234-1234-123456789abc';
  planning.submit({ ...request, continuing: true });
  assert.equal(planning.status().optimizing, true);
  assert.equal(planning.read({ action: 'session-status', planId: request.planId }).open, true);
  assert.equal(planning.tagForLaunch().planId, request.planId);
  planning.submit({ ...request, planId: secondId, sessionId: request.planId, continuing: true });
  assert.equal(planning.tagForLaunch().planId, secondId);
  planning.stop();
  assert.equal(planning.status().status, 'READY');
  assert.equal(planning.status().optimizing, false);
  assert.throws(() => planning.submit({ ...request, sessionId: request.planId }), /session/);
  planning.begin(request);
  planning.submit({ ...request, continuing: true });
  active = true;
  assert.equal(planning.read({ action: 'session-status', planId: request.planId }).open, false);
  assert.throws(
    () => planning.submit({ ...request, planId: secondId, sessionId: request.planId }),
    /lobby/
  );
  assert.equal(planning.status().status, 'READY');
}

function flightPreview() {
  const slow = previewFleetFlight({
    combatSpeed: 100,
    accelerationMetersPerSecond2: 20,
    turnRateRadiansPerSecond: 0.4,
  });
  const fast = previewFleetFlight({
    combatSpeed: 200,
    accelerationMetersPerSecond2: 20,
    turnRateRadiansPerSecond: 0.4,
  });
  assert(fast.stoppingDistanceMeters > slow.stoppingDistanceMeters);
  assert(fast.coastDuring180Meters > slow.coastDuring180Meters);
  assert.equal(slow.turn180Seconds, fast.turn180Seconds);
  assert.equal(slow.boostDurationSeconds, 3.5);
}

catalogAndPreview();
candidateShortlist();
playerRecommendation();
refitOptions();
stagedSubmission();
flightPreview();
console.log(
  'PASS hidden AI planning catalog, native loadout/flight preview, atomic Team B submission and plan attribution'
);
