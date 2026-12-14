'use strict';

const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

// Fixed legacy geometry isolates rule regressions from future level-design changes.
function map(id, rows) {
  const walls = [];
  const doors = [];
  const pillars = [];
  for (const [r, line] of rows.entries()) {
    for (const [q, value] of [...line].entries()) {
      if (value === '#') walls.push(q + ',' + r);
      if (value === 'D') doors.push({ id: 'door-' + q + '-' + r, q, r });
      if (value === 'O') pillars.push(q + ',' + r);
    }
  }
  return {
    id,
    name: id,
    columns: rows[0].length,
    rows: rows.length,
    walls,
    doors,
    pillars,
    cover: [],
    extraction: { q: 0, r: 3 },
  };
}

const boardingMaps = [
  map('long-corridor', [
    '#########',
    '.........',
    '.#######.',
    '.........',
    '..##D##..',
    '.........',
    '#########',
  ]),
  map('bulkhead-door', [
    '#########',
    '....#....',
    '....#.O..',
    '....D....',
    '..O.#....',
    '....#....',
    '#########',
  ]),
];
const boardingMapById = (id) => boardingMaps.find((entry) => entry.id === id) ?? null;

function loadLegacyBoardingModule(root, file) {
  return loadStandaloneTypeScriptModule(root, file, {
    'src/data/boarding/boarding-maps.ts': { boardingMaps, boardingMapById },
  });
}

module.exports = { loadLegacyBoardingModule };
