'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file, replacements) => loadStandaloneTypeScriptModule(root, file, replacements);

const { stationedDroneTarget, stationedDroneContact } = load(
  'src/app/game-controller-field-drone-contact.ts',
  {
    'src/systems/ships/index.ts': {
      getShipDefinition: () => ({
        nominalLengthMeters: 24,
        sprite: { assetUrl: 'drone', widthPx: 96, heightPx: 96, hardpoints: {} },
      }),
    },
  }
);

let operational = true;
const drone = {
  position: { x: 120, y: 80 },
  headingRadians: 0.7,
  speed: 13,
  velocity: { x: -3, y: 12 },
  snapshot: () => ({ operational }),
};
const id = 'security-drone:field';
const npcs = [{ id, name: 'GC-87', hullHp: 10 }];
assert.equal(stationedDroneTarget('field', drone, id), drone);
assert.equal(stationedDroneTarget('other', drone, id), undefined);
assert.equal(stationedDroneTarget('field', drone, id + ':escort-2'), undefined);
assert.equal(stationedDroneContact('field', drone, npcs)[0].id, id);
assert.deepEqual(stationedDroneContact('field', drone, npcs)[0].position, drone.position);
operational = false;
assert.equal(stationedDroneTarget('field', drone, id), undefined);
assert.deepEqual(stationedDroneContact('field', drone, npcs), []);

const { drawCombatMineMarker } = load('src/ui/combat/combat-ship-detail-renderer.ts');
global.Image = class {
  complete = true;
  naturalWidth = 64;
};
const mine = { id: 1, owner: 'attacker', kind: 'ion', armed: true, detection: 'identified' };
function mineFrame(scale, time, detection = 'identified') {
  const calls = {};
  const ctx = {
    globalAlpha: 1,
    save() {},
    restore() {},
    translate(x, y) {
      calls.position = { x, y };
    },
    rotate(angle) {
      calls.angle = angle;
    },
    scale(x) {
      calls.contactScale = x;
    },
    drawImage(_image, _x, _y, width) {
      calls.width = width;
    },
    beginPath() {},
    arc() {},
    fill() {},
    stroke() {},
    moveTo() {},
    lineTo() {},
  };
  drawCombatMineMarker(ctx, { ...mine, detection }, { x: 100, y: 100 }, scale, time);
  return calls;
}
const far = mineFrame(0.25, 1);
const near = mineFrame(0.5, 1);
assert.equal(near.width, far.width * 2, 'sprite diameter doubles with zoom');
assert.notDeepEqual(far.position, mineFrame(0.25, 2).position, 'mine hovers');
assert.notEqual(far.angle, mineFrame(0.25, 2).angle, 'mine rotates');
assert.deepEqual(mineFrame(0.5, 1, 'hidden'), {}, 'hidden mines are not drawn');
assert.equal(
  mineFrame(0.5, 1, 'detected').contactScale,
  mineFrame(0.25, 1, 'detected').contactScale * 2,
  'unidentified contacts also scale with zoom'
);
delete global.Image;

const { labImpact, LAB_IMPACT_SECONDS } = load('src/ui/combat/combat-weapon-lab03-impacts.ts');
function impactColors(family, shield) {
  const colors = new Set();
  const ctx = {
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    stroke() {
      colors.add(this.strokeStyle);
    },
    fill() {
      colors.add(this.fillStyle);
    },
  };
  labImpact(ctx, family, { x: 0, y: 0 }, 0.13, shield);
  return colors;
}
for (const family of Object.keys(LAB_IMPACT_SECONDS)) {
  const shield = impactColors(family, true);
  assert(shield.size > 0, family + ' has a shield impact');
  assert([...shield].every((color) => color === '#8ed7ff' || color === '#f5fbff'));
}
assert(impactColors('plasma_battery', false).has('#ac4f38'), 'hull retains its damage effect');
console.log('PASS selectable primary drone, zoom-scaled floating mines and shield-only impact FX');
