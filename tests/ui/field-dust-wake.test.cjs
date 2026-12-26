'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { FieldDustWake, DUST_WAKE_LIFETIME, dustDensityAt } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/space/field-dust-wake.ts'
);

const cloud = { position: { x: 0, y: 0 }, radius: 300, angle: 0, seed: 1 };
const clouds = [cloud];
const ship = (x, velocity = 240) => ({
  id: 'player',
  position: { x, y: 0 },
  velocity: { x: velocity, y: 0 },
  headingRadians: 0,
  nominalLengthMeters: 60,
});

assert.equal(dustDensityAt(cloud.position, clouds), 1);
assert.equal(dustDensityAt({ x: 400, y: 0 }, clouds), 0);
const wake = new FieldDustWake();
for (let i = 0; i < 16; i++) wake.advance(i * 0.15, [ship(-900 + i * 36)], clouds);
assert.equal(wake.visiblePuffs().length, 0, 'clear space produces no engine smoke');

for (let i = 16; i < 40; i++) wake.advance(i * 0.15, [ship(-900 + i * 36)], clouds);
const outside = wake.visiblePuffs().filter((puff) => puff.position.x > 345);
assert(outside.length > 0, 'entrained dust extends beyond the source cloud');
assert(
  outside.every((puff) => puff.position.x < -900 + 39 * 36),
  'wake trails the hull'
);
assert(
  outside.every((puff) => puff.drift.x > 0),
  'entrained dust retains some ship momentum'
);
const oldPuff = outside[0];
assert(oldPuff);
const oldPosition = { ...oldPuff.position };
wake.advance(6.2, [ship(600)], clouds);
assert.deepEqual(
  oldPuff.position,
  oldPosition,
  'wake is left in world coordinates, not ship coordinates'
);
wake.advance(6.2 + DUST_WAKE_LIFETIME + 1, [], clouds);
assert.equal(wake.visiblePuffs().length, 0, 'old wake dissipates');

const jetWake = new FieldDustWake();
const jetShip = { ...ship(0, 0), longitudinalThrust: 1 };
jetWake.advance(0, [jetShip], clouds);
jetWake.advance(0.15, [jetShip], clouds);
assert(
  jetWake.visiblePuffs().some((puff) => puff.position.x < 0 && puff.drift.x < 0),
  'a stationary main engine pushes nearby dust backward'
);
const emptyWake = new FieldDustWake();
emptyWake.advance(0, [{ ...jetShip, position: { x: 1000, y: 0 } }], clouds);
emptyWake.advance(0.15, [{ ...jetShip, position: { x: 1000, y: 0 } }], clouds);
assert.equal(emptyWake.visiblePuffs().length, 0, 'thrusters do not create dust in a vacuum');

console.log(
  'PASS dust wakes follow motion and engine impulses, extend outside clouds and dissipate'
);
