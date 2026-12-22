'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const { loadouts, measure } = require('../../scripts/audit-combat-action.cjs');
const load = (name) =>
  loadStandaloneTypeScriptModule(
    path.resolve(__dirname, '../..'),
    'src/systems/combat/' + name + '.ts'
  );
const { createStrategicCombatService } = load('strategic-combat-service');
const { chooseCombatFlightIntent } = load('combat-flight-intent');
const { reviewCombatStrategy } = load('combat-strategy-planner');
const arena = { width: 4200, height: 2600, asteroids: [], obstacles: [] };
for (let tier = 1; tier <= 9; tier++) {
  const pair = loadouts(tier);
  for (const setup of pair)
    assert(setup.weapons.length > 0 && setup.weapons.every((w) => w.tier === tier));
}
const pair = loadouts(3);
const battle = createStrategicCombatService(...pair, 1001, arena);
const pilot = battle.getParallelActor('attacker');
const target = battle.getParallelActor('defender');
pilot.position = { x: 1000, y: 1300 };
target.position = { x: 1800, y: 1300 };
pilot.headingRadians = 0;
pilot.velocity = { x: 80, y: 0 };
target.velocity = { x: 0, y: 40 };
pilot.cooldowns.fill(0);
pilot.strategy = { kind: 'frontal', focus: 'forward', desiredRange: 1600 };
const intent = () => chooseCombatFlightIntent(pilot, target, 1600, arena, 0.08, false);
const pass = intent();
assert.equal(
  pass.kind,
  'pass',
  'a broadside-capable bow ship should not retreat at half rail range'
);
const point = pilot.flightPass.destination;
assert(point.x > target.position.x && point.y > target.position.y);
assert(
  Math.abs(
    (point.x - pilot.position.x) * pass.direction.y -
      (point.y - pilot.position.y) * pass.direction.x
  ) < 1e-6,
  'the flight controller follows the chosen crossing lane'
);
target.velocity.y = -70;
assert.deepEqual(intent().direction, pass.direction, 'stay committed during the pass');
pilot.nextStrategyReviewAt = 16;
pilot.lastProgressAt = 0;
pilot.lastEnemyHpObserved = target.shieldHp + target.hullHp;
reviewCombatStrategy(pilot, target, 'attacker', 11.9);
assert(pilot.flightPass);
reviewCombatStrategy(pilot, target, 'attacker', 12.1);
assert(!pilot.flightPass, 'release an ineffective pass between strategy reviews');
assert(pilot.stalledPlanKind);
assert.equal(intent().kind, 'intercept');
target.shieldHp -= 2;
reviewCombatStrategy(pilot, target, 'attacker', 12.2);
assert.equal(pilot.stalledPlanKind, undefined);
pilot.nextStrategyReviewAt = 40;
reviewCombatStrategy(pilot, target, 'attacker', 24.4);
assert(pilot.stalledPlanKind);
reviewCombatStrategy(pilot, target, 'attacker', 30.4);
assert.equal(
  pilot.stalledPlanKind,
  undefined,
  'an ineffective recovery flank must release its order'
);
target.tactic = 'flee';
target.turnRateRadiansPerSecond = 0.4;
const intercept = intent();
assert.equal(intercept.kind, 'pursuit');
assert(
  intercept.destination.x > target.position.x && intercept.destination.y < target.position.y,
  'lead a turning escape in both axes'
);
const replay = measure(loadouts(1, true), 1001);
assert.notEqual(replay.result, 'timeout');
assert(replay.passes > 0 && replay.drift > 0, 'live duel includes a mobile firing pass');
console.log('PASS mixed batteries, committed crossing, progress review and turning pursuit');
