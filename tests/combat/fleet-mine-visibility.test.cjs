'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { createDynamicFleetCombat } = load('src/systems/combat/dynamic-fleet-combat.ts');
const setupModule = load('src/ui/start/duel-combatant-setup.ts');
const { createDefaultDuelDrafts, duelCombatant } = setupModule;
const { getShipDefinition } = load('src/systems/ships/ship-registry.ts');
const { paintNativeMines } = load('src/ui/combat/combat-native-weapon-painters.ts');

global.Image = class {
  complete = true;
  naturalWidth = 64;
};

let draws = [];
let contactMarkers = 0;
const noop = () => {};
const context = {
  globalAlpha: 1,
  save() {},
  restore() {
    this.globalAlpha = 1;
  },
  translate: noop,
  rotate: noop,
  scale: noop,
  beginPath: noop,
  arc: noop,
  fill() {
    contactMarkers += 1;
  },
  stroke: noop,
  moveTo: noop,
  lineTo: noop,
  drawImage(...args) {
    const width = args[3];
    const height = args[4];
    draws.push({ width, height });
  },
};
const project = (point) => point;

const example = {
  id: 1,
  owner: 'attacker',
  kind: 'ion',
  detection: 'identified',
  position: { x: 100, y: 100 },
  armed: true,
};
paintNativeMines(context, [example], project, 0.2, 1);
assert.equal(draws.length, 1);
assert(Math.abs(draws[0].width - 3) < 1e-9, 'mine shrinks with map zoom');
assert.equal(draws[0].height, draws[0].width);
const farWidth = draws[0].width;
draws = [];
paintNativeMines(context, [example], project, 8, 1);
assert.equal(draws.length, 1);
assert(Math.abs(draws[0].width / farWidth - 40) < 1e-9, 'sprite scales linearly with zoom');
assert.equal(draws[0].height, draws[0].width);
draws = [];
paintNativeMines(context, [{ ...example, detection: 'hidden' }], project, 0.2, 1);
assert.equal(draws.length, 0, 'hidden mines must remain invisible');

const drafts = createDefaultDuelDrafts(['crew-a', 'crew-b']);
function fleetShip(team, index, closePass) {
  const draft = drafts[team === 'a' ? 0 : 1];
  const id = team + '-' + index;
  const setup = {
    ...duelCombatant(index, draft, getShipDefinition(draft.shipId)),
    id,
    name: id,
  };
  const ship = { id, team, setup };
  if (closePass) {
    ship.position = { x: team === 'a' ? 1400 : 1700, y: 800 + index * 1000 };
    ship.velocity = { x: team === 'a' ? 50 : -50, y: 0 };
  }
  return ship;
}

function audit(seed, closePass) {
  const teams = ['a', 'b'];
  const ships = [];
  for (const team of teams) {
    for (const index of [0, 1]) ships.push(fleetShip(team, index, closePass));
  }
  const fleet = createDynamicFleetCombat(ships, { width: 4200, height: 2600 }, seed);
  assert(fleet.fieldActors().every((actor) => actor.mineStock.length === 6));
  if (closePass) {
    for (const service of fleet.duels) {
      service.setTactic('attacker', 'fight');
      service.setTactic('defender', 'fight');
    }
  }
  let peakRendered = 0;
  let peakActive = 0;
  let peakHidden = 0;
  for (let tick = 0; tick < 450 && !fleet.isFinished(); tick += 1) {
    const snapshot = fleet.tick(0.08);
    const mines = [...snapshot.duels, ...snapshot.supporters].flatMap((duel) => duel.mines);
    const visible = mines.filter((mine) => mine.detection === 'identified');
    const hidden = mines.filter((mine) => mine.detection === 'hidden');
    draws = [];
    contactMarkers = 0;
    paintNativeMines(context, mines, project, 0.2, snapshot.elapsedSeconds);
    assert.equal(draws.length, visible.length, 'identified mines reach the sprite painter');
    assert(draws.every((draw) => Math.abs(draw.width - 3) < 1e-9 && draw.height === draw.width));
    assert.equal(draws.length + contactMarkers, mines.length - hidden.length);
    peakRendered = Math.max(peakRendered, draws.length + contactMarkers);
    peakActive = Math.max(peakActive, mines.length);
    peakHidden = Math.max(peakHidden, hidden.length);
  }
  const services = [...fleet.duels, ...fleet.supporters];
  const log = services.flatMap((service) => service.getCombatLog());
  const deployed = log.filter((entry) => entry.detail.startsWith('MINE_DEPLOY ')).length;
  const detonated = log.filter((entry) => entry.detail.startsWith('MINE_DETONATE ')).length;
  const remaining = fleet.fieldActors().map((actor) => ({
    ship: actor.setup.id,
    mines: actor.mineStock.length,
  }));
  assert(remaining.every((actor) => actor.mines >= 0 && actor.mines <= 6));
  assert(detonated <= deployed, 'mines cannot detonate without deployment');
  if (closePass) {
    assert(deployed > 0, 'equipped fleet must deploy mines in a controlled closing pass');
    assert(peakRendered > 0, 'deployed fleet mines must reach the renderer');
    assert(
      remaining.some((actor) => actor.mines < 6),
      'deployment consumes real stock'
    );
  }
  const report = {
    seed,
    closePass,
    deployed,
    detonated,
    remaining,
    peakActive,
    peakHidden,
    peakRendered,
  };
  console.warn('FLEET MINE AUDIT ' + JSON.stringify(report));
}

audit(4321, true);
audit(4322, false);
audit(4323, false);
