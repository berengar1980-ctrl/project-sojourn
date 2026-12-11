'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const { chooseCombatFlightIntent } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-flight-intent.ts'
);
const { activateCombatBoost, stopCombatBoost, updateCombatBoost } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-boost-control.ts'
);
const { updateStandardCombatBoost } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-standard-boost.ts'
);
const { usefulRamAttempt } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-ram-opportunity.ts'
);
const actor = (x) => ({
  position: { x, y: 500 },
  velocity: { x: 0, y: 0 },
  headingRadians: 0,
  tactic: 'fight',
  mineStock: [],
  setup: { combatSpeed: 120 },
  subsystems: { engine: 100 },
});
const initiator = actor(350);
const target = actor(700);
const arena = { width: 2400, height: 1400 };
const normal = chooseCombatFlightIntent(initiator, target, 500, arena, 0.08, false);
const ram = chooseCombatFlightIntent(initiator, target, 500, arena, 0.08, true);
assert.notEqual(normal.kind, 'ram', 'ordinary tactic must not manufacture a ram');
assert.equal(ram.kind, 'ram', 'a real ramming opportunity may change independent intention');
assert(ram.direction.x > 0, 'ram begins on a flank approach toward the opponent');
assert(ram.destination && ram.destination.y > target.position.y, 'ram first stages on the side');
initiator.position = { x: 700, y: 660 };
const finalRun = chooseCombatFlightIntent(initiator, target, 500, arena, 0.08, true);
assert.equal(initiator.ramApproach.phase, 'impact', 'ram commits after reaching the flank');
assert(finalRun.direction.y < 0, 'final approach now drives directly into the enemy side');
initiator.position = { x: 700, y: 580 };
const committed = chooseCombatFlightIntent(initiator, target, 500, arena, 0.08, true);
assert.equal(
  initiator.ramApproach.phase,
  'impact',
  'final impact approach cannot oscillate back out'
);
assert(committed.direction.y < 0, 'approach stays committed through contact');

// A target turning through an orbit must be intercepted ahead of its motion,
// rather than chasing a flank waypoint that rotates with the target's hull.
// The age of a charge must not count as stalled time while the target closes.
const closingShip = actor(350);
const closingTarget = actor(700);
closingShip.ramApproach = { side: 1, phase: 'impact', impactElapsedSeconds: 7.9 };
closingShip.velocity = { x: 90, y: 0 };
for (let tick = 0; tick < 30; tick += 1) {
  closingShip.position.x += 8;
  chooseCombatFlightIntent(closingShip, closingTarget, 500, arena, 0.08, true);
}
assert.equal(
  closingShip.ramApproach.phase,
  'impact',
  'closing charge cannot expire before contact'
);
assert.equal(closingShip.ramApproach.stalledSeconds, 0);

