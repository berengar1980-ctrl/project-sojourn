'use strict';

const assert = require('node:assert/strict');

async function run() {
  const { wallLayout } = await import('../../src/ui/boarding/boarding-wall-layout.js');
  const directions = [
    [1, 0],
    [1, -1],
    [0, -1],
    [-1, 0],
    [-1, 1],
    [0, 1],
  ];
  const hex = { q: 4, r: 3 };
  const solid = (links) =>
    new Set(links.map((i) => hex.q + directions[i][0] + ',' + (hex.r + directions[i][1])));
  for (let i = 0; i < 6; i += 1) {
    assert.deepEqual(wallLayout(hex, solid([i, (i + 3) % 6]), directions), {
      kind: 'straight',
      turn: i % 3,
    });
    assert.deepEqual(wallLayout(hex, solid([(i + 3) % 6, (i + 5) % 6]), directions), {
      kind: 'corner_120',
      turn: i,
    });
    assert.deepEqual(wallLayout(hex, solid([(i + 3) % 6, (i + 4) % 6]), directions), {
      kind: 'corner_60',
      turn: i,
    });
    assert.deepEqual(wallLayout(hex, solid([i, (i + 3) % 6]), directions, true), {
      kind: 'door',
      turn: i % 3,
    });
  }
  assert.equal(wallLayout(hex, solid([0, 2, 4]), directions).kind, 'junction');
  console.log('PASS modular boarding walls match hex neighbor directions');
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
