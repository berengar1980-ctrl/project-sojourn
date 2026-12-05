'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (module) => loadStandaloneTypeScriptModule(root, module);
const { applyCombatRamImpact } = load('src/systems/combat/combat-ram-impact.ts');
const { shieldFlashProfile } = load('src/ui/ships/shield-impact-renderer.ts');
const { advanceShieldImpacts } = load('src/systems/shields/shield-service.ts');

const weak = shieldFlashProfile({ source: 'laser', strength: 0.1 });
const strong = shieldFlashProfile({ source: 'laser', strength: 0.9 });
const ram = shieldFlashProfile({ source: 'ship', strength: 1 });
assert(strong.radius > weak.radius * 3);
assert(strong.branches > weak.branches);
assert(strong.arc > weak.arc);
assert(ram.radius > 2 && ram.arc > Math.PI * 0.9);
assert(ram.flash > 0.9);

function vessel(x, headingRadians, velocity, shieldHp = 100) {
  return {
    setup: {
      shipId: 'patrol-60m-player-01',
      shieldGeometry: { centerOffset: { x: 0, y: 0 }, radiusX: 30, radiusY: 20, modifier: 1 },
    },
    position: { x, y: 0 },
    velocity: { x: velocity, y: 0 },
    headingRadians,
    shieldHp,
    shieldMaxHp: 100,
    shieldImpacts: [],
    hullHp: 200,
    subsystems: { engine: 200 },
  };
}

const first = vessel(0, 0, 85);
const second = vessel(40, Math.PI, -85);
const runtime = {
  attacker: first,
  defender: second,
  elapsedSeconds: 2,
  combatLog: [],
  impactSerial: 0,
  recentImpacts: [],
};
assert(applyCombatRamImpact(runtime) > 0);
for (const ship of [first, second]) {
  assert.equal(ship.ramShieldImpacts.length, 1);
  const hit = ship.ramShieldImpacts[0];
  assert.equal(hit.source, 'ship');
  assert(hit.strength > 0.95);
  assert(hit.surfaceAnchor.x > 0.99);
  assert.equal(ship.shieldImpacts.length, 0, 'weapon impact identities remain untouched');
  assert.equal(advanceShieldImpacts(ship.ramShieldImpacts, 2).length, 0);
}
assert.equal(runtime.recentImpacts.length, 1, 'no additional damage event');
assert.equal(applyCombatRamImpact(runtime), 0);
assert.equal(first.ramShieldImpacts.length, 1);

const unshielded = vessel(40, Math.PI, -85, 0);
const protectedShip = vessel(0, 0, 85);
assert(
  applyCombatRamImpact({
    attacker: protectedShip,
    defender: unshielded,
    elapsedSeconds: 2,
    combatLog: [],
  }) > 0
);
assert.equal(unshielded.ramShieldImpacts, undefined);
assert.equal(protectedShip.ramShieldImpacts.length, 1);
console.log('PASS shield strength scaling, bilateral collision flashes, expiry and shield gating');
