'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { advanceBackgroundSalvageDrift, advanceSalvageContainerDrift, salvageFieldPhysicsBodies } =
  loadStandaloneTypeScriptModule(root, 'src/systems/salvage/salvage-container-motion.ts');

function field(vx) {
  return {
    width: 2000,
    height: 1000,
    wrecks: [
      {
        id: 'test-wreck',
        radius: 40,
        position: { x: 500, y: 500 },
        containerVariant: 'test',
        driftVelocity: { x: vx, y: 0 },
        rotation3d: { x: 0, y: 0, z: 0 },
        spin3d: { x: 0.1, y: 0.2, z: 0.3 },
        resources: [{ remainingAmount: 42 }],
      },
    ],
  };
}

for (const speed of [2, 200]) {
  const remote = field(speed);
  const physical = field(speed);
  const owner = remote.wrecks[0];
  const body = salvageFieldPhysicsBodies(remote)[0];
  advanceBackgroundSalvageDrift(remote, 0.2);
  for (let i = 0; i < 4; i++) advanceSalvageContainerDrift(physical, 0.05);
  assert(Math.abs(owner.position.x - physical.wrecks[0].position.x) < 1e-8);
  assert(Math.abs(owner.rotation3d.z - 0.06) < 1e-8);
  assert.equal(owner.resources[0].remainingAmount, 42);
  assert.equal(salvageFieldPhysicsBodies(remote)[0], body);
  assert.equal(remote.wrecks[0], owner);
  advanceSalvageContainerDrift(remote, 0.05);
  assert(Math.abs(owner.position.x - (500 + speed * 0.25)) < 1e-8);
}
console.log('PASS remote wreck drift, fast-body fallback and physical handoff');
