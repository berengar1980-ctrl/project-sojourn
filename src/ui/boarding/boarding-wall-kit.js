/* global document */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const step = Math.PI / 3;
export const WALL_HEIGHT = 2.85;
const height = WALL_HEIGHT;
const opening = 1.24;
const leafWidth = opening / 4;
const doorHeight = 2.2;
const half = 1;
const duration = 0.65;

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
  function surface(color, seed) {
    const material = new THREE.MeshStandardMaterial({
      map: wornTexture(track, color, seed),
      metalness: 0.38,
      roughness: 0.82,
    });
    return track(material);
  }
  const steel = surface('#616369', 11);
  const frame = surface('#82837f', 22);
  const dark = surface('#30353a', 33);
  const red = surface('#963f32', 44);
  const yellow = surface('#b08a35', 55);
  red.name = 'Pipe_Red';
  yellow.name = 'Pipe_Yellow';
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
    const vertices = points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const curve = new THREE.CatmullRomCurve3(vertices);
    const segments = Math.max(12, points.length * 5);
    const geometry = track(new THREE.TubeGeometry(curve, segments, radius, 10, false));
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
      for (const y of [0.55, 2.12]) box(parent, dark, x, y, z, w * 0.81, 0.61, 0.045);
      const inset = Math.max(0.055, w * 0.13);
      for (const x0 of [start + inset, end - inset]) {
        box(parent, frame, x0, height / 2, z, 0.085, height - 0.42, 0.075);
        for (const y of [0.3, 0.95, 1.55, 2.35]) {
          box(parent, edge, x0, y, z * 1.23, 0.045, 0.045, 0.025);
        }
      }
    }
  }
  function straight(piped) {
    const root = new THREE.Group();
    panel(root, -half, half);
    if (!piped) return root;
    const pipes = [
      { mat: red, y: 1.33 },
      { mat: yellow, y: 1.1 },
    ];
    for (const z of [-0.239, 0.239]) {
      for (const { mat, y } of pipes) {
        const points = [-half, half].map((x) => [x, y, z]);
        pipe(root, mat, points);
        for (const x of [-0.68, 0.68]) collar(root, x, y, z);
      }
    }
    return root;
  }
  function pipeDown(group, length = half) {
    const pipes = [
      { mat: red, y: 1.33, x: 0.3 },
      { mat: yellow, y: 1.1, x: 0.54 },
    ];
    for (const z of [-0.239, 0.239]) {
      for (const { mat, y, x } of pipes) {
        pipe(group, mat, [
          [length, y, z],
          [x + 0.15, y, z],
          [x + 0.04, y - 0.04, z],
          [x, y - 0.15, z],
          [x, 0, z],
        ]);
        collar(group, length - 0.17, y, z);
        collar(group, x, 0.2, z, false);
        collar(group, x, 0.035, z, false);
      }
    }
  }
  function terminal(inlet, piped) {
    const root = straight(false);
    if (!piped) return root;
    const group = new THREE.Group();
    if (inlet === 'left') group.rotation.y = Math.PI;
    root.add(group);
    pipeDown(group);
    return root;
  }

  function arm(root, dir, piped, length = half) {
    const group = new THREE.Group();
    group.rotation.y = dir * step;
    root.add(group);
    panel(group, 0, length);
    if (piped) pipeDown(group, length);
  }

  function corner(links, piped) {
    const root = new THREE.Group();
    for (const dir of links) {
      // A perpendicular arm ends inside the hex boundary rather than at a neighbor center.
      const length = Number.isInteger(dir) ? half : 0.9;
      arm(root, dir, piped, length);
    }
    box(root, frame, 0, height / 2, 0, 0.31, height, 0.31);
    return root;
  }
  function door(piped) {
    const root = new THREE.Group();
    const halfOpening = opening / 2;
    panel(root, -half, -halfOpening);
    panel(root, halfOpening, half);
    const headerHeight = height - doorHeight;
    box(root, frame, 0, doorHeight + headerHeight / 2, 0, opening, headerHeight, 0.42);
    box(root, edge, 0, 0.015, 0, opening, 0.03, 0.42);
    if (piped) {
      const pipes = [
        { mat: red, y: 1.33, top: 2.67, x: 0.89 },
        { mat: yellow, y: 1.1, top: 2.43, x: 0.72 },
      ];
      for (const z of [-0.239, 0.239]) {
        for (const { mat, y, top, x } of pipes) {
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
    }
    // Two telescoping sections per side retract fully into the 0.38-unit jamb.
    for (const side of [-1, 1]) {
      for (const section of [0, 1]) {
        const leaf = new THREE.Group();
        leaf.name = 'Door_' + (side < 0 ? 'Left' : 'Right') + '_' + section;
        leaf.userData.travel = side * leafWidth * (2 - section);
        root.add(leaf);
        const x = side * leafWidth * (section + 0.5);
        const z = section === 0 ? -0.055 : 0.055;
        box(leaf, steel, x, 1.115, z, leafWidth, 2.17, 0.105);
        box(leaf, frame, x, 1.115, z - 0.055, leafWidth * 0.74, 1.88, 0.025);
        box(leaf, dark, x, 1.115, z + 0.055, leafWidth * 0.74, 1.88, 0.025);
      }
    }
    box(root, green, 0, 2.29, 0.23, 0.16, 0.055, 0.025);
    return root;
  }

  function pillar() {
    const root = new THREE.Group();
    const core = new THREE.Mesh(cylinder, steel);
    core.position.y = height / 2;
    core.scale.set(0.6, height, 0.6);
    root.add(core);
    for (const y of [0.09, height - 0.09]) {
      const collar = new THREE.Mesh(cylinder, frame);
      collar.position.y = y;
      collar.scale.set(0.72, 0.18, 0.72);
      root.add(collar);
    }
    for (let i = 0; i < 4; i += 1) {
      const rib = new THREE.Group();
      rib.rotation.y = (i * Math.PI) / 2;
      box(rib, frame, 0.57, height / 2, 0, 0.16, height - 0.3, 0.18);
      root.add(rib);
    }
    return root;
  }

  function airlock() {
    const root = new THREE.Group();
    const width = 0.8;
    panel(root, -1.65, -width);
    panel(root, width, 1.65);
    box(root, frame, 0, 2.525, 0, width * 2, 0.65, 0.55);
    box(root, edge, 0, 0.015, 0, width * 2, 0.03, 0.55);
    box(root, green, 0, 2.5, 0.3, 0.45, 0.09, 0.03);
    for (const side of [-1, 1]) {
      const leaf = new THREE.Group();
      leaf.name = side < 0 ? 'Door_Left' : 'Door_Right';
      leaf.userData.travel = side * width;
      const x = (side * width) / 2;
      box(leaf, steel, x, 1.115, 0, width, 2.17, 0.19);
      box(leaf, dark, x, 1.115, 0.105, width * 0.75, 1.82, 0.04);
      box(leaf, yellow, x, 0.32, 0.135, width * 0.7, 0.11, 0.025);
      root.add(leaf);
    }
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
    const piped = layout.pipes !== false;
    const kind = layout.kind;
    const links = kind === 'junction' ? layout.links.join(',') : '';
    const inlet = layout.inlet ?? 'right';
    const id = [kind, links, piped, kind === 'terminal' ? inlet : ''].join(':');
    if (!templates.has(id)) {
      let object;
      if (kind === 'door') object = door(piped);
      else if (kind === 'airlock') object = airlock();
      else if (kind === 'pillar') object = pillar();
      else if (kind === 'straight') object = straight(piped);
      else if (kind === 'terminal') object = terminal(inlet, piped);
      else if (kind === 'corner_120') object = corner([3, 5], piped);
      else if (kind === 'corner_60') object = corner([3, 4], piped);
      else if (kind === 'corner_90') object = corner([0, 1.5], piped);
      else object = corner(layout.links, piped);
      templates.set(id, batch(object));
    }
    return templates.get(id);
  }

  return {
    make(layout) {
      const root = new THREE.Group();
      const model = template(layout).clone(true);
      model.rotation.y =
        layout.rotationDegrees === undefined
          ? layout.turn * step
          : (layout.rotationDegrees * Math.PI) / 180;
      root.add(model);
      if (layout.kind === 'door' || layout.kind === 'airlock') {
        root.userData.door = {
          leaves: model.children.filter((child) => child.name.startsWith('Door_')),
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
        for (const leaf of state.leaves) {
          leaf.position.x = leaf.userData.travel * state.progress;
        }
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
      for (const leaf of state.leaves) leaf.position.x = leaf.userData.travel * smooth;
    },
    destroy() {
      templates.clear();
    },
  };
}
