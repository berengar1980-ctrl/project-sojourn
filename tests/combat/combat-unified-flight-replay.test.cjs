'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const path = require('node:path');
const { compareHistoricalReplay } = require('./historical-replay-reference.cjs');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const { createMotionMetrics } = require('../../scripts/combat-motion-metrics.cjs');
const root = path.resolve(__dirname, '../..');
const { createStrategicCombatService } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-service.ts'
);
const { SHIP_COMPONENT_CATALOG } = loadStandaloneTypeScriptModule(
  root,
  'src/data/ships/ship-component-catalog.ts'
);
function weapon(id) {
  const item = SHIP_COMPONENT_CATALOG.weapon.find((entry) => entry.id === id);
  assert(item, 'missing test weapon: ' + id);
  return item;
}
function setup(id, mounted, speed = 120, acceleration = 35) {
  return {
    id,
    name: id,
    shipId: 'patrol-60m-variant-01',
    shieldHp: 150,
    hullHp: 200,
    weapons: [mounted.weapon],
    weaponMounts: [{ slotIndex: 0, x: 0, y: 0, facing: mounted.facing }],
    hitChance: 0.75,
    dodgeChance: 0.05,
    damageMultiplier: 1,
    criticalChance: 0.06,
    cycleTimeMultiplier: 1,
    combatSpeed: speed,
    accelerationMetersPerSecond2: acceleration,
    turnRateRadiansPerSecond: 0.8,
    aiControlled: true,
    aiAggression: 90,
  };
}
const front = { weapon: weapon('weapon-railgun-1'), facing: 'forward' };
const broadside = { weapon: weapon('weapon-autocannon-1'), facing: 'port' };
const scenarios = [
  {
    label: 'front vs broadside',
    first: setup('front', front),
    second: setup('side', broadside),
  },
  {
    label: 'fast vs slow',
    first: setup('fast', front, 160, 45),
    second: setup('slow', broadside, 80, 20),
  },
  {
    label: 'both front',
    first: setup('alpha', front),
    second: setup('beta', front),
  },
];
// Tactical planning baseline: CI 48877905724 confirmed deterministic repeat
// and all twelve seeded motion regressions. Previous c7eacd0 values are
// retained in git history and the persistence review.
const referenceTraces = {
  'front vs broadside': 'c680a4b03799506c0598423a6848758b311953ca1961dfc85ee692dcff1a94f9',
  'fast vs slow': '9927c71a5f7a2efb510b9abf748f5a3dd317d83e82da946288200383b395015b',
  'both front': '19e59a3ca3b4e656cfd71f607ab421a6dd0ca70e0fb15a0c9432210375cc81e1',
};
function replayDigest(label, first, second) {
  assert(label, 'replay scenario identity');
  const hash = createHash('sha256');
  for (const seed of [1001, 100, 101]) {
    const battle = createStrategicCombatService(first, second, seed);
    for (let tick = 0; tick < 1000; tick++) {
      const state = battle.tick(0.08);
      // Keep the historical physics digest independent of ship-local VFX metadata.
      hash.update(
        JSON.stringify(state, (key, value) => {
          if (key === 'cruiseThrust' || key === 'lateralCruiseThrust') return undefined;
          if (key === 'targetLocal' || key === 'hullScars') return undefined;
          if (key === 'shieldImpacts') return value.filter((impact) => impact.source !== 'ship');
          return value;
        })
      );
      if (state.winner) break;
    }
  }
  return hash.digest('hex');
}

const replayMismatches = [];
for (const { label, first, second } of scenarios) {
  const digest = replayDigest(label, first, second);
  assert.equal(digest, replayDigest(label, first, second), label + ': deterministic replay');
  console.log(
    'COMBAT REPLAY ' + JSON.stringify({ label, digest, expected: referenceTraces[label] })
  );
  if (digest !== referenceTraces[label]) replayMismatches.push({ label, digest });
}

for (const scenario of scenarios) {
  for (const seed of [1001, 100, 101, 102]) {
    const battle = createStrategicCombatService(scenario.first, scenario.second, seed);
    const monitor = createMotionMetrics([scenario.first.combatSpeed, scenario.second.combatSpeed]);
    monitor.sample(battle.getSnapshot());
    let latest = battle.getSnapshot();
    for (let tick = 0; tick < 1125 && !latest.winner; tick += 1) {
      latest = battle.tick(0.08);
      monitor.sample(latest);
    }
    const metrics = monitor.summarize();
    const label = scenario.label + ' seed ' + seed;
    assert.equal(metrics.invalidFrames, 0, label + ': all movement must be finite');
    assert(
      metrics.longestBothSlowStreakSeconds < 20,
      label + ': persistent two-ship stall ' + JSON.stringify(metrics)
    );
    assert(
      !battle.getCombatLog().some((event) => event.detail.startsWith('EXCHANGE_OUTCOME')),
      label + ': runtime must not schedule paired choreography'
    );
  }
}
console.log('PASS unified flight avoids sustained stalls in twelve seeded weapon duels');
for (const { label, digest } of replayMismatches) {
  compareHistoricalReplay('1vs1 replay changed: ' + label, digest, referenceTraces[label]);
}
