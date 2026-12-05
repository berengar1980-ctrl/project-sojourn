'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { createStrategicCombatService } = load('src/systems/combat/strategic-combat-service.ts');
const { createParallelNativeDuels } = load('src/systems/combat/parallel-native-duels.ts');

function setup(id, shieldHp) {
  return {
    id,
    name: id,
    shipId: 'patrol-60m',
    shieldHp,
    shieldMaxHp: 100,
    hullHp: 500,
    weapons: [],
    hitChance: 0.7,
    dodgeChance: 0.1,
    damageMultiplier: 1,
    criticalChance: 0,
    cycleTimeMultiplier: 1,
    combatSpeed: 100,
    preferredTactic: 'fight',
  };
}
const arena = () => ({ width: 7600, height: 5600, obstacles: [], asteroids: [] });
const duel = createStrategicCombatService(setup('a', 0), setup('b', 35), 713, arena());
for (let i = 0; i < 100; i += 1) {
  duel.advance(0.08);
  const state = duel.getSnapshot();
  assert.equal(state.attacker.shieldHp, 0);
  assert(state.defender.shieldHp <= 35);
}
const fleet = createParallelNativeDuels(
  [
    { id: 'a', team: 'a', setup: setup('a', 0) },
    { id: 'b', team: 'b', setup: setup('b', 35) },
    { id: 'c', team: 'b', setup: setup('c', 60) },
  ],
  arena(),
  713
);
for (let i = 0; i < 100; i += 1) {
  fleet.tick(0.08);
  assert.equal(fleet.getActor('a').shieldHp, 0);
  assert(fleet.getActor('b').shieldHp <= 35);
  assert(fleet.getActor('c').shieldHp <= 60);
}
console.log('PASS depleted shields cannot recharge during native duel or fleet combat');
