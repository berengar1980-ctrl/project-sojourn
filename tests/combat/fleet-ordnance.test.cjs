'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { createParallelNativeDuels } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/parallel-native-duels.ts'
);

function ship(id, team) {
  return {
    id,
    team,
    setup: {
      id,
      name: id,
      shipId: 'patrol-60m',
      shieldHp: 1000,
      hullHp: 1200,
      weapons: [],
      hitChance: 0.7,
      dodgeChance: 0.1,
      damageMultiplier: 1,
      criticalChance: 0,
      cycleTimeMultiplier: 1,
      combatSpeed: 100,
      preferredTactic: 'fight',
    },
  };
}
const arena = { width: 4200, height: 2600, asteroids: [], obstacles: [] };

const load = (name) => loadStandaloneTypeScriptModule(root, 'src/' + name + '.ts');
const { createStrategicCombatService: create } = load('systems/combat/strategic-combat-service');
const { combatImpactEvents } = load('systems/combat/combat-log-analysis');
const { getShipMine } = load('data/combat/ship-mines');
const { advanceCombatFrame } = load('core/simulation-step');
const a = ship('player', 'a'),
  b = ship('first', 'b'),
  c = ship('second', 'b');
const clone = (value) => JSON.parse(JSON.stringify(value));
function scenario(switchTarget = true) {
  const save = clone(create(a.setup, b.setup, 77, arena).exportCareerState());
  const state = save.runtime;
  const origin = { x: 1800, y: 1200 };
  state.attacker.position = { x: 1000, y: 1200 };
  state.defender.position = { x: 2000, y: 1200 };
  state.projectileSerial = 1;
  state.projectiles.push({
    id: 1,
    owner: 'attacker',
    target: 'defender',
    kind: 'missile',
    family: 'guided_missile',
    origin,
    position: origin,
    speed: 360,
    direction: { x: 1, y: 0 },
    ttlSeconds: 3,
    shieldDamage: 15,
    hullDamage: 15,
    critical: false,
  });
  state.mines.push({
    id: 1,
    owner: 'attacker',
    definition: getShipMine('mine-ion-1'),
    position: { x: 2000, y: 1200 },
    armedSeconds: 0.22,
    pursuitRemaining: 2,
  });
  state.mineSerial = 1;
  state.thrownAsteroids.push({
    phase: 'flight',
    owner: 'attacker',
    asteroidId: 'rock',
    asteroidKind: 'resource',
    initialRotation: 0.73,
    ageSeconds: 0,
    radius: 12,
    position: { x: 1200, y: 1400 },
    velocity: { x: 140, y: 0 },
    origin,
  });
  const service = create(a.setup, b.setup, 77, arena, save);
  const fleet = createParallelNativeDuels([a, b], arena, 77, undefined, undefined, service);
  assert(fleet.addShip(c, 'b'));
  fleet.getActor('second').position = { x: 3000, y: 1600 };
  if (switchTarget) assert(fleet.selectPlayerTarget('player', 'second'));
  return { fleet, service };
}
const { playerCombatView } = load('systems/combat/career-player-combat-view');
const duel = scenario(false);
const view = playerCombatView(duel.service, duel.fleet, 'first', () => duel.service.getSnapshot());
assert.equal(view.getSnapshot().attacker.id, 'first');
assert.equal(view.getSnapshot().projectiles[0].owner, 'defender');
assert.equal(view.getSnapshot().thrownAsteroids[0].owner, 'defender');
for (let i = 0; i < 10; i++) duel.fleet.tick(0.08);
const oriented = combatImpactEvents(view.getSnapshot());
assert(
  oriented.some(
    (hit) => hit.kind === 'mine' && hit.targetShipId === 'first' && hit.sourceShipId === 'player'
  )
);
const { fleet, service } = scenario();
const before = service.getSnapshot();
for (const flight of [before.projectiles[0], before.mines[0], before.thrownAsteroids[0]]) {
  assert.equal(flight.sourceShipId, 'player');
  assert.equal(flight.targetShipId, 'first');
}
const saved = clone(service.exportCareerState());
const restored = create(
  service.getParallelActor('attacker').setup,
  service.getParallelActor('defender').setup,
  77,
  arena,
  saved,
  true
);
assert.deepEqual(restored.getSnapshot().projectiles, before.projectiles);
assert.deepEqual(restored.getSnapshot().thrownAsteroids, before.thrownAsteroids);
assert.equal(restored.getSnapshot().thrownAsteroids[0].asteroidKind, 'resource');
saved.runtime.pending[0].projectiles[0].direction.x = null;
assert.throws(() =>
  create(
    service.getParallelActor('attacker').setup,
    service.getParallelActor('defender').setup,
    77,
    arena,
    saved,
    true
  )
);
const second = fleet.getActor('second');
const hp = (actor) => actor.hullHp + actor.shieldHp;
const secondHp = hp(second);
const first = fleet.getActor('first');
const firstHp = hp(first);
fleet.tick(0.08);
const step = service.getSnapshot();
assert.equal(step.projectiles[0].ttlSeconds, 2.92);
assert.equal(step.thrownAsteroids[0].ageSeconds, 0.08);
for (let i = 0; i < 10; i++) fleet.tick(0.08);
assert(hp(first) < firstHp);
assert.equal(hp(second), secondHp);
const hits = combatImpactEvents(service.getSnapshot()).filter((h) => h.targetShipId === 'first');
assert(hits.some((h) => h.kind === 'mine'));
assert(hits.some((h) => h.impact.weaponKind === 'missile' && !h.impact.mineBlast));
assert.equal(new Set(hits.map((h) => h.impact.serial)).size, hits.length);
hits[0].impact.position.x = -500;
assert(!service.getSnapshot().recentImpacts.some((h) => h.position.x === -500));
const lost = scenario();
const actors = new Map(lost.fleet.fieldActors().map((actor) => [actor.setup.id, actor]));
const frame = {
  actors,
  dt: 0.08,
  elapsed: 1,
  escaped: new Set(['first']),
  hostile: (source, target) => target === 'second',
  obstacles: () => [],
};
actors.get('player').position = { x: 2000, y: 1200 };
for (let i = 0; i < 4; i++) lost.service.advanceOrdnance(frame);
assert(lost.service.getSnapshot().projectiles[0].missed);
assert.equal(lost.service.getSnapshot().mines[0].targetShipId, 'first');
actors.get('second').position = { x: 2000, y: 1200 };
lost.service.advanceOrdnance(frame);
assert.equal(lost.service.getSnapshot().mines[0].targetShipId, 'second');
for (let i = 0; i < 40; i++) lost.service.advanceOrdnance(frame);
assert.equal(lost.service.getSnapshot().projectiles.length, 0);
assert.equal(lost.service.getSnapshot().mines.length, 0);
const steps = [];
for (const dt of [-1, 0, Infinity, NaN, 5]) advanceCombatFrame(dt, (x) => steps.push(x));
assert.deepEqual(steps, [0.08, 0.08, 0.08]);
console.log('PASS native fleet target switch, ordnance, checkpoint and frame timing');
