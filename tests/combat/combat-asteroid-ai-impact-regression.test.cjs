'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

const movement = read('src/systems/combat/strategic-combat-movement.ts');
const steering = read('src/systems/combat/combat-route-steering.ts');
const routing = read('src/systems/combat/combat-asteroid-routing.ts');
const physics = read('src/systems/combat/combat-asteroid-contacts.ts');
const renderer = read('src/ui/combat/combat-hull-impact-renderer.ts');
const weapons = read('src/systems/combat/strategic-combat-weapons.ts');

assert(
  movement.includes('steerCombatRoute(') &&
    movement.includes('clock.advance(') &&
    movement.includes('const clock = commandClock(combatant)') &&
    !steering.includes('combatRouteHeading('),
  'tactical goals delegate physical avoidance to the shared maneuver runtime'
);
assert(
  steering.includes('asteroidCoverHeading(combatant, enemy, arena)'),
  'cover remains a tactical goal rather than a second movement controller'
);
assert(
  routing.includes('fieldRouteLegClear(') && routing.includes('fieldRouteTarget('),
  'legacy geometric route utility retains its clearance contract during migration'
);
assert(
  physics.includes('shipContactMassProperties') &&
    physics.includes('resolveShieldCollisions(') &&
    !physics.includes('resistance'),
  'rock displacement follows the shared physical mass ratio without mode-specific damping'
);
assert(renderer.includes("impact.layer === 'obstacle'"), 'obstacle impacts have a visual effect');
assert(
  renderer.includes("impact.weaponKind === 'missile'"),
  'missile impact has specific visual treatment'
);
assert(
  renderer.includes("impact.weaponKind === 'rail'"),
  'rail impact has specific visual treatment'
);
assert(
  weapons.includes('noteRuntimeImpact(runtime'),
  'weapon collisions emit impact notifications'
);
console.log('PASS unified asteroid route and existing impact rendering guards');
