'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { pulseCombatTractor } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-tractor-pulse.ts'
);
const tetherGeometry = loadStandaloneTypeScriptModule(root, 'src/core/tether-geometry.ts');
const { tetherAxis } = tetherGeometry;
assert.deepEqual(tetherAxis({ x: 10, y: 5 }, { x: 22, y: 21 }), {
  distance: 20,
  normal: { x: 0.6, y: 0.8 },
});
assert.equal(
  tetherGeometry.projectTetherRadialVelocity(
    { x: 3, y: 4 },
    tetherAxis({ x: 0, y: 0 }, { x: 0, y: 1 })
  ),
  4
);
const mkShip = (range) => ({
  position: { x: 500, y: 500 },
  velocity: { x: 0, y: 0 },
  speed: 0,
  hullHp: 100,
  tactic: 'fight',
  setup: { name: 'Tester', tractorRangeMeters: range },
  subsystems: { tractor: range > 0 ? 100 : 0 },
});
const ship = mkShip(600);
const enemy = mkShip(0);
enemy.position.x = 750;
enemy.velocity.x = 100;
const runtime = { elapsedSeconds: 2, combatLog: [], beams: [], beamSerial: 0, lastEvent: '' };
pulseCombatTractor(runtime, 'attacker', ship, enemy, 0.08);
assert(enemy.velocity.x < 100, 'installed tractor slows a separating enemy');
assert(runtime.combatLog.some((event) => event.detail.includes('TRAKTORIMPULS')));
assert.equal(runtime.beams.length, 1, 'tractor use creates a visible pulse');
assert.equal(runtime.beams[0].kind, 'tractor');
const once = enemy.velocity.x;
pulseCombatTractor(runtime, 'attacker', ship, enemy, 0.08);
assert.equal(enemy.velocity.x, once, 'tractor pulse obeys cooldown');
assert.equal(runtime.beams.length, 1, 'cooldown prevents duplicate visual pulses');
ship.setup.tractorRangeMeters = 0;
ship.tractorPulseCooldown = 0;
pulseCombatTractor(runtime, 'attacker', ship, enemy, 0.08);
assert.equal(enemy.velocity.x, once, 'ships without tractor cannot fire pulse');
console.log('PASS tractor pulse range, equipment and cooldown');

const blockedShip = mkShip(600);
const blockedEnemy = mkShip(0);
blockedEnemy.position.x = 750;
blockedEnemy.velocity.x = 100;
const blockedRuntime = {
  elapsedSeconds: 2,
  combatLog: [],
  beams: [],
  beamSerial: 0,
  lastEvent: '',
  arena: {
    width: 1800,
    height: 1200,
    obstacles: [{ id: 'rock', position: { x: 625, y: 500 }, radius: 40 }],
  },
};
pulseCombatTractor(blockedRuntime, 'attacker', blockedShip, blockedEnemy, 0.08);
assert.equal(blockedEnemy.velocity.x, 100, 'blocked beam applies no impulse');
assert.equal(blockedRuntime.beams.length, 0, 'blocked pulse creates no beam');
assert.equal(blockedShip.tractorPulseCooldown, 0, 'blocked pulse spends no cooldown');
