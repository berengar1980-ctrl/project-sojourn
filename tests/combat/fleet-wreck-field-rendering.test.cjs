'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

const painter = read('src/ui/combat/fleet-field-wreck-renderer.ts');
const renderer = read('src/ui/combat/fleet-native-combat-renderer.ts');
const mesh = read('src/ui/salvage/combat-wreck-mesh.ts');

assert.match(
  painter,
  /body\.id\.startsWith\('fleet-wreck:'\)/,
  'custom fields draw only physical native fleet wrecks'
);
assert.match(
  painter,
  /Boolean\(body\.combatWreckVariant\)/,
  'custom fields use genuine combat hull geometry'
);
assert.match(
  painter,
  /drawCombatAsteroids\(renderer, fleetWrecks, scale, project, context, timeSeconds\)/,
  'custom fields reuse the existing asteroid/salvage painter'
);
assert.match(
  renderer,
  /this\.drawField\(width, height, timeSeconds\);\s*drawFleetFieldWrecks\(/,
  'custom FleetCombat backdrop paints newly destroyed ships as wrecks'
);
assert.match(
  renderer,
  /else this\.drawArena\(width, height, timeSeconds\)/,
  'ordinary combat maps retain the original single wreck painting pass'
);
assert.match(
  mesh,
  /const visibleRadius = radius \* 0\.5/,
  'only displayed hulls and fragments shrink; collision radii remain unchanged'
);
console.log('PASS FleetCombat wreck visibility and half-original visual scale');

const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const { CombatFleetWreckEffects } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/combat/combat-fleet-wreck-effects.ts'
);
const effects = new CombatFleetWreckEffects();
const context = new Proxy(
  {},
  {
    get: (target, key) =>
      target[key] ??
      (() => ({
        addColorStop() {},
      })),
  }
);
const wreck = {
  id: 'fleet-wreck:destroyed',
  position: { x: 100, y: 100 },
  rotation: 0,
  radius: 36,
};
const project = (point) => point;
effects.draw(context, [wreck], project, 1, 100, 800, 600);
assert.equal(effects.smokeById.size, 1, 'a new wreck starts an emitter');
effects.draw(context, [wreck], project, 1, 103, 800, 600);
assert.equal(effects.smokeById.size, 1);
effects.draw(context, [wreck], project, 1, 113, 800, 600);
assert.equal(effects.smokeById.size, 0, 'old wrecks no longer emit fire or smoke');
effects.reset();
effects.draw(context, [wreck], project, 1, 114, 800, 600);
assert.equal(effects.smokeById.size, 1, 'a reused ship ID in a new encounter gets fresh effects');
