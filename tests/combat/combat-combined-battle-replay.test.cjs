'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { compareHistoricalReplay } = require('./historical-replay-reference.cjs');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { createStrategicCombatService } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-service.ts'
);
// The original golden replays use the former constant-speed flight law only.
const legacyFlight = {
  'src/systems/combat/combat-projectile-flight.ts': {
    projectileLaunchFlight(_kind, _family, speed, range) {
      return { speed, ttlSeconds: Math.max(0.4, range / speed + 0.8) };
    },
    advanceProjectileDistance(projectile, delta) {
      return projectile.speed * delta;
    },
  },
};
const legacyService = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-service.ts',
  legacyFlight
);
const createLegacyFlightCombat = legacyService.createStrategicCombatService;
const { getShipMine } = loadStandaloneTypeScriptModule(root, 'src/data/combat/ship-mines.ts');
const laser = {
  id: 'integration-laser',
  type: 'weapon',
  name: 'Pulse laser',
  tier: 1,
  power: 1,
  cost: 0,
  weapon: {
    family: 'pulse_laser',
    role: 'balanced',
    shieldDamage: 16,
    hullDamage: 14,
    rangeMeters: 900,
    cooldownSeconds: 0.35,
    heat: 1,
    ammoPerShot: 0,
  },
};
const missile = {
  id: 'integration-missile',
  type: 'weapon',
  name: 'Torpedo',
  tier: 1,
  power: 1,
  cost: 0,
  weapon: {
    family: 'guided_missile',
    role: 'balanced',
    shieldDamage: 22,
    hullDamage: 28,
    rangeMeters: 1300,
    cooldownSeconds: 0.8,
    heat: 1,
    ammoPerShot: 1,
  },
};
const setup = (id, tactic) => ({
  id,
  name: id,
  shipId: 'patrol-60m-variant-01',
  shieldHp: 90,
  hullHp: 120,
  weapons: [laser, missile],
  mines: [getShipMine('mine-ion-1')].filter(Boolean),
  hitChance: 0.9,
  dodgeChance: 0,
  damageMultiplier: 1,
  criticalChance: 0,
  cycleTimeMultiplier: 1,
  preferredTactic: tactic,
  aiControlled: true,
  combatSpeed: 100,
  turnRateRadiansPerSecond: 0.65,
  accelerationMetersPerSecond2: 28,
  sensorCrewSkill: 80,
  sensorTier: 2,
  sensorRangeMeters: 1000,
  sensorRangeMultiplier: 1,
});
const arena = {
  width: 2000,
  height: 1300,
  attackerPosition: { x: 600, y: 650 },
  defenderPosition: { x: 1400, y: 650 },
  obstacles: [{ id: 'test-rock', position: { x: 1000, y: 650 }, radius: 135 }],
};
function simulate(seed, createCombat = createStrategicCombatService) {
  const combat = createCombat(setup('miner', 'minefield'), setup('hunter', 'fight'), seed, arena);
  const digest = require('node:crypto').createHash('sha256');
  const trace = [];
  for (let frame = 0; frame < 180; frame += 1) {
    const snapshot = combat.tick(0.08);
    // The local contact is presentation metadata, not part of the historical physics digest.
    digest.update(
      JSON.stringify(snapshot, (key, value) => {
        if (key === 'cruiseThrust' || key === 'lateralCruiseThrust') return undefined;
        if (key === 'targetLocal' || key === 'hullScars') return undefined;
        if (key === 'shieldImpacts') return value.filter((impact) => impact.source !== 'ship');
        return value;
      })
    );
    for (const ship of [snapshot.attacker, snapshot.defender]) {
      assert(Number.isFinite(ship.position.x) && Number.isFinite(ship.position.y));
      assert(ship.position.x >= 0 && ship.position.x <= arena.width);
      assert(ship.position.y >= 0 && ship.position.y <= arena.height);
      assert(ship.shieldHp >= 0 && ship.shieldHp <= ship.shieldMaxHp);
      assert(ship.hullHp >= 0 && ship.hullHp <= ship.hullMaxHp);
    }
    for (const projectile of snapshot.projectiles) {
      assert(Number.isFinite(projectile.position.x) && Number.isFinite(projectile.position.y));
    }
    for (const mine of snapshot.mines) {
      assert(Number.isFinite(mine.position.x) && Number.isFinite(mine.position.y));
    }
    trace.push([
      snapshot.elapsedSeconds,
      snapshot.winner,
      snapshot.attacker.position.x,
      snapshot.attacker.position.y,
      snapshot.defender.position.x,
      snapshot.defender.position.y,
      snapshot.attacker.shieldHp,
      snapshot.defender.shieldHp,
      snapshot.projectiles.length,
      snapshot.mines.length,
      snapshot.lastEvent,
    ]);
    if (snapshot.winner) break;
  }
  return { trace, digest: digest.digest('hex') };
}
// Strict legacy-projectile baseline after tactical boarding (CI 48953150391).
// Equal crews now decline automatic grapples; previous hashes remain in git history.
const legacyReference = new Map([
  [7, 'e6d523aa3b6fde4a6e5c5550f12fa28160cb99049eab69882111d0cf33210976'],
  [19, '48b2c3ed5de7b87d7f3721ae4d4229ece65a46dbc2e64c534fa8a456a5f013ca'],
  [1337, '1c1b4f05b1bb2b018f212b76405e712b2adb9303bdd25152b1d42d290c0606d1'],
]);
const mismatches = [];
for (const seed of [7, 19, 1337]) {
  const first = simulate(seed);
  const repeat = simulate(seed);
  assert.deepEqual(first, repeat, 'combined weapons/mines/obstacles reproduce for seed ' + seed);
  const legacy = simulate(seed, createLegacyFlightCombat);
  assert.deepEqual(legacy, simulate(seed, createLegacyFlightCombat));
  console.log(
    'COMBINED REPLAY ' + JSON.stringify({ seed, legacy: legacy.digest, native: first.digest })
  );
  mismatches.push([
    'historical constant-speed 1vs1 replay for seed ' + seed,
    legacy.digest,
    legacyReference.get(seed),
  ]);
  // The native projectile law has its own exact tactical baseline (CI 48953150391).
  if (seed === 7) {
    mismatches.push([
      'accelerating missile 1vs1 replay for seed 7',
      first.digest,
      'd4f4de5cf49703bf406aaff8adae0bf200ce68502969c0f66c3f739fa9f92b83',
    ]);
    assert.notEqual(first.digest, legacy.digest, 'the new flight law is exercised');
  }
  assert(first.trace.length > 20, 'battle simulation advances beyond opening exchanges');
}
for (const [label, actual, expected] of mismatches) {
  compareHistoricalReplay(label, actual, expected);
}
console.log('PASS multi-seed combined weapons, minefield and asteroid simulation');
