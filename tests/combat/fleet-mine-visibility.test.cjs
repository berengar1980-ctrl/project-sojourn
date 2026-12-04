'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { createDynamicFleetCombat } = load('src/systems/combat/dynamic-fleet-combat.ts');
const { createDefaultDuelDrafts, duelCombatant } = load('src/ui/start/duel-combatant-setup.ts');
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
  beginPath: noop,
  arc: noop,
  fill() {
    contactMarkers += 1;
  },
  stroke: noop,
  moveTo: noop,
  lineTo: noop,
  drawImage(image, x, y, width, height) {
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
assert.deepEqual(draws, [{ width: 10, height: 10 }], 'minimum visible sprite size');
draws = [];
paintNativeMines(context, [example], project, 4, 1);
assert.deepEqual(draws, [{ width: 12, height: 12 }], 'world scale still applies when zoomed');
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
  return {
    id,
    team,
    setup,
    ...(closePass
      ? {
          position: { x: team === 'a' ? 1400 : 1700, y: 800 + index * 1000 },
          velocity: { x: team === 'a' ? 50 : -50, y: 0 },
        }
      : {}),
  };
}

function audit(seed, closePass) {
  const teams = ['a', 'b'];
  const ships = teams.flatMap((team) => [0, 1].map((index) => fleetShip(team, index, closePass)));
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
    assert.equal(draws.length, visible.length, 'each identified mine reaches the sprite painter');
    assert(draws.every((draw) => draw.width === 10 && draw.height === 10));
    assert.equal(draws.length + contactMarkers, mines.length - hidden.length);
    peakRendered = Math.max(peakRendered, draws.length + contactMarkers);
    peakActive = Math.max(peakActive, mines.length);
    peakHidden = Math.max(peakHidden, hidden.length);
  }
  const log = [...fleet.duels, ...fleet.supporters].flatMap((service) => service.getCombatLog());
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
    assert(remaining.some((actor) => actor.mines < 6), 'deployment consumes real stock');
  }
  console.warn(
    'FLEET MINE AUDIT ' +
      JSON.stringify({
        seed,
        closePass,
        deployed,
        detonated,
        remaining,
        peakActive,
        peakHidden,
        peakRendered,
      })
  );
}

audit(4321, true);
audit(4322, false);
audit(4323, false);
