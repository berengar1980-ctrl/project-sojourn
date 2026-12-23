'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { createCombatant } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-geometry.ts'
);
const { advanceRuntimeMines } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-mines.ts'
);
const { getShipMine } = loadStandaloneTypeScriptModule(root, 'src/data/combat/ship-mines.ts');
const arena = {
  width: 1800,
  height: 1100,
  attackerPosition: { x: 500, y: 500 },
  defenderPosition: { x: 900, y: 500 },
  exitPoint: { x: 100, y: 500 },
};
const setup = (id, shieldHp) => ({
  id,
  name: id,
  shipId: 'test',
  nominalLengthMeters: 60,
  shieldHp,
  hullHp: 120,
  weapons: [],
  hitChance: 0.8,
  dodgeChance: 0,
  damageMultiplier: 1,
  criticalChance: 0,
  cycleTimeMultiplier: 1,
});

for (const kind of ['ion', 'shaped-charge', 'hunter']) {
  const definition = getShipMine('mine-' + kind + '-1');
  assert(definition);
  const attacker = createCombatant(setup('a', 0), 'attacker', arena);
  const defender = createCombatant(setup('b', 100), 'defender', arena);
  const mine = {
    id: 1,
    owner: 'attacker',
    position: { x: 500, y: 500 },
    armedSeconds: 0.7,
    pursuitRemaining: definition.pursuitSeconds,
    definition,
  };
  const runtime = {
    attacker,
    defender,
    mines: [mine],
    impactSerial: 0,
    recentImpacts: [],
    combatLog: [],
    elapsedSeconds: 0,
  };
  for (const armedSeconds of [0, 1]) {
    const crossing = {
      ...runtime,
      recentImpacts: [],
      mines: [{ ...mine, armedSeconds }],
      arena: {
        ...arena,
        asteroids: [{ position: { x: 550, y: 500 }, velocity: { x: 1000, y: 0 }, radius: 6 }],
      },
    };
    advanceRuntimeMines(crossing, 0.1);
    assert.equal(crossing.mines.length, 0);
    assert.equal(crossing.recentImpacts.length, armedSeconds ? 0 : 1);
    assert.equal(defender.shieldHp, 100);
  }
  advanceRuntimeMines(runtime, 0.8);
  assert.equal(mine.position.x, 500, 'armed mines must wait outside activation range');
  assert.equal(mine.pursuitRemaining, definition.pursuitSeconds);
  defender.position = { x: 500 + definition.triggerRadiusMeters, y: 500 };
  advanceRuntimeMines(runtime, 0.1);
  const firstSpeed = mine.homingSpeed;
  assert(firstSpeed > 0 && firstSpeed < definition.pursuitSpeedMetersPerSecond);
  assert.equal(runtime.impactSerial, 0, 'entering activation range is not a detonation');
  advanceRuntimeMines(runtime, 0.1);
  assert(mine.homingSpeed > firstSpeed, 'mine accelerates');
  for (let i = 0; i < 50 && runtime.mines.length; i++) advanceRuntimeMines(runtime, 0.05);
  assert.equal(runtime.mines.length, 0, 'mine detonates on contact');
  assert.equal(runtime.recentImpacts.length, 1);
  assert.equal(runtime.lastImpact.mineBlast.kind, definition.kind);
  assert.equal(runtime.lastImpact.mineBlast.radiusMeters, definition.blastRadiusMeters);
  assert(defender.shieldHp < 100);
  assert.equal(defender.hullHp, 120);
}
console.log('PASS proximity mine activation, accelerating approach and typed contact detonation');
