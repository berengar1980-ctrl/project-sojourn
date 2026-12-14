'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { createBoardingTacticalService } = load('src/systems/boarding/boarding-tactical-service.ts');
const { compatibleBoardingCheckpoint } = load(
  'src/systems/boarding/boarding-checkpoint-service.ts'
);
const geometryPath = 'src/systems/boarding/boarding-geometry.ts';
const { boardingInExtractionZone, boardingHexBlocked } = load(geometryPath);
const { boardingMaps, boardingWreckDecks } = load('src/data/boarding/boarding-maps.ts');

const units = (team) => [
  { id: team + '1', name: team + '1', team, hp: 8 },
  { id: team + '2', name: team + '2', team, hp: 10 },
];

function extractionCells(map, attacker) {
  const zone = [];
  for (let q = 0; q < map.columns; q += 1) {
    for (let r = 0; r < map.rows; r += 1) {
      const cell = { q, r };
      if (boardingInExtractionZone(map, cell, attacker)) zone.push(cell);
    }
  }
  return zone;
}

for (const map of [...boardingMaps, ...boardingWreckDecks]) {
  for (const attacker of ['player', 'enemy']) {
    const options = {
      seed: 1,
      mapId: map.id,
      playerUnits: units('player'),
      enemyUnits: units('enemy'),
      allowRetreat: attacker === 'player',
    };
    const game = createBoardingTacticalService(options);
    const initial = game.getSnapshot();
    const snapshot = structuredClone(initial);
    const attackers = snapshot.units.filter((unit) => unit.team === attacker);
    const defenders = snapshot.units.filter((unit) => unit.team !== attacker);
    const zone = extractionCells(map, attacker);
    assert(zone.length >= 2, 'two extraction positions: ' + map.id);
    for (const [i, unit] of attackers.entries()) Object.assign(unit, zone[i]);
    assert(attackers.every((unit) => !boardingHexBlocked(map, {}, unit.q, unit.r)));
    const tactical = createBoardingTacticalService({ ...options, restore: snapshot });
    if (attacker === 'enemy') {
      tactical.retreat(defenders[0].id);
      assert(!tactical.getSnapshot().units.some((unit) => unit.withdrawn));
      tactical.endTurn();
      tactical.retreat();
      assert(!tactical.getSnapshot().units.some((unit) => unit.withdrawn));
    }
    tactical.retreat(defenders[0].id);
    assert(!tactical.getSnapshot().units.some((unit) => unit.withdrawn));
    const partial = tactical.retreat(attackers[0].id);
    assert.equal(partial.outcome, 'active');
    assert.equal(partial.units.find((unit) => unit.id === attackers[0].id).hp, 8);
    assert.equal(partial.units.filter((unit) => unit.withdrawn).length, 1);
    assert(compatibleBoardingCheckpoint(initial, partial));
    const restored = createBoardingTacticalService({ ...options, restore: partial });
    assert.equal(restored.retreat(attackers[1].id).outcome, 'retreat');
    assert.equal(restored.getSnapshot().units.filter((unit) => unit.withdrawn).length, 2);
  }
}
console.log('PASS attacker-only extraction for both sides on all thirteen maps');
