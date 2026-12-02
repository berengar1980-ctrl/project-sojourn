'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const physics = loadStandaloneTypeScriptModule(
  root,
  'src/systems/salvage/distress-ramming-physics.ts'
);
const initial = physics.createDistressRammingState();
const player = {
  position: { x: 130, y: 100 },
  velocity: { x: 600, y: 0 },
  mass: 10000,
};
player.envelope = { center: player.position, headingRadians: 0, radiusX: 35, radiusY: 20 };
const impact = physics.advanceDistressRamming(initial, player, { x: 182, y: 100 }, 30, 0.05);
assert(impact.state.velocity.x > 0, 'collision must transfer momentum to the drifting vessel');
assert(player.velocity.x < 600, 'the real player velocity receives the opposite impulse');
assert.equal(impact.state.impactAge, 0, 'ramming starts a fresh shield effect');
assert(impact.position.x > 182, 'the target must physically move from its starting position');
const after = physics.advanceDistressRamming(impact.state, player, impact.position, 30, 0.05);
assert(after.position.x > impact.position.x, 'damaged vessel must continue to drift after impact');
assert(after.state.impactAge > 0);
assert(after.state.cooldown > 0, 'one collision must not trigger every frame');

const source = (file) => fs.readFileSync(path.join(root, file), 'utf8');
assert(source('src/ui/salvage/salvage-space-renderer.ts').includes('drawDistressRammingShield('));
assert(source('src/systems/ships/ship-registry.ts').includes("layer: 'below' as const"));
assert(source('src/ui/ships/tether-visual.ts').includes('context.lineTo(-9, -10)'));
console.log('PASS distress ramming impulse, drift, shield flash and below-layer hook head');

const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { getShipsByRole } = load('src/systems/ships/ship-registry.ts');
const { resolveNpcSalvageLocalContacts } = load('src/systems/npcs/npc-local-salvage-contacts.ts');
const definition = getShipsByRole('mining')[0];
const playerState = { position: { x: 100, y: 100 }, headingRadians: 0, velocity: { x: 20, y: 0 } };
const managedWreck = { id: 'distress', position: { x: 105, y: 100 }, radius: 35 };
const field = { wrecks: [managedWreck] };
const options = {
  field,
  playerShip: definition,
  getPlayerShipState: () => playerState,
  getPlayerManagedWreckId: () => managedWreck.id,
};
const before = structuredClone(playerState);
resolveNpcSalvageLocalContacts(options, [], new Map());
assert.deepEqual(
  playerState,
  before,
  'managed distress pair cannot receive a second fixed contact'
);
field.wrecks.push({ id: 'unmanaged', position: { x: 105, y: 100 }, radius: 35 });
resolveNpcSalvageLocalContacts(options, [], new Map());
assert.notDeepEqual(playerState.position, before.position, 'unmanaged obstacle still separates');
assert(Math.abs(playerState.velocity.x) < 1e-8, 'unmanaged obstacle still stops closing velocity');
