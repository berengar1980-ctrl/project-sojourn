'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const tow = read('src/ui/salvage/distress-tow-renderer.ts');
const salvage = read('src/ui/salvage/salvage-space-renderer.ts');
const combat = read('src/ui/combat/fleet-native-combat-renderer.ts');
const combatHook = read('src/ui/combat/combat-grapple-renderer.ts');
const registry = read('src/systems/ships/ship-registry.ts');
const tetherVisual = read('src/ui/ships/tether-visual.ts');

assert(
  tow.includes('projectHardpoint(wreckHook, wreckMounts'),
  'towing cable should attach to the wreck mount rather than its center'
);
assert(
  tow.includes("strokeStyle: '#606a70'"),
  'launched tow cable should be a subdued metal color'
);
assert(tow.includes("'#a5adb2'"), 'hook head should be silver-gray');
assert(tow.includes("from '../ships/tether-visual'"));
assert(combatHook.includes("from '../ships/tether-visual'"));
assert(tetherVisual.includes('export function drawTetherLine('));
assert(tetherVisual.includes('export function drawGrappleHook('));
assert(
  salvage.indexOf('drawDistressTow(') < salvage.indexOf('this.drawShip(geometry, timeSeconds)'),
  'tow cable must render below player ship'
);
const grappleIndex = combat.indexOf('drawCombatGrapple(');
const attackerDraw = combat.indexOf('this.drawShip(this.model.attacker');
const defenderDraw = combat.indexOf('this.drawShip(this.model.defender');
assert(
  grappleIndex >= 0 && attackerDraw > grappleIndex && defenderDraw > grappleIndex,
  'combat grapple must render below both vessels'
);
assert(combatHook.includes("'#697379'"));
assert(
  registry.includes("layer: 'below' as const"),
  'all registered grapple mounts must use below layer'
);
console.log('PASS silver grappling head, metallic cable, target mount and below-ship rendering');
