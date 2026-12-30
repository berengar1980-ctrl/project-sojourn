'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { createCombatant } = load('src/systems/combat/strategic-combat-geometry.ts');
const { moveCombatant } = load('src/systems/combat/strategic-combat-movement.ts');
const { shipContact } = load('src/systems/combat/combat-ship-contact-geometry.ts');
const { usefulCombatBoost } = load('src/systems/combat/combat-boost-decision.ts');

const arena = {
  width: 5000,
  height: 4000,
  attackerPosition: { x: 1800, y: 1800 },
  defenderPosition: { x: 2180, y: 1800 },
  attackerHeadingRadians: 0,
  defenderHeadingRadians: 0,
  obstacles: [],
};

function setup(id, speed, reinforced) {
  return {
    id,
    name: id,
    shipId: 'patrol-60m-variant-01',
    shieldHp: 100,
    hullHp: reinforced ? 300 : 120,
    weapons: [],
    armor: reinforced ? { front: 0.15 } : {},
    combatSpeed: speed,
    accelerationMetersPerSecond2: 35,
    turnRateRadiansPerSecond: 0.65,
    aiControlled: true,
    aiAggression: 90,
  };
}

/**
 * A scripted opponent drifts across the charge with optional independent
 * rotation (RCS can rotate a hull without rotating its momentum). The rammer
 * uses the production combat movement, boost, route search and contact envelope.
 * Stop on contact or the first aborted impact; a later retry is not a hit.
 */
function terminalCharge(distance, targetSpeed, targetYaw) {
  const attacker = createCombatant(setup('rammer', 120, true), 'attacker', arena);
  const defender = createCombatant(setup('drifting-target', targetSpeed, false), 'defender', arena);
  defender.position = { x: attacker.position.x + distance, y: attacker.position.y };
  attacker.velocity = { x: 100, y: 0 };
  defender.velocity = { x: 0, y: targetSpeed };
  defender.headingRadians = Math.PI / 2;
  attacker.ramApproach = { side: 1, phase: 'impact', intercept: true };
  for (let frame = 0; frame < 150; frame++) {
    if (frame >= 11) defender.headingRadians += targetYaw * 0.08;
    defender.turnRateRadiansPerSecond = frame >= 11 ? targetYaw : 0;
    defender.position.x += defender.velocity.x * 0.08;
    defender.position.y += defender.velocity.y * 0.08;
    moveCombatant(attacker, defender, 'attacker', 0.08, arena, []);
    const contact = shipContact(attacker, defender);
    if (contact.distance <= contact.required) return true;
    if (attacker.ramApproach?.phase !== 'impact') return false;
  }
  return false;
}

// The original main revision hits 13/18 of these controlled terminal charges.
for (const distance of [260, 420]) {
  for (const speed of [55, 95, 125]) {
    for (const yaw of [0, 0.65, -0.65]) {
      assert(
        terminalCharge(distance, speed, yaw),
        'committed charge missed the drifting target: ' + JSON.stringify({ distance, speed, yaw })
      );
    }
  }
}

const own = createCombatant(setup('boost-check', 120, true), 'attacker', arena);
const enemy = createCombatant(setup('boost-target', 100, false), 'defender', arena);
own.ramApproach = { side: 1, phase: 'impact' };
const boost = (range) => usefulCombatBoost(own, enemy, range, 300, true, 1);
assert(!boost(420), 'save the full charge for a closer impact');
assert(boost(350), 'full charge can engage within the viable impact range');
own.boostSeconds = 1.5;
assert(!boost(350), 'partial charge must not be spent too early');
assert(boost(100), 'partial charge can still assist a close impact');
own.boostActive = true;
assert(boost(360), 'an aligned, safe ongoing burst is not cut by a brief range change');
own.ramApproach.phase = 'flank';
assert(!boost(100), 'a restaging ship does not burn its boost');
console.log(
  'PASS 18/18 terminal ram contacts, fixed drift versus hull yaw, and launch range by boost charge'
);
