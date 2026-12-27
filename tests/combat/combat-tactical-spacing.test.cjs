'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule: load } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { createCombatant } = load(root, 'src/systems/combat/strategic-combat-geometry.ts');
const { moveCombatant } = load(root, 'src/systems/combat/strategic-combat-movement.ts');
const { SHIP_COMPONENT_CATALOG } = load(root, 'src/data/ships/ship-component-catalog.ts');
const { weaponInArc } = load(root, 'src/systems/combat/combat-weapon-geometry.ts');
const { combatSpacingPreference } = load(root, 'src/systems/combat/combat-spacing-policy.ts');
const { planFlightManeuver } = load(root, 'src/systems/navigation/inertial-maneuver-planner.ts');
const rail = SHIP_COMPONENT_CATALOG.weapon.find((part) => part.id === 'weapon-railgun-1');
function setup(id) {
  return {
    id,
    name: id,
    shipId: 'patrol-60m-variant-01',
    shieldHp: 150,
    hullHp: 250,
    weapons: [rail],
    weaponMounts: [{ slotIndex: 0, x: 20, y: 0, facing: 'forward', arcDegrees: 60 }],
    hitChance: 0.8,
    dodgeChance: 0,
    damageMultiplier: 1,
    cycleTimeMultiplier: 1,
    combatSpeed: 110,
    accelerationMetersPerSecond2: 35,
    turnRateRadiansPerSecond: 0.6,
    aiControlled: true,
  };
}
const arena = {
  width: 4200,
  height: 2600,
  attackerPosition: { x: 1800, y: 1300 },
  defenderPosition: { x: 2150, y: 1300 },
  attackerHeadingRadians: 0,
  defenderHeadingRadians: 0,
  exitPoint: { x: 300, y: 1300 },
  obstacles: [],
};
const own = createCombatant(setup('own'), 'attacker', arena);
const enemy = createCombatant(setup('enemy'), 'defender', arena);
for (const actor of [own, enemy]) {
  actor.velocity = { x: 0, y: 0 };
  actor.cooldowns = [0];
}
own.strategy = {
  kind: 'frontal',
  focus: 'forward',
  desiredRange: 1000,
  score: 1,
  reason: 'spacing',
};
let fireFrames = 0;
for (let frame = 0; frame < 50; frame++) {
  moveCombatant(own, enemy, 'attacker', 0.08, arena, []);
  if (weaponInArc(own, enemy.position, 0, rail.weapon)) fireFrames++;
}
assert(own.position.x < 1750, 'real RCS flight gains separation');
assert(fireFrames >= 25, 'retains a firing window rather than immediately turning stern to target');
assert.equal(own.combatIntent, 'ABSTAND GEWINNEN');
const detachedBefore = JSON.stringify(own);
const preference = combatSpacingPreference({
  ship: own,
  enemy,
  arena,
  desiredRange: 1000,
  kind: 'extend',
  speedFactor: 0.88,
});
const plan = planFlightManeuver({
  ship: own,
  target: { x: 900, y: 1300 },
  performance: {
    combatSpeed: 110,
    accelerationMetersPerSecond2: 35,
    turnRateRadiansPerSecond: 0.6,
  },
  clearance: 35,
  obstacles: [{ id: 'enemy', position: enemy.position, radius: 35, velocity: enemy.velocity }],
  continuousFlight: true,
  speedFactor: 0.88,
  preference,
});
assert(plan.safe, 'tactical commands still use the common swept collision check');
assert.equal(
  JSON.stringify(own),
  detachedBefore,
  'forecast does not mutate actor or weapon clocks'
);
const front = {
  seconds: 0.75,
  position: own.position,
  velocity: own.velocity,
  headingRadians: Math.atan2(enemy.position.y - own.position.y, enemy.position.x - own.position.x),
};
const back = { ...front, headingRadians: front.headingRadians + Math.PI };
assert(
  preference.score([front]) > preference.score([back]),
  'lost firing window reduces maneuver utility'
);
console.log(
  'PASS tactical spacing preserves bow fire and forecasts through the shared navigation planner'
);

// The same physical planner can choose a forward passing lane when a
// head-on closing pair has enough time to steer clear.
const crossing = createCombatant(setup('crossing'), 'attacker', arena);
const approaching = createCombatant(setup('approaching'), 'defender', arena);
crossing.velocity = { x: 85, y: 0 };
approaching.velocity = { x: -80, y: 0 };
approaching.headingRadians = Math.PI;
crossing.cooldowns = approaching.cooldowns = [0];
const pass = planFlightManeuver({
  ship: crossing,
  target: { x: 900, y: 1400 },
  performance: {
    combatSpeed: 110,
    accelerationMetersPerSecond2: 35,
    turnRateRadiansPerSecond: 0.6,
  },
  obstacles: [
    { id: 'enemy', position: approaching.position, radius: 30, velocity: approaching.velocity },
  ],
  clearance: 30,
  continuousFlight: true,
  speedFactor: 0.88,
  preference: combatSpacingPreference({
    ship: crossing,
    enemy: approaching,
    arena,
    desiredRange: 1000,
    kind: 'extend',
    speedFactor: 0.88,
  }),
});
assert(pass.safe);
assert.equal(pass.maneuver.kind, 'drive');
assert(Math.cos(pass.maneuver.heading) > 0, 'safe moving frontal pair can choose a forward pass');
assert(
  Math.abs(pass.trajectory.at(-1).y - crossing.position.y) > 60,
  'passing trajectory is lateral to the collision line'
);
