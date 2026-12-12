'use strict';

// The identical scenarios can be loaded against a base checkout or the PR head.
const path = require('node:path');
const assert = require('node:assert/strict');
const { loadStandaloneTypeScriptModule } = require('../tests/ts-module-loader.cjs');
const { createMotionMetrics } = require('./combat-motion-metrics.cjs');
const root = path.resolve(process.argv[2] ?? path.join(__dirname, '..'));
const { createStrategicCombatService } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-service.ts'
);
const { SHIP_COMPONENT_CATALOG } = loadStandaloneTypeScriptModule(
  root,
  'src/data/ships/ship-component-catalog.ts'
);

function weapon(id) {
  const part = SHIP_COMPONENT_CATALOG.weapon.find((entry) => entry.id === id);
  assert(part, id);
  return part;
}
const rail = weapon('weapon-railgun-1');
const ion = weapon('weapon-ion-cannon-1');
const side = weapon('weapon-autocannon-1');
const turret = weapon('weapon1');

function ship(id, parts, facing, armor, tractor = false) {
  return {
    id,
    name: id,
    shipId: 'patrol-60m-variant-01',
    shieldHp: tractor ? 0 : 150,
    hullHp: 400,
    weapons: parts,
    weaponMounts: facing.map((direction, slotIndex) => ({
      slotIndex,
      x: 0,
      y: 0,
      facing: direction,
    })),
    armor: { front: armor },
    hitChance: 0.75,
    dodgeChance: 0.05,
    damageMultiplier: 1,
    criticalChance: 0,
    cycleTimeMultiplier: 1,
    combatSpeed: 120,
    accelerationMetersPerSecond2: 35,
    turnRateRadiansPerSecond: 0.9,
    aiControlled: true,
    aiAggression: 90,
    ...(tractor ? { tractorCanManipulateObjects: true, tractorRangeMeters: 650 } : {}),
  };
}
const scenarios = [
  {
    label: 'armored bow vs broadside',
    first: ship('A', [rail, rail], ['forward', 'forward'], 0.15),
    second: ship('B', [ion, side], ['port', 'starboard'], 0.15),
  },
  {
    label: 'mixed weapons vs turret',
    first: ship('A', [rail, ion, side, turret], ['forward', 'port', 'starboard', 'forward'], 0.15),
    second: ship('B', [turret, turret], ['forward', 'forward'], 0.15),
  },
  {
    label: 'industrial tractor vs mixed weapons',
    first: ship('A', [turret], ['forward'], 0.1, true),
    second: ship('B', [rail, side], ['forward', 'port'], 0.15),
    tractor: true,
  },
];

function run(scenario, seed) {
  const asteroids = scenario.tractor
    ? Array.from({ length: 5 }, (_, i) => ({
        id: 'audit-rock-' + i,
        kind: 'resource',
        radius: 12,
        angularVelocity: 0,
        rotation: 0,
        velocity: { x: 0, y: 0 },
        position: { x: 1050 + i * 95, y: 1060 + (i % 2) * 160 },
      }))
    : [];
  const battle = createStrategicCombatService(scenario.first, scenario.second, seed, {
    width: 3600,
    height: 2400,
    attackerPosition: { x: 800, y: 1200 },
    defenderPosition: { x: 1550, y: 1200 },
    asteroids,
  });
  const motion = createMotionMetrics([120, 120]);
  let frame = battle.getSnapshot();
  const phases = [null, null];
  let attempts = 0;
  let ramSeconds = 0;
  motion.sample(frame);
  for (let tick = 0; tick < 750 && !frame.winner; tick += 1) {
    frame = battle.tick(0.08);
    motion.sample(frame);
    for (const [index, actor] of [frame.attacker, frame.defender].entries()) {
      if (actor.ramPhase) ramSeconds += 0.08;
      if (actor.ramPhase === 'impact' && phases[index] !== 'impact') attempts += 1;
      phases[index] = actor.ramPhase ?? null;
    }
  }
  const metrics = motion.summarize();
  assert.equal(metrics.invalidFrames, 0, scenario.label);
  const logs = battle.getCombatLog();
  const count = (pattern) => logs.filter((event) => pattern.test(event.detail)).length;
  return {
    label: scenario.label,
    seed,
    winner: frame.winner,
    ramAttempts: attempts,
    ramActorSeconds: Number(ramSeconds.toFixed(2)),
    hullContacts: count(/^Rumpfkontakt/),
    asteroidCollisionEvents: count(/ASTEROIDENKOLLISION|Asteroidenkontakt/i),
    throws: count(/^TRACTOR_(ASTEROID|SCRAP|MINE)_THROW/),
    throwHits: count(/^TRACTOR_(ASTEROID|SCRAP)_HIT|^MINE_DETONATE/),
    weapons: [frame.attacker, frame.defender].map((actor) =>
      actor.weaponTelemetry.map((gun) => ({
        weapon: gun.weaponId,
        shots: gun.shotsFired,
        damage: gun.shieldDamageDealt + gun.hullDamageDealt,
      }))
    ),
    ...metrics,
  };
}
const results = scenarios.flatMap((scenario) =>
  [25, 60, 90].flatMap((aggression) =>
    [70, 71].map((seed) => ({
      aggression,
      ...run(
        {
          ...scenario,
          first: { ...scenario.first, aiAggression: aggression },
          second: { ...scenario.second, aiAggression: aggression },
        },
        seed
      ),
    }))
  )
);
process.stdout.write(JSON.stringify({ root, scenarios: results }, null, 2) + '\n');
