'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { narrowsSector } = loadStandaloneTypeScriptModule(root, 'src/data/maps/narrows-sector.ts');
const { isLogisticsDepotId, DEPOT_SHIELD_MINOR_RATIO } = loadStandaloneTypeScriptModule(
  root,
  'src/core/logistics-depot.ts'
);
const { createLogisticsDepotField } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/salvage/logistics-depot-field.ts'
);
const { salvageFieldPhysicsBodies, advanceSalvageContainerDrift } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/salvage/salvage-container-motion.ts'
);

const depots = narrowsSector.locations.filter((location) => isLogisticsDepotId(location.id));
assert.equal(depots.length, 3);
assert.equal(new Set(depots.map((location) => location.id)).size, 3);
for (const depot of depots) {
  assert.equal(depot.kind, 'station');
  assert.equal(depot.activities.dock, undefined);
  assert.equal(depot.activities.trade, undefined);
  for (const seed of [25, 26, 27, 28, 29]) {
    const field = createLogisticsDepotField(depot, seed);
    assert.equal(field.sourceLocationId, depot.id);
    assert.deepEqual(field, createLogisticsDepotField(depot, seed));
    const contact = field.wrecks.find((wreck) => wreck.id === depot.id);
    assert(contact?.inspected);
    assert.equal(contact.integrity, 100);
    assert(field.wrecks.every((wreck) => wreck.resources.length === 0 && !wreck.component));
    const bodies = salvageFieldPhysicsBodies(field);
    const station = bodies.find((body) => body.id === depot.id);
    assert(station?.routeBlocking);
    assert.equal(contact.radius, 220);
    assert.equal(station.radius, contact.radius);
    assert.deepEqual(station.contactEllipse, {
      radiusX: contact.radius,
      radiusY: contact.radius * DEPOT_SHIELD_MINOR_RATIO,
    });
    assert(station.stationKeeping);
    if (seed % 5 === 0) assert.equal(bodies.length, 1);
    if (seed % 5 === 1 || seed % 5 === 2) {
      assert(field.nativeAsteroids?.length);
      for (const rock of field.nativeAsteroids) {
        assert.equal(rock.deposits.length, 0);
        assert(bodies.includes(rock));
      }
    }
    if (seed % 5 >= 3) assert(field.wrecks.length > 1 || field.debris?.length);
  }
}
const field = createLogisticsDepotField(depots[0], 25);
const depot = field.wrecks.find((wreck) => wreck.id === depots[0].id);
const original = { ...depot.position };
for (let step = 0; step < 120; step++) advanceSalvageContainerDrift(field, 0.05);
const drift = Math.hypot(depot.position.x - original.x, depot.position.y - original.y);
assert(drift > 1 && drift < 15, 'station drifts slowly through the physical field');
assert(Math.abs(depot.rotation) > 0 && Math.abs(depot.rotation) < 0.1);
const { resolveAsteroidCollisions, resolveShieldCollisions } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/local-space/local-space-collision.ts'
);
const station = structuredClone(salvageFieldPhysicsBodies(field)[0]);
station.position = { x: 1000, y: 1000 };
station.rotation = 0;
station.physics.velocity = { x: 0, y: 0 };
station.physics.angularVelocity = 0;
const fragment = {
  id: 'test-fragment',
  kind: 'debris',
  routeBlocking: false,
  position: { x: 1000, y: 1200 },
  radius: 5,
  rotation: 0,
  physics: {
    mass: 100,
    velocity: { x: 0, y: -20 },
    angularVelocity: 0,
    centerOfMassOffset: { x: 0, y: 0 },
    momentOfInertia: 1250,
  },
  deposits: [],
  scanLevel: 'unscanned',
};
resolveAsteroidCollisions([station, fragment]);
assert.equal(fragment.position.y, 1200, 'short-axis empty space must not be a circular wall');
fragment.position.y = 1157;
resolveAsteroidCollisions([station, fragment]);
assert(fragment.position.y > 1157, 'fragment must separate from the shield');
assert(fragment.physics.velocity.y > 0, 'fragment must bounce away');
assert(
  Math.abs(fragment.physics.angularVelocity) < 0.000001,
  'a radial shield contact must not invent torque on a circular fragment'
);
const ship = { position: { x: 1229, y: 1000 }, headingRadians: 0 };
const velocity = { x: -20, y: 0 };
const impacts = resolveShieldCollisions(
  ship,
  velocity,
  [station],
  { centerOffset: { x: 0, y: 0 }, radiusX: 15, radiusY: 10 },
  500
);
assert.equal(impacts.length, 1);
assert(ship.position.x > 1229, 'ship must separate from the station shield');
assert(velocity.x > 0, 'ship must bounce away from the station shield');
assert(impacts[0].mass <= 500, 'massive depot must use the reduced collision mass for damage');
assert(!isLogisticsDepotId('morrow-depot'));
console.log('PASS logistics depot locations, deterministic native fields and solid contacts');
