/* global document */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const step = Math.PI / 3;
const height = 2.65;
const half = 1;
const doorTravel = 0.5;
const duration = 0.65;
const assetUrls = import.meta.glob('../../assets/boarding/walls/*.glb', {
  eager: true,
  query: '?url',
  import: 'default',
});

function wornTexture(track, color, seed) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 128, 128);
  let state = seed;
  const rand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = 0; i < 1700; i += 1) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(25,20,16,0.22)' : 'rgba(220,210,190,0.14)';
    ctx.fillRect(rand() * 128, rand() * 128, 1 + rand() * 3, 1 + rand() * 2);
  }
  for (let i = 0; i < 65; i += 1) {
    ctx.fillStyle = 'rgba(78,39,22,0.24)';
    ctx.fillRect(rand() * 128, rand() * 128, 1 + rand() * 6, 1 + rand() * 4);
  }
  const texture = track(new THREE.CanvasTexture(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createBoardingWallKit(track) {
  const templates = new Map();
  const assets = new Map();
  let destroyed = false;
  const surface = (color, seed) =>
    track(
      new THREE.MeshStandardMaterial({
        map: wornTexture(track, color, seed),
        metalness: 0.38,
        roughness: 0.82,
      })
    );
  const steel = surface('#616369', 11);
  const frame = surface('#82837f', 22);
  const dark = surface('#30353a', 33);
  const red = surface('#963f32', 44);
  const yellow = surface('#b08a35', 55);
  const edge = surface('#a09a8e', 66);
  const green = surface('#467f67', 77);
  const cube = track(new THREE.BoxGeometry(1, 1, 1));
  const cylinder = track(new THREE.CylinderGeometry(1, 1, 1, 12));
  function box(parent, mat, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(cube, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  }
  function pipe(parent, mat, points, radius = 0.075) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const geometry = track(
      new THREE.TubeGeometry(curve, Math.max(12, points.length * 5), radius, 10, false)
    );
    parent.add(new THREE.Mesh(geometry, mat));
  }
  function collar(parent, x, y, z, alongX = true) {
    const mesh = new THREE.Mesh(cylinder, edge);
    mesh.position.set(x, y, z);
    mesh.scale.set(0.091, 0.055, 0.091);
    if (alongX) mesh.rotation.z = Math.PI / 2;
    parent.add(mesh);
  }
  function panel(parent, start, end) {
    const w = end - start;
    const x = (start + end) / 2;
    box(parent, steel, x, height / 2, 0, w, height, 0.32);
    for (const y of [0.105, height - 0.105]) box(parent, frame, x, y, 0, w, 0.21, 0.46);
    for (const z of [-0.173, 0.173]) {
      for (const y of [0.55, 1.95]) box(parent, dark, x, y, z, w * 0.81, 0.61, 0.045);
      for (const x0 of [start + w * 0.13, end - w * 0.13]) {
        box(parent, frame, x0, height / 2, z, 0.085, 2.23, 0.075);
        for (const y of [0.3, 0.95, 1.55, 2.35]) {
          box(parent, edge, x0, y, z * 1.23, 0.045, 0.045, 0.025);
        }
      }
    }
  }
  function straight() {
    const root = new THREE.Group();
    panel(root, -half, half);
    for (const z of [-0.239, 0.239]) {
      for (const [mat, y] of [[red, 1.33], [yellow, 1.1]]) {
        pipe(root, mat, [[-half, y, z], [half, y, z]]);
        for (const x of [-0.68, 0.68]) collar(root, x, y, z);
      }
    }
    return root;
  }
  function arm(root, dir) {
    const group = new THREE.Group();
    group.rotation.y = dir * step;
    root.add(group);
    panel(group, 0, half);
    for (const z of [-0.239, 0.239]) {
      for (const [mat, y, x] of [[red, 1.33, 0.3], [yellow, 1.1, 0.54]]) {
        pipe(group, mat, [
          [half, y, z],
          [x + 0.15, y, z],
          [x + 0.04, y - 0.04, z],
          [x, y - 0.15, z],
          [x, 0.09, z],
        ]);
        collar(group, 0.83, y, z);
        collar(group, x, 0.2, z, false);
      }
    }
  }
  function corner(links) {
    const root = new THREE.Group();
    for (const dir of links) arm(root, dir);
    box(root, frame, 0, height / 2, 0, 0.31, height, 0.31);
    return root;
  }
  function door() {
    const root = new THREE.Group();
    panel(root, -half, -0.5);
    panel(root, 0.5, half);
    box(root, frame, 0, 2.36, 0, 1.03, 0.58, 0.42);
    box(root, edge, 0, 0.025, 0, 1.01, 0.05, 0.42);
    for (const z of [-0.239, 0.239]) {
      for (const [mat, y, top, x] of [
        [red, 1.33, 2.49, 0.83],
        [yellow, 1.1, 2.27, 0.63],
      ]) {
        pipe(root, mat, [
          [-1, y, z],
          [-x, y, z],
          [-x, y + 0.12, z],
          [-x, top - 0.12, z],
          [-x + 0.12, top, z],
          [x - 0.12, top, z],
          [x, top - 0.12, z],
          [x, y + 0.12, z],
          [x, y, z],
          [1, y, z],
        ]);
      }
    }
    for (const side of [-1, 1]) {
      const leaf = new THREE.Group();
      leaf.name = side < 0 ? 'Door_Left' : 'Door_Right';
      root.add(leaf);
      box(leaf, steel, side * 0.25, 1.06, 0, 0.494, 2.02, 0.19);
      for (const z of [-0.11, 0.11]) {
        box(leaf, dark, side * 0.25, 1.14, z, 0.35, 1.48, 0.035);
        box(leaf, frame, side * 0.045, 1.06, z, 0.055, 1.9, 0.06);
      }
    }
    box(root, green, 0, 2.15, 0.23, 0.16, 0.055, 0.025);
    return root;
  }

  // Bake each static module into one mesh per material, retaining independent leaves.
  function batch(root) {
    const leaves = root.children.filter((child) => child.name.startsWith('Door_'));
    for (const leaf of leaves) {
      root.remove(leaf);
      batch(leaf);
    }
    root.updateMatrixWorld(true);
    const inverse = root.matrixWorld.clone().invert();
    const groups = new Map();
    root.traverse((object) => {
      if (!object.isMesh) return;
      const geometry = object.geometry.clone();
      geometry.applyMatrix4(inverse.clone().multiply(object.matrixWorld));
      const group = groups.get(object.material) ?? [];
      group.push(geometry);
      groups.set(object.material, group);
    });
    root.clear();
    for (const [material, geometries] of groups) {
      const geometry = track(mergeGeometries(geometries));
      root.add(new THREE.Mesh(geometry, material));
      for (const part of geometries) part.dispose();
    }
    for (const leaf of leaves) root.add(leaf);
    return root;
  }

  function template(layout) {
    const id = layout.kind === 'junction' ? layout.links.join(',') : layout.kind;
    if (assets.has(layout.kind)) return assets.get(layout.kind);
    if (!templates.has(id)) {
      let object;
      if (layout.kind === 'door') object = door();
      else if (layout.kind === 'straight') object = straight();
      else if (layout.kind === 'corner_120') object = corner([3, 5]);
      else if (layout.kind === 'corner_60') object = corner([3, 4]);
      else object = corner(layout.links);
      templates.set(id, batch(object));
    }
    return templates.get(id);
  }

  return {
    async load() {
      const loader = new GLTFLoader();
      await Promise.all(Object.entries(assetUrls).map(async ([path, url]) => {
        const kind = path.split('/').pop().replace(/^wall_/, '').replace(/\.glb$/, '');
        try {
          const gltf = await loader.loadAsync(url);
          const resources = new Set();
          gltf.scene.traverse((object) => {
            if (!object.isMesh) return;
            resources.add(object.geometry);
            for (const material of Array.isArray(object.material)
              ? object.material
              : [object.material]) {
              resources.add(material);
              for (const value of Object.values(material)) {
                if (value?.isTexture) resources.add(value);
              }
            }
          });
          for (const resource of resources) {
            if (destroyed) resource.dispose();
            else track(resource);
          }
          if (
            !destroyed &&
            (kind !== 'door' ||
              (gltf.scene.getObjectByName('Door_Left') && gltf.scene.getObjectByName('Door_Right')))
          ) {
            assets.set(kind, gltf.scene);
          }
        } catch {
          // A missing or malformed optional GLB retains the procedural 3D module.
        }
      }));
    },
    make(layout) {
      const root = new THREE.Group();
      const model = template(layout).clone(true);
      model.rotation.y = layout.turn * step;
      root.add(model);
      if (layout.kind === 'door') {
        root.userData.door = {
          left: model.getObjectByName('Door_Left'),
          right: model.getObjectByName('Door_Right'),
          progress: 0,
          target: 0,
        };
      }
      return root;
    },
    setDoor(root, open, immediate = false) {
      const state = root.userData.door;
      state.target = open ? 1 : 0;
      if (immediate) {
        state.progress = state.target;
        if (state.left) state.left.position.x = -doorTravel * state.progress;
        if (state.right) state.right.position.x = doorTravel * state.progress;
      }
    },
    advanceDoor(root, dt) {
      const state = root.userData.door;
      if (state.progress === state.target) return;
      state.progress = THREE.MathUtils.clamp(
        state.progress + (Math.sign(state.target - state.progress) * dt) / duration,
        0,
        1
      );
      const smooth = state.progress * state.progress * (3 - 2 * state.progress);
      if (state.left) state.left.position.x = -doorTravel * smooth;
      if (state.right) state.right.position.x = doorTravel * smooth;
    },
    destroy() {
      destroyed = true;
      assets.clear();
      templates.clear();
    },
  };
}
