'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { addHullScar } = load('src/systems/combat/combat-hull-scars.ts');
const { CombatHullParticles } = load('src/ui/combat/combat-damage-visual.ts');
const ship = {
  position: { x: 200, y: 100 },
  velocity: { x: 0, y: 0 },
  headingRadians: 0,
  hullHp: 80,
  hullMaxHp: 100,
};
addHullScar(ship, { x: 220, y: 104 }, 0);
assert.equal(ship.hullScars, undefined, 'zero hull damage leaves no marks');
addHullScar(ship, { x: 220, y: 104 }, 20);
assert.deepEqual(ship.hullScars[0].local, { x: 20, y: 4 });
ship.headingRadians = Math.PI / 2;
ship.hullHp = 65;
addHullScar(ship, { x: 196, y: 120 }, 15, { x: 100, y: 120 });
assert(Math.abs(ship.hullScars[1].local.x - 20) < 0.00001);
assert(Math.abs(ship.hullScars[1].local.y - 4) < 0.00001);
assert.equal(ship.hullScars.length, 2, 'different hits retain their individual marks');
assert(Math.abs(ship.hullScars[1].weaponSource.x - 20) < 0.00001);
assert(Math.abs(ship.hullScars[1].weaponSource.y - 100) < 0.00001);

function simulate(severity) {
  const effects = new CombatHullParticles();
  const colors = new Map();
  const context = {
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    arc() {},
    set globalAlpha(_) {},
    set fillStyle(value) {
      this.color = value;
    },
    fill() {
      colors.set(this.color, (colors.get(this.color) ?? 0) + 1);
    },
  };
  const fighter = {
    ...ship,
    hullScars: [{ id: 1, local: { x: 10, y: 0 }, damage: 15, severity }],
  };
  const geometry = { center: { x: 200, y: 100 }, angle: 0, width: 80, height: 40 };
  for (let i = 1; i <= 100; i += 1) {
    effects.update(context, fighter, geometry, null, undefined, 80, i * 0.05, 1);
  }
  return colors;
}
assert(!simulate(0.1).has('#55565b'), 'light hits do not emit persistent smoke');
assert(simulate(0.5).has('#55565b'), 'medium hits emit smoke at their impact');
const heavy = simulate(1);
assert(heavy.has('#ff8427'), 'heavy hits emit fire');
assert(heavy.has('#a4a8aa'), 'heavy hits eject temporary metal fragments');
const rendererPath = path.join(root, 'src/ui/combat/fleet-native-combat-renderer.ts');
const render = fs.readFileSync(rendererPath, 'utf8');
assert(render.includes('drawCombatDamageParticles('));
assert(!render.includes('DistressDamageParticles'), 'no scripted distress emitters');
console.log('PASS ship-local hull scars and severity-dependent smoke, fire and debris');
