'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const {
  FieldDustWake,
  DUST_WAKE_LIFETIME,
  DUST_EXIT_REACH_METERS,
  dustDensityAt,
  dustEdgeDistance,
  dustWakeAppearance,
  hullDustDeflection,
} = loadStandaloneTypeScriptModule(root, 'src/ui/space/field-dust-wake.ts');

// Hull-local deflection starts close to the nose and widens toward the stern.
assert.equal(hullDustDeflection(0.65, 0.05), 0);
assert(hullDustDeflection(0.55, 0.05) > 0);
assert.equal(hullDustDeflection(0.5, 0.35), 0);
assert(hullDustDeflection(-0.4, 0.35) > 0);
assert.equal(hullDustDeflection(-1.1, 0.05), 0);
assert.equal(hullDustDeflection(0, 0.7), 0);
assert.equal(hullDustDeflection(0, -0.15), -hullDustDeflection(0, 0.15));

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

// Compare the same puff age: density falls with distance, not elapsed time.
const edgeX = cloud.radius * 1.15;
const appearance = (x, age = 0) =>
  dustWakeAppearance(
    {
      position: { x, y: 0 },
      drift: { x: 0, y: 0 },
      radius: 80,
      opacity: 0.8,
      angle: 0,
      born: 0,
      seed: 0,
    },
    age,
    clouds
  );
assert.equal(DUST_EXIT_REACH_METERS, 60);
assert.equal(appearance(0).radius, 80, 'interior size unchanged');
assert.equal(appearance(0).opacity, 0.8, 'interior intensity unchanged');
assert.equal(appearance(edgeX).opacity, 0.8, 'full density at the exit');
assert(Math.abs(appearance(edgeX + 30).opacity - 0.2) < 1e-10);
assert.equal(appearance(edgeX + 60).opacity, 0);
assert.equal(appearance(edgeX + 60).radius, 0);
assert(
  Math.abs(appearance(edgeX, 1).opacity - appearance(0, 1).opacity) < 1e-10,
  'ordinary time-based decay is unchanged at the boundary'
);

const drifted = dustWakeAppearance(
  {
    position: { x: edgeX - 10, y: 0 },
    drift: { x: 100, y: 0 },
    radius: 80,
    opacity: 0.8,
    angle: 0,
    born: 0,
    seed: 0,
  },
  1,
  clouds
);
assert.equal(drifted.opacity, 0, 'old interior puffs cannot drift beyond the exit limit');
for (const offset of [-50, 0, 10, 30, 59, 60, 100]) {
  const visual = appearance(edgeX + offset);
  if (visual.radius > 0) {
    assert(
      visual.radius * Math.hypot(1.45, 0.7) + dustEdgeDistance(visual.position, clouds) <=
        60 + 1e-9,
      'whole wisp including its corners stays within the permitted margin'
    );
  }
}
for (const velocity of [30, 240, 800]) {
  const traveller = new FieldDustWake();
  // Large hulls must not extend the fixed patrol-length limit.
  const length = 140;
  let time = 0;
  let lastSeed = -1;
  for (let x = 0; x <= edgeX + 180; x += velocity * 0.15) {
    traveller.advance(time, [{ ...ship(x, velocity), nominalLengthMeters: length }], clouds);
    const latest = traveller.visiblePuffs().at(-1)?.seed ?? lastSeed;
    if (x >= edgeX + 60) assert.equal(latest, lastSeed, 'no new puffs past the 60 m exit limit');
    lastSeed = latest;
    time += 0.15;
  }
}

console.log(
  'PASS dust wakes follow motion and engine impulses, extend outside clouds and dissipate'
);
