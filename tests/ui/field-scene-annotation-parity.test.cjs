'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const annotations = loadStandaloneTypeScriptModule(root, 'src/ui/ships/field-ship-annotations.ts');
const { drawCombatShipCaption } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/combat/combat-ship-detail-renderer.ts'
);
const localScene = fs.readFileSync(
  path.join(root, 'src/ui/local-space/local-space-scene-layers.ts'),
  'utf8'
);
const salvageScene = fs.readFileSync(
  path.join(root, 'src/ui/salvage/salvage-scene-layers.ts'),
  'utf8'
);
const calls = [];
const context = {
  save: () => calls.push(['save']),
  restore: () => calls.push(['restore']),
  beginPath: () => calls.push(['beginPath']),
  arc: (...args) => calls.push(['arc', ...args]),
  stroke: () => calls.push(['stroke']),
  fillText: (...args) => calls.push(['fillText', ...args]),
};
Object.defineProperty(context, 'strokeStyle', {
  set: (value) => {
    calls.push(['strokeStyle', value]);
  },
});
Object.defineProperty(context, 'fillStyle', {
  set: (value) => {
    calls.push(['fillStyle', value]);
  },
});
Object.defineProperty(context, 'lineWidth', {
  set: (value) => {
    calls.push(['lineWidth', value]);
  },
});
Object.defineProperty(context, 'font', {
  set: (value) => {
    calls.push(['font', value]);
  },
});
Object.defineProperty(context, 'textAlign', {
  set: (value) => {
    calls.push(['textAlign', value]);
  },
});

const point = { x: 320, y: 240 };
const geometry = { center: point, width: 40, height: 24, angle: 0 };
annotations.drawFieldNpcSelection(context, point, geometry);
const selectionCalls = calls.splice(0);
annotations.drawFieldNpcSelection(context, point, geometry);
assert.deepEqual(calls.splice(0), selectionCalls, 'field selection rings use the same drawing');

annotations.drawFieldNpcName(context, 'Test NPC', point, geometry, true, 1.55);
const visibleNameCalls = calls.splice(0);
annotations.drawFieldNpcName(context, 'Test NPC', point, geometry, true, 1.55);
assert.deepEqual(calls.splice(0), visibleNameCalls, 'field NPC labels use the same drawing');
assert(visibleNameCalls.some((call) => call[0] === 'fillText'));
annotations.drawFieldNpcName(context, 'Test NPC', point, geometry, true, 1.54);
assert.equal(calls.length, 0, 'field NPC labels remain hidden below the shared zoom threshold');

annotations.drawFieldNpcName(context, 'Test NPC', point, geometry, true, 1.55);
const fieldNameCalls = calls.splice(0);
drawCombatShipCaption(context, 'Test NPC', 1, geometry);
const combatNameCalls = calls.splice(0);
assert.deepEqual(
  combatNameCalls.filter((call) => call[0] === 'font' || call[0] === 'textAlign'),
  fieldNameCalls.filter((call) => call[0] === 'font' || call[0] === 'textAlign'),
  'normal field and Combat labels share typography and alignment'
);
assert.deepEqual(
  combatNameCalls.find((call) => call[0] === 'fillText').slice(2),
  fieldNameCalls.find((call) => call[0] === 'fillText').slice(2),
  'normal field and Combat labels share screen position'
);

for (const scene of [localScene, salvageScene]) {
  assert(scene.includes('drawFieldNpcSelection(this.context, point, geometry)'));
  assert(scene.includes('drawFieldNpcName(') || scene.includes('this.drawNpcName('));
  assert(!scene.includes('rgba(215, 202, 168'));
  assert(!scene.includes('rgba(184, 210, 216'));
}

console.log('PASS local and salvage scenes share NPC selection and labels');
