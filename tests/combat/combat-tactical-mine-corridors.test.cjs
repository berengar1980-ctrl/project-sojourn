'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { usefulMineCorridor } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-mines.ts'
);
const { avoidDetectedMine } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-movement.ts'
);

const ship = (x, y, vx = 0, vy = 0) => ({
  position: { x, y },
  velocity: { x: vx, y: vy },
  setup: {
    aiControlled: true,
    sensorCrewSkill: 100,
    sensorTier: 6,
    sensorRangeMeters: 1000,
    sensorRangeMultiplier: 1,
  },
});
const layer = ship(400, 300);
const approach = ship(80, 300, 120, 0);
assert.equal(
  usefulMineCorridor(layer, approach),
  true,
  'enemy trajectory approaches the mine zone'
);
assert.equal(
  usefulMineCorridor(layer, ship(80, 550, 120, 0)),
  false,
  'parallel path misses the mine zone'
);
assert.equal(
  usefulMineCorridor(layer, ship(80, 300, -120, 0)),
  false,
  'retreating enemy does not waste a mine'
);
const mine = {
  id: 1,
  owner: 'defender',
  position: { x: 250, y: 300 },
  definition: { id: 'mine-ion-1', kind: 'ion', triggerRadiusMeters: 90, stealth: 0, tier: 1 },
};
const pilot = ship(100, 300, 100, 0);
const evade = avoidDetectedMine(pilot, 'attacker', [mine], { x: 1, y: 0 });
assert(evade && Math.abs(evade.y) > 0.3, 'detectable mine ahead leads to lateral course change');
assert.equal(
  avoidDetectedMine(pilot, 'defender', [mine], { x: 1, y: 0 }),
  null,
  'own mines are ignored'
);
assert.equal(
  avoidDetectedMine(pilot, 'attacker', [{ ...mine, position: { x: 250, y: 600 } }], { x: 1, y: 0 }),
  null,
  'out-of-lane mine does not redirect AI'
);
console.log('PASS tactical mine corridor evaluation and lateral avoidance');

const { createParallelNativeDuels } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/parallel-native-duels.ts'
);
const { playerCombatView } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/career-player-combat-view.ts'
);
const { getShipMine } = loadStandaloneTypeScriptModule(root, 'src/data/combat/ship-mines.ts');
function mineShip(id, team, mines) {
  return {
    id,
    team,
    setup: {
      id,
      name: id,
      shipId: 'patrol-60m',
      shieldHp: 500,
      hullHp: 800,
      weapons: [],
      mines,
      hitChance: 0.7,
      dodgeChance: 0.1,
      damageMultiplier: 1,
      criticalChance: 0,
      cycleTimeMultiplier: 1,
      combatSpeed: 120,
    },
  };
}

for (const playerTeam of ['a', 'b']) {
  const ion = getShipMine('mine-ion-1');
  const player = mineShip('player', playerTeam, [ion, ion]);
  const enemy = mineShip('enemy', playerTeam === 'a' ? 'b' : 'a', []);
  const fleet = createParallelNativeDuels(
    [player, enemy],
    { width: 4200, height: 2600, asteroids: [], obstacles: [] },
    901
  );
  const playerActor = fleet.getActor('player');
  const opponent = fleet.getActor('enemy');
  playerActor.position = { x: 1200, y: 1200 };
  opponent.position = { x: 2600, y: 1200 };
  const service = fleet.duels[0];
  const view = playerCombatView(service, fleet, 'player', () => service.getSnapshot());
  assert.equal(usefulMineCorridor(playerActor, opponent), false);
  view.setTactic('attacker', 'minefield');
  fleet.tick(0.08);
  assert.equal(view.getSnapshot().attacker.mineCount, 2, 'tactic selection alone spends no mine');
  assert.equal(view.getSnapshot().mines.length, 0, 'distant enemies do not trigger deployment');

  // A genuinely approaching enemy now crosses the predicted mine corridor.
  playerActor.position = { x: 1200, y: 1200 };
  playerActor.velocity = { x: 0, y: 0 };
  opponent.position = { x: 900, y: 1200 };
  opponent.velocity = { x: 60, y: 0 };
  assert.equal(usefulMineCorridor(playerActor, opponent), true);
  fleet.tick(0.08);
  const state = view.getSnapshot();
  assert.equal(state.attacker.mineCount, 1, 'valid corridor consumes exactly one round');
  assert.equal(state.mines.length, 1, 'valid corridor permits deployment');
  assert.equal(state.mines[0].owner, 'attacker');
  assert.equal(state.mines[0].detection, 'identified', 'own mines are always visible');
  fleet.tick(0.08);
  assert.equal(view.getSnapshot().attacker.mineCount, 1, 'cooldown prevents a second mine');
}
