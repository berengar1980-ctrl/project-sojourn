'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { previewCombatFire, completeCombatDiagnostics } = load(
  'src/systems/combat/combat-ai-diagnostics.ts'
);
const { getShipComponent } = load('src/systems/ships/ship-component-service.ts');
const { createStrategicCombatService } = load('src/systems/combat/strategic-combat-service.ts');
const rail = getShipComponent('weapon', 'weapon-railgun-1');
const setup = (id) => ({
  id,
  name: id,
  shipId: 'patrol-60m-player-01',
  shieldHp: 500,
  hullHp: 500,
  weapons: [rail],
  hitChance: 0.9,
  dodgeChance: 0.1,
  damageMultiplier: 1,
  criticalChance: 0.1,
  cycleTimeMultiplier: 1,
  combatSpeed: 100,
});
const arena = {
  width: 4000,
  height: 3000,
  attackerPosition: { x: 1000, y: 1200 },
  defenderPosition: { x: 1300, y: 1200 },
  obstacles: [],
};
const combat = createStrategicCombatService(setup('a'), setup('b'), 811, arena);
const a = combat.getParallelActor('attacker');
const b = combat.getParallelActor('defender');
a.headingRadians = 0;
a.cooldowns[0] = 0;
const read = (field = arena, now = 0) => previewCombatFire(a, b, field, now);
const before = structuredClone(a);
assert.deepEqual(read().selectedVolley, [0]);
assert.deepEqual(a, before, 'preview does not mutate live actor');
a.cooldowns[0] = 4;
assert.equal(read().weapons[0].blocked, 'cooldown');
a.cooldowns[0] = 0;
a.nextFireDecisionAt = 1;
assert.equal(read().weapons[0].schedulerStatus, 'waiting-ship-cadence');
a.nextFireDecisionAt = 0;
a.headingRadians = Math.PI;
assert.equal(read().weapons[0].blocked, 'outside-arc');
a.headingRadians = 0;
assert.equal(
  read({ ...arena, obstacles: [{ id: 'rock', position: { x: 1150, y: 1200 }, radius: 40 }] })
    .weapons[0].blocked,
  'blocked-line-of-sight'
);
a.powerFault = 'weapons';
assert.equal(read().globalBlock, 'power-fault');
delete a.powerFault;
b.position.x = 3900;
assert.equal(read().weapons[0].blocked, 'out-of-range');
const first = createStrategicCombatService(setup('a'), setup('b'), 99, arena);
const second = createStrategicCombatService(setup('a'), setup('b'), 99, arena);
for (let i = 0; i < 40; i++) {
  first.advance(0.08);
  second.advance(0.08);
  previewCombatFire(
    first.getParallelActor('attacker'),
    first.getParallelActor('defender'),
    first.getArena(),
    first.getSnapshot().elapsedSeconds
  );
  completeCombatDiagnostics([first]);
  assert.deepEqual(first.getSnapshot(), second.getSnapshot());
}
console.log(
  'PASS actual fire gates, non-mutating previews and identical seeded combat with diagnostics'
);
