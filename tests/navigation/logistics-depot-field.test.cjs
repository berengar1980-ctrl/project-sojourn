'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { narrowsSector } = loadStandaloneTypeScriptModule(root, 'src/data/maps/narrows-sector.ts');
const { isLogisticsDepotId } = loadStandaloneTypeScriptModule(root, 'src/core/logistics-depot.ts');
const { createLogisticsDepotField } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/salvage/logistics-depot-field.ts'
);
const { salvageFieldPhysicsBodies } = loadStandaloneTypeScriptModule(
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
    assert(bodies.some((body) => body.id === depot.id && body.routeBlocking));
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
assert(!isLogisticsDepotId('morrow-depot'));
console.log('PASS logistics depot locations, deterministic native fields and solid contacts');