const orbiter = actor(700);
orbiter.position = { x: 700, y: 500 };
orbiter.velocity = { x: 0, y: 110 };
orbiter.turnRateRadiansPerSecond = 0.6;
const interceptor = actor(350);
const orbitRun = chooseCombatFlightIntent(interceptor, orbiter, 500, arena, 0.08, true);
assert.equal(interceptor.ramApproach.intercept, true, 'circling target triggers interception');
assert.equal(interceptor.ramApproach.phase, 'impact', 'close turning target permits direct impact');
assert(orbitRun.destination.x < 680, 'lead predicts curvature rather than chasing hull heading');
assert(orbitRun.destination.y > 520, 'aim ahead of the orbiting target');
const stableIntercept = { ...orbitRun.destination };
orbiter.headingRadians = Math.PI;
const rotatedHull = chooseCombatFlightIntent(interceptor, orbiter, 500, arena, 0.08, true);
assert.deepEqual(
  rotatedHull.destination,
  stableIntercept,
  'rotating enemy hull does not swing the interceptor to the opposite broadside'
);
orbiter.turnRateRadiansPerSecond = 0;
const resumed = chooseCombatFlightIntent(interceptor, orbiter, 500, arena, 0.08, true);
assert.equal(interceptor.ramApproach.intercept, true, 'intercept commitment is not lost');
assert(resumed.destination.y > 500, 'still lead moving target after angular rate subsides');
const firstAttemptSide = interceptor.ramApproach.side;
for (let tick = 0; tick < 105; tick += 1) {
  chooseCombatFlightIntent(interceptor, orbiter, 500, arena, 0.08, true);
}
assert.equal(interceptor.ramApproach.phase, 'flank', 'stalled impact approach releases its lock');
assert.equal(
  interceptor.ramApproach.intercept,
  false,
  'retry restages instead of chasing the same lead'
);
assert.equal(
  interceptor.ramApproach.side,
  -firstAttemptSide,
  'retry chooses the opposite approach side'
);
assert(interceptor.ramApproach.retryCooldownSeconds > 0, 'retry gets a short realignment window');
const retrying = actor(700);
retrying.position = { x: 700, y: 650 };
retrying.ramApproach = {
  side: 1,
  phase: 'flank',
  flankDirection: { x: 0, y: 1 },
  retryCooldownSeconds: 2,
};
chooseCombatFlightIntent(retrying, target, 500, arena, 0.08, true);
assert.equal(retrying.ramApproach.phase, 'flank', 'realignment cannot immediately recommit impact');
assert(retrying.ramApproach.retryCooldownSeconds > 0);
for (let tick = 0; tick < 30; tick += 1) {
  chooseCombatFlightIntent(retrying, target, 500, arena, 0.08, true);
}
assert.equal(retrying.ramApproach.phase, 'impact', 'realigned approach can start a fresh impact');
const ramOpportunityShip = (armor) => ({
  setup: { aiControlled: true, armor },
  tactic: 'fight',
  position: { x: 250, y: 500 },
  hullHp: 180,
  hullMaxHp: 200,
  shieldHp: 90,
  shieldMaxHp: 100,
  subsystems: { engine: 100 },
});
const potentialVictim = {
  position: { x: 800, y: 500 },
  hullHp: 160,
  shieldHp: 50,
  shieldMaxHp: 100,
};
assert.equal(usefulRamAttempt(ramOpportunityShip(undefined), potentialVictim), false);
assert.equal(usefulRamAttempt(ramOpportunityShip({ front: 0.15 }), potentialVictim), true);
const campaignPlayer = ramOpportunityShip({ front: 0.15 });
delete campaignPlayer.setup.aiControlled;
assert.equal(usefulRamAttempt(campaignPlayer, potentialVictim), true);
const surrounded = ramOpportunityShip({ front: 0.125 });
assert.equal(usefulRamAttempt(surrounded, potentialVictim), true);
const finalCharge = {
  ...ramOpportunityShip({ front: 0.15 }),
  position: { x: 750, y: 500 },
  ramApproach: { side: 1, phase: 'impact' },
};
assert.equal(usefulRamAttempt(finalCharge, potentialVictim), true);
finalCharge.ramApproach.phase = 'flank';
finalCharge.ramApproach.retryCooldownSeconds = 2;
assert.equal(
  usefulRamAttempt(finalCharge, potentialVictim),
  true,
  'a valid retry stays committed within the initial opportunity radius'
);
delete finalCharge.ramApproach;
assert.equal(usefulRamAttempt(finalCharge, potentialVictim), false);
const fleeingBowShip = { ...ramOpportunityShip({ front: 0.5 }), tactic: 'flee' };
assert.equal(usefulRamAttempt(fleeingBowShip, potentialVictim), false);
const damagedBowShip = { ...ramOpportunityShip({ front: 0.5 }), hullHp: 90 };
assert.equal(usefulRamAttempt(damagedBowShip, potentialVictim), false);
const booster = {
  subsystems: { engine: 80 },
  boostSeconds: 3.5,
  boostActive: false,
  headingRadians: 0,
  tactic: 'fight',
  ramApproach: { side: 1, phase: 'flank' },
};
updateStandardCombatBoost(booster, target, { x: 1, y: 0 }, 350, 500, 1, true, true, 0.1);
assert.equal(booster.boostActive, false, 'flank staging saves boost for final approach');
booster.ramApproach.phase = 'impact';
updateStandardCombatBoost(booster, target, { x: 1, y: 0 }, 350, 500, 1, true, true, 0.1);
assert.equal(booster.boostActive, true, 'ram uses boost when committed to side impact');
stopCombatBoost(booster);
assert.equal(activateCombatBoost(booster), true, 'charged engine can activate boost');
updateCombatBoost(booster, 0.5);
assert(booster.boostActive, 'boost remains active while commanded');
assert(booster.boostSeconds < 3.5, 'boost consumes energy');
booster.boostSeconds = 0.85;
updateStandardCombatBoost(booster, target, { x: 1, y: 0 }, 350, 500, 1, true, true, 0.1);
assert(booster.boostActive, 'active ram boost continues below 0.8 seconds');
assert(booster.boostSeconds < 0.8, 'the last part of the boost charge is usable');
updateStandardCombatBoost(booster, target, { x: 1, y: 0 }, 350, 500, 1, true, true, 1);
assert.equal(booster.boostSeconds, 0, 'committed ram boost can empty its charge');
assert.equal(booster.boostActive, false, 'zero charge ends the boost naturally');
stopCombatBoost(booster);
updateCombatBoost(booster, 0.5);
assert.equal(booster.boostActive, false, 'stopped boost starts recharging');
assert(booster.boostSeconds > 0, 'boost recharges between bursts');
booster.boostSeconds = 3.5;
assert.equal(activateCombatBoost(booster), true, 'recharged engine can boost again');
stopCombatBoost(booster);
const npcSetup = loadStandaloneTypeScriptModule(root, 'src/systems/combat/npc-combatant-setup.ts');
const npc = (job, aggression, pirate = false) => ({
  job,
  aggression,
  pirate,
  hullHp: 100,
  hullMaxHp: 100,
});
assert.equal(npcSetup.npcCombatDoctrine(npc('freighter', 30), false), 'flee');
assert.equal(npcSetup.npcCombatDoctrine(npc('miner', 60), true), 'minefield');
assert.equal(npcSetup.npcCombatDoctrine(npc('patrol', 85), false), 'kite');
assert.equal(
  npcSetup.npcCombatDoctrine({ ...npc('patrol', 85), id: 'security-drone:test' }, false, true),
  'fight'
);
assert.equal(npcSetup.npcCombatDoctrine(npc('pirate', 90, true), false), 'fight');
assert.equal(npcSetup.npcCombatDoctrine(npc('pirate', 90, true), true), 'minefield');
const { applyCombatRamImpact } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-ram-impact.ts'
);
const collisionShip = (x, headingRadians, vx) => ({
  position: { x, y: 500 },
  velocity: { x: vx, y: 0 },
  headingRadians,
  shieldHp: 100,
  hullHp: 200,
  subsystems: { engine: 200 },
});
const impactRuntime = {
  attacker: collisionShip(500, 0, 180),
  defender: collisionShip(545, Math.PI, -30),
  elapsedSeconds: 12,
  combatLog: [],
};
impactRuntime.attacker.ramApproach = { side: 1, phase: 'impact' };
assert(applyCombatRamImpact(impactRuntime) > 0, 'closing velocity causes ram damage');
assert.equal(impactRuntime.attacker.ramApproach, undefined, 'collision completes ram commitment');
assert(impactRuntime.attacker.shieldHp < 100);
assert(impactRuntime.defender.shieldHp < 100);
const afterImpact = impactRuntime.attacker.shieldHp;
assert.equal(
  applyCombatRamImpact(impactRuntime),
  0,
  'ram cooldown prevents repeated contact damage'
);
assert.equal(impactRuntime.attacker.shieldHp, afterImpact);
console.log('PASS autonomous ram intention, canonical boost and physical impact');
