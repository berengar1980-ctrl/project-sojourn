'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const load = (file) => loadStandaloneTypeScriptModule(path.resolve(__dirname, '../..'), file);
const { createPodField, createPodRecoveryBattle, podRecoveryRoster } = load(
  'src/app/pod-recovery-fleet.ts'
);
const { getShipDefinition } = load('src/systems/ships/ship-registry.ts');
const { createPlayerCombatant } = load('src/app/game-controller-combat.ts');
const playerSetup = createPlayerCombatant(getShipDefinition('salvage-100m-player-01'), {});
const maps = new Set();
for (let seed = 1; seed <= 12; seed++) {
  const ships = podRecoveryRoster(seed);
  assert.deepEqual(ships, podRecoveryRoster(seed));
  assert.equal(new Set(ships.map((s) => s.id)).size, 11);
  for (const team of ['a', 'b'])
    assert.equal(ships.filter((s) => s.team === team).length, team === 'a' ? 5 : 6);
  for (const { id, setup } of ships) {
    assert.equal(id, setup.id);
    assert.equal(getShipDefinition(setup.shipId).role, 'patrol');
    assert.match(id, /^rescue-/);
    assert.ok(setup.weapons.length, setup.shipId);
  }
  const { map, field } = createPodField(seed, 'rescue');
  const fleet = createPodRecoveryBattle(field, playerSetup);
  maps.add(map.id);
  assert.equal(fleet.fieldActors().length, 12);
  const state = fleet.tick(0.05);
  assert.equal(state.duels.length, 6);
  assert.ok(state.duels.every((d) => d.elapsedSeconds > 0));
}
assert.equal(maps.size, 4);

const { PodRecoveryScene } = load('src/app/pod-recovery-scene.ts');
const { narrowsSector } = load('src/data/maps/narrows-sector.ts');
const { createSectorSalvageEventService } = load(
  'src/systems/salvage/sector-salvage-event-service.ts'
);
const { salvageOfferVisible } = load('src/core/career-access.ts');
const events = createSectorSalvageEventService(narrowsSector, 31);
const origin = narrowsSector.locations[0].position;
events.advanceDay(1, origin, true);
events.offerCareerSignal(origin, 'pod-recovery');
events.offerCareerSignal(origin, 'pod-recovery');
const pods = events.playerVisible.filter((e) => e.type === 'pod-recovery');
assert.equal(pods.length, 1);
const [signal] = pods;
assert.equal(salvageOfferVisible({ shipRole: 'salvage', careerLevel: 4 }, signal), false);
assert.ok(salvageOfferVisible({ shipRole: 'salvage', careerLevel: 5 }, signal));
assert.ok(events.acceptForPlayer(signal.id));
assert.ok(!events.claimForNpc(signal.id, 'outsider'));
const { field } = createPodField(4, signal.id);
const options = { ship: getShipDefinition('salvage-100m-player-01'), log: { write: () => {} } };
const mission = new PodRecoveryScene(field, options, 350);
assert.equal(mission.presentation().ships.length, 11);
const pod = field.wrecks[0];
const position = { x: pod.position.x - 70, y: pod.position.y };
const service = {
  getShipState: () => ({ position, velocity: { x: 0, y: 0 }, headingRadians: 0 }),
  getShipSystems: () => ({ hull: { currentHp: 900 }, shield: { currentHp: 500 } }),
  receiveCrossfire: () => {},
};
const context = { options, field, service };
mission.tick(context, 0.05);
assert.ok(mission.snapshot().progress > 0);
position.x -= 900;
mission.tick(context, 0.05);
assert.equal(mission.snapshot().progress, 0);
position.x += 900;
for (let i = 0; i < 82; i++) mission.tick(context, 0.05);
assert.ok(mission.recovered, JSON.stringify(mission.snapshot()));
assert.ok(events.extractPod(signal.id));
const restored = createSectorSalvageEventService(narrowsSector, 31, events.exportState());
const destination = restored.event(signal.id).distressTowDestinationId;
assert.ok(destination);
assert.equal(restored.finishTowAtLocation('wrong'), null);
assert.equal(restored.finishTowAtLocation(destination).rewardCredits, 4500);
assert.equal(restored.finishTowAtLocation(destination), null);
const failed = new PodRecoveryScene(createPodField(3, 'lost').field, options, 350);
failed.advancePickup(119, false);
failed.advancePickup(4, true);
assert.equal(failed.snapshot().oxygen, 0);
assert.ok(!failed.recovered);
assert.equal(
  field.wrecks.some((w) => w.id === pod.id),
  false
);
assert.ok(!restored.playerVisible.some((e) => e.id === signal.id));

