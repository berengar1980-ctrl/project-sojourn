'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const bootstrap = fs.readFileSync(path.join(root, 'src/app/bootstrap.ts'), 'utf8');
const controller = fs.readFileSync(path.join(root, 'src/app/game-controller.ts'), 'utf8');

assert(
  bootstrap.includes('getShipDefinition(DEFAULT_PLAYER_SHIP_ID)'),
  'new games must start with the player allrounder'
);
assert(
  controller.includes("shipRoleSupports(state.activeShip.role, 'salvage')"),
  'initial world events must use the role of the actual starting ship'
);
console.log('PASS 30m player allrounder is the starting ship with salvage event eligibility');
