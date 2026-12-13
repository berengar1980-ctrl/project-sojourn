'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const load = (file) => loadStandaloneTypeScriptModule(path.resolve(__dirname, '../..'), file);
const { narrowsSector } = load('src/data/maps/narrows-sector.ts');
const { createSectorSalvageEventService } = load(
  'src/systems/salvage/sector-salvage-event-service.ts'
);
const { salvageOfferVisible } = load('src/core/career-access.ts');
const { generateSectorSalvageEventField: generate } = load(
  'src/systems/salvage/salvage-event-field-generator.ts'
);
const { createSalvageFieldService } = load('src/systems/salvage/salvage-field-service.ts');
const { completeSalvageSectorEvent: complete } = load(
  'src/app/game-controller-salvage-event-progress.ts'
);
const { WreckClaimRegistry } = load('src/systems/operations/wreck-claim-registry.ts');
const { createShipComponentInventoryService } = load(
  'src/systems/ships/ship-component-inventory-service.ts'
);
const events = createSectorSalvageEventService(narrowsSector, 31);
const origin = narrowsSector.locations[0].position;
events.advanceDay(1, origin, true);
events.offerCareerSignal(origin, 'relics');
events.offerCareerSignal(origin, 'relics');
const signals = events.playerVisible.filter((e) => e.type === 'relics');
assert.equal(signals.length, 1);
const [signal] = signals;
assert.equal(salvageOfferVisible({ shipRole: 'salvage', careerLevel: 5 }, signal), false);
assert.ok(salvageOfferVisible({ shipRole: 'salvage', careerLevel: 6 }, signal));
assert.ok(!events.claimForNpc(signal.id, 'outsider'));
assert.ok(events.acceptForPlayer(signal.id));
const archive = (f) => f.wrecks.find((w) => w.relicRole === 'vault');
const echoes = (f) => f.wrecks.filter((w) => w.relicRole === 'recorder');
const service = (field) =>
  createSalvageFieldService({
    field,
    setup: { available: true, chanceBonus: 0, cargoCapacityTons: 200 },
    crewSkill: 35,
    collect: () => 0,
    collectComponent: () => false,
  });
const field = generate(signal);
const vault = archive(field);
const first = service(field);
first.inspectWreck(vault.id);
assert.equal(first.componentChance(vault.id), null);
assert.equal(first.recoverComponent(vault.id), null);
assert.equal(complete(signal, false, { field }), false);
const [a, b, c] = echoes(field);
first.inspectWreck(a.id);
const chance = first.componentChance(vault.id);
assert.ok(chance > 0 && chance < 100);
first.inspectWreck(a.id);
assert.equal(first.componentChance(vault.id), chance);
first.inspectWreck(b.id);
assert.equal(first.componentChance(vault.id), Math.min(95, chance + 15));
const claims = new WreckClaimRegistry();
claims.rememberField(field);
const restored = new WreckClaimRegistry();
restored.restoreState(JSON.parse(JSON.stringify(claims.exportState())));
const saved = createSectorSalvageEventService(
  narrowsSector,
  31,
  JSON.parse(JSON.stringify(events.exportState()))
);
const realField = generate(saved.event(signal.id));
restored.restoreField(realField);
assert.deepEqual(archive(realField).component, vault.component);
const second = service(realField);
assert.equal(second.componentChance(vault.id), first.componentChance(vault.id));
second.inspectWreck(c.id);
assert.equal(second.componentChance(vault.id), 100);
assert.equal(second.recoverComponent(vault.id).outcome, 'no_space');
assert.equal(archive(realField).componentStatus, 'available');
let destroyed = 0;
for (let fieldSeed = 1; fieldSeed <= 32; fieldSeed++) {
  const sample = generate({ ...signal, fieldSeed });
  assert.equal(echoes(sample).length, 3);
  assert.equal(sample.wrecks.filter((w) => w.component).length, 1);
  const s = service(sample);
  s.inspectWreck(echoes(sample)[0].id);
  s.inspectWreck(archive(sample).id);
  if (s.recoverComponent(archive(sample).id).outcome === 'destroyed') {
    destroyed++;
    assert.ok(
      complete(signal, false, { field: sample }, (id, outcome) =>
        assert.equal(outcome, 'destroyed')
      )
    );
    assert.equal(s.recoverComponent(archive(sample).id), null);
  }
}
assert.ok(destroyed);
const { getShipDefinition } = load('src/systems/ships/ship-registry.ts');
const { createShipLoadoutService } = load('src/systems/ships/ship-loadout-service.ts');
const options = { ship: getShipDefinition('salvage-100m-player-01'), log: { write: () => {} } };
const player = { cargo: {} };
const inventory = createShipComponentInventoryService(player);
const results = [];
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
const installed = createShipLoadoutService().get(options.ship);
const start = archive(realField).position;
const scene = createSalvageScene({
  ...options,
  field: realField,
  sectorEvent: signal,
  seed: 4,
  location,
  sectorNpcs: [],
  player,
  getCurrentDay: () => 1,
  runtimeOptions: { installed },
  economy: {},
  npcEconomy: {},
  playerStart: { x: start.x - 130, y: start.y },
  wreckClaims: new WreckClaimRegistry(),
  componentInventory: inventory,
  audio: { updatePlayerRcs: () => {} },
  onSectorEventResolved: (id, outcome) => results.push([id, outcome]),
  onReturnToStarMap: () => {},
});
panel.onSelectWreck(vault.id);
assert.equal(view.wrecks.find((w) => w.id === vault.id).component?.chancePercent, 100);
panel.onRecoverComponent(vault.id);
for (let i = 0; i < 600; i++) scene.tick(0.05);
assert.deepEqual(results, [[signal.id, 'recovered']]);
assert.equal(inventory.list().length, 1);
assert.equal(inventory.list()[0].componentId, vault.component.componentId);
scene.destroy();
console.log('PASS relic hunt, scan continuity, risk and scene extraction');
