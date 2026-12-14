'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function run() {
  const THREE = await import('three');
  const wallKit = await import('../../src/ui/boarding/boarding-wall-kit.js');
  const { createBoardingWallKit, WALL_HEIGHT } = wallKit;
  // Geometry and animations are testable without a browser or WebGL context.
  globalThis.document = {
    createElement() {
      return {
        getContext: () => ({ fillRect() {} }),
      };
    },
  };
  const resources = new Set();
  const kit = createBoardingWallKit((resource) => {
    resources.add(resource);
    return resource;
  });
  const straight = kit.make({ kind: 'straight', turn: 0 });
  const bounds = new THREE.Box3().setFromObject(straight);
  assert(Math.abs(bounds.min.x + 1) < 0.001);
  assert(Math.abs(bounds.max.x - 1) < 0.001);
  assert(Math.abs(bounds.max.y - WALL_HEIGHT) < 0.001);
  for (const kind of ['corner_60', 'corner_120']) {
    const corner = kit.make({ kind, turn: 0 });
    assert(Math.abs(new THREE.Box3().setFromObject(corner).max.y - WALL_HEIGHT) < 0.001);
  }

  const door = kit.make({ kind: 'door', turn: 0 });
  const state = door.userData.door;
  assert.equal(state.leaves.length, 4);
  kit.setDoor(door, true);
  kit.advanceDoor(door, 0.325);
  assert(Math.abs(state.progress - 0.5) < 0.001);
  kit.advanceDoor(door, 0.325);
  assert.equal(state.progress, 1);
  for (const leaf of state.leaves) {
    const box = new THREE.Box3().setFromObject(leaf);
    assert(box.min.x >= 0.62 - 0.001 || box.max.x <= -0.62 + 0.001);
    assert(box.min.x >= -1.001 && box.max.x <= 1.001);
  }
  kit.setDoor(door, false);
  kit.advanceDoor(door, 0.65);
  assert.equal(state.progress, 0);
  assert(state.leaves.every((leaf) => leaf.position.x === 0));

  const modelPath = '../../public/boarding/sojourn_boarding_infantry_v49_poses.glb';
  const model = fs.readFileSync(path.resolve(__dirname, modelPath));
  const manifest = JSON.parse(model.toString('utf8', 20, 20 + model.readUInt32LE(12)));
  const body = manifest.meshes.find((mesh) => mesh.name === 'Infantry_Body');
  const heights = body.primitives.map((primitive) => {
    return manifest.accessors[primitive.attributes.POSITION].max[1];
  });
  const maxY = Math.max(...heights);
  assert(maxY + 0.15 < 2.17, 'infantry must fit below the bulkhead header');
  kit.destroy();
  for (const resource of resources) resource.dispose();
  delete globalThis.document;
  console.log('PASS wall dimensions, telescopic doors and infantry clearance');
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