const { WreckClaimRegistry } = load('src/systems/operations/wreck-claim-registry.ts');
const { createShipLoadoutService } = load('src/systems/ships/ship-loadout-service.ts');
const { seededLocalGate } = load('src/core/local-space-exit.ts');
let panel;
let view;
const { createSalvageScene } = loadStandaloneTypeScriptModule(
  path.resolve(__dirname, '../..'),
  'src/app/game-controller-salvage.ts',
  {
    'src/ui/salvage/salvage-space-panel.ts': {
      createSalvageSpacePanel: (callbacks) => {
        panel = callbacks;
        view = callbacks.model;
        return {
          update: (model) => {
            view = model;
          },
          destroy: () => {},
        };
      },
    },
  }
);
const location = {
  id: signal.id,
  name: signal.title,
  activities: { salvage: true },
  dangerLevel: 2,
};
const realField = createPodField(4, signal.id).field;
const installed = createShipLoadoutService().get(options.ship);
const start = realField.wrecks[0].position;
let outcome = null;
const scene = createSalvageScene({
  ...options,
  field: realField,
  sectorEvent: signal,
  seed: 4,
  location,
  sectorNpcs: [],
  player: { cargo: {} },
  getCurrentDay: () => 1,
  runtimeOptions: { installed },
  economy: {},
  npcEconomy: {},
  playerStart: { x: start.x - 130, y: start.y },
  wreckClaims: new WreckClaimRegistry(),
  componentInventory: { list: () => [] },
  audio: { updatePlayerRcs: () => {} },
  onPodExit: (id, success) => {
    outcome = [id, success];
  },
  onReturnToStarMap: () => {},
});
assert.equal(view.rescue.range, 340);
const rescueMarks = new Map(
  podRecoveryRoster(realField.seed).map((ship) => [ship.id, ship.setup.insignia])
);
assert.equal(view.npcShips.filter((n) => n.id.startsWith('rescue-')).length, 11);
for (const ship of view.npcShips.filter((n) => n.id.startsWith('rescue-'))) {
  assert.deepEqual(ship.insignia, rescueMarks.get(ship.id));
}
for (let i = 0; i < 100; i++) scene.tick(0.05);
scene.refresh();
for (const ship of view.npcShips.filter((n) => n.id.startsWith('rescue-'))) {
  assert.deepEqual(ship.insignia, rescueMarks.get(ship.id));
}
assert.ok(view.rescue.recovered, JSON.stringify(view.rescue));
panel.onReturnToStarMap();
assert.equal(outcome, null);
const gate = seededLocalGate(realField.width, realField.height, realField.seed);
panel.onNavigate(gate);
for (let i = 0; i < 1800 && outcome === null; i++) {
  scene.tick(0.05);
  if (i % 20 === 0) panel.onReturnToStarMap();
}
assert.deepEqual(outcome, [signal.id, true]);
scene.destroy();

const exposed = createPodField(4, 'crossfire').field;
const danger = new PodRecoveryScene(exposed, options, 0);
const center = { x: exposed.width / 2, y: exposed.height / 2 };
let shieldHp = 500;
const exposedService = {
  getShipState: () => ({ position: center, velocity: { x: 0, y: 0 }, headingRadians: 0 }),
  getShipSystems: () => ({ hull: { currentHp: 900 }, shield: { currentHp: shieldHp } }),
  receiveCrossfire: (condition) => {
    shieldHp = condition.shieldHp;
  },
};
for (let i = 0; i < 900 && shieldHp === 500; i++) {
  danger.tick({ options, field: exposed, service: exposedService }, 1 / 30);
}
assert.ok(shieldHp < 500, 'nearby recovery ship receives live targeted damage');
assert.ok(!danger.recovered);
assert.equal(
  danger.fleet.getCombatOwner('player'),
  null,
  'Recovery ship keeps its civilian flight owner'
);

const guardField = createPodField(4, 'guard-test').field;
const guardBattle = createPodRecoveryBattle(guardField, playerSetup);
const guardRoster = podRecoveryRoster(guardField.seed);
const guardId = guardRoster.at(-1).id;
const player = guardBattle.getActor('player');
const guard = guardBattle.getActor(guardId);
const podPosition = guardField.wrecks[0].position;
player.position = { x: 80, y: 80 };
const originalPlayerPosition = { ...player.position };
guardBattle.advance(0.05);
assert.deepEqual(
  player.position,
  originalPlayerPosition,
  'External recovery ship must never be driven by the fleet'
);
assert.equal(guard.combatIntent, 'KAPSELWACHE');
const firstAttacker = guardRoster.find((ship) => ship.team === 'a');
const firstDefender = guardRoster.find((ship) => ship.team === 'b');
guardBattle.getActor(firstAttacker.id).hullHp = 0;
guardBattle.advance(0.05);
const freeOwner = guardBattle.getCombatOwner(firstDefender.id);
assert.equal(
  freeOwner.service.getStatus().attackerId,
  'player',
  'Free defender prioritizes recovery over remaining attackers'
);
assert.equal(
  guardBattle.getActor(guardId),
  guard,
  'The same guard actor survives role transitions'
);
player.position = { x: podPosition.x - 100, y: podPosition.y };
guardBattle.advance(0.05);
assert.notEqual(
  guard.combatIntent,
  'KAPSELWACHE',
  'Approaching salvager activates guard combat movement'
);
assert.equal(guardBattle.getCombatOwner('player'), null);
