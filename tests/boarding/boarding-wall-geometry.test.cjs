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
  for (const kind of ['corner_60', 'corner_90', 'corner_120']) {
    const corner = kit.make({ kind, turn: 0 });
    assert(Math.abs(new THREE.Box3().setFromObject(corner).max.y - WALL_HEIGHT) < 0.001);
  }

  function pipeMeshes(object) {
    const result = [];
    object.traverse((child) => {
      if (child.isMesh && child.material.name.startsWith('Pipe_')) result.push(child);
    });
    return result;
  }

  const kinds = ['straight', 'corner_60', 'corner_90', 'corner_120', 'door'];
  for (const kind of kinds) {
    const piped = kit.make({ kind, turn: 0 });
    const clean = kit.make({ kind, turn: 0, pipes: false });
    assert.equal(pipeMeshes(piped).length, kind === 'door' ? 0 : 2);
    assert.equal(pipeMeshes(clean).length, 0);
    const cleanBounds = new THREE.Box3().setFromObject(clean);
    assert(Math.abs(cleanBounds.max.y - WALL_HEIGHT) < 0.001);
  }
  for (const inlet of ['left', 'right']) {
    const terminal = kit.make({ kind: 'terminal', inlet, turn: 0 });
    const pipes = pipeMeshes(terminal);
    assert.equal(pipes.length, 2);
    for (const pipe of pipes) {
      const pipeBounds = new THREE.Box3().setFromObject(pipe);
      assert(Math.abs(pipeBounds.min.y) < 0.01);
      if (inlet === 'right') assert(Math.abs(pipeBounds.max.x - 1) < 0.01);
      else assert(Math.abs(pipeBounds.min.x + 1) < 0.01);
    }
  }

  for (const width of [1.24, 3.2]) {
    const door = kit.make({ kind: 'door', turn: 0, width });
    const state = door.userData.door;
    assert.equal(state.leaves.length, 1);
    const leaf = state.leaves[0];
    const closed = new THREE.Box3().setFromObject(leaf);
    assert(Math.abs(closed.max.x - closed.min.x - width) < 0.001);
    kit.setDoor(door, true);
    kit.advanceDoor(door, 0.325);
    assert(Math.abs(state.progress - 0.5) < 0.001);
    kit.advanceDoor(door, 0.325);
    assert.equal(state.progress, 1);
    assert(!leaf.visible);
    kit.setDoor(door, false);
    kit.advanceDoor(door, 0.65);
    assert.equal(state.progress, 0);
    assert(leaf.visible);
    assert.equal(leaf.scale.y, 1);
  }

  const airlock = kit.make({ kind: 'airlock', turn: 0 });
  assert.equal(airlock.userData.door.leaves.length, 2);
  kit.setDoor(airlock, true);
  kit.advanceDoor(airlock, 0.65);
  for (const leaf of airlock.userData.door.leaves) {
    const leafBounds = new THREE.Box3().setFromObject(leaf);
    assert(leafBounds.min.x >= 0.799 || leafBounds.max.x <= -0.799);
  }
  const pillar = kit.make({ kind: 'pillar', turn: 0 });
  const pillarBounds = new THREE.Box3().setFromObject(pillar);
  assert(pillarBounds.max.x <= 0.721 && pillarBounds.min.x >= -0.721);
  assert(Math.abs(pillarBounds.max.y - WALL_HEIGHT) < 0.001);

  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const loader = new GLTFLoader();
  for (const file of ['boarding-trooper-01.glb', 'boarding-trooper-02.glb']) {
    const bytes = fs.readFileSync(path.resolve(__dirname, '../../public/boarding', file));
    const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const model = await loader.parseAsync(data, '');
    const maxY = new THREE.Box3().setFromObject(model.scene, true).max.y;
    assert(maxY + 0.15 < 2.17, 'infantry must fit below the bulkhead header');
  }
  kit.destroy();
  for (const resource of resources) resource.dispose();
  delete globalThis.document;
  console.log('PASS wall dimensions, single shutters, double airlock and infantry clearance');
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
