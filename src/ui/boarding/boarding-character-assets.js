/* global fetch */
import { AnimationClip, Group, PropertyBinding, Quaternion } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

// Use the same named rig and local bind-pose deltas as Character Workshop.
// Absolute animation translations must not overwrite character proportions.
export function bindBoardingClips(clips, reference, target) {
  function index(root) {
    const names = new Map();
    root.traverse((node) => {
      if (node.name) names.set(node.name, names.has(node.name) ? null : node);
    });
    return names;
  }
  const sources = index(reference);
  const targets = index(target);
  return clips.map((clip) => {
    const tracks = clip.tracks.map((original) => {
      const { nodeName, propertyName } = PropertyBinding.parseTrackName(original.name);
      const a = sources.get(nodeName);
      const b = targets.get(nodeName);
      if (!a || !b || a.parent?.name !== b.parent?.name) {
        throw new Error('Inkompatibler Animationsknochen: ' + nodeName);
      }
      const track = original.clone();
      const values = track.values;
      const stride = track.getValueSize();
      if (propertyName === 'position' && stride === 3) {
        const delta = b.position.clone().sub(a.position);
        for (let i = 0; i < values.length; i += 3) {
          values[i] += delta.x;
          values[i + 1] += delta.y;
          values[i + 2] += delta.z;
        }
      } else if (propertyName === 'quaternion' && stride === 4) {
        const delta = b.quaternion.clone().multiply(a.quaternion.clone().invert());
        const q = new Quaternion();
        for (let i = 0; i < values.length; i += 4) {
          q.fromArray(values, i).premultiply(delta).normalize().toArray(values, i);
        }
      } else {
        throw new Error('Nicht unterstützter Animationskanal: ' + original.name);
      }
      return track;
    });
    return new AnimationClip(clip.name, clip.duration, tracks, clip.blendMode);
  });
}

// Keep the existing tactical presentation event names. Workshop clips are
// mapped explicitly; games with custom animations can override the mapping.
const defaultClips = {
  Idle_Breathing: 'Idle_Gun',
  Walk_Combat_InPlace: 'Walk',
  Idle_Aim_SingleShot_Idle: 'Gun_Shoot',
  Hit_React_Rifle: 'HitRecieve',
  Idle_Machete: 'Idle_Sword',
  Walk_Machete_InPlace: 'Walk',
  Slash_Machete: 'Sword_Slash',
  Hit_React_Machete: 'HitRecieve_2',
  Death_Fall_Back: 'Death',
  Idle_To_Walk: 'Idle_Gun',
  Walk_To_Idle: 'Idle_Gun',
  Machete_Start: 'Idle_Sword',
  Machete_Stop: 'Idle_Sword',
};

export function mapBoardingClips(clips, overrides = {}) {
  const aliases = Object.entries({ ...defaultClips, ...overrides }).map(([name, source]) => {
    const original = clips.find((clip) => clip.name === source);
    if (!original) throw new Error('Enterkampf-Animation fehlt: ' + source);
    const clip = original.clone();
    clip.name = name;
    if (name.startsWith('Walk_') && name !== 'Walk_To_Idle') {
      // The tactical scene moves the actor over the hex grid, not the clip.
      // Keep local vertical motion but eliminate horizontal root translation.
      for (const track of clip.tracks) {
        const { nodeName, propertyName } = PropertyBinding.parseTrackName(track.name);
        if (!['root', 'body_motion'].includes(nodeName) || propertyName !== 'position') continue;
        for (let i = 0; i < track.values.length; i += 3) {
          track.values[i] = track.values[0];
          track.values[i + 2] = track.values[2];
        }
      }
    }
    return clip;
  });
  return [...clips, ...aliases];
}

function metadata(root, key) {
  let value;
  root.traverse((node) => {
    if (value === undefined && node.userData[key] !== undefined) value = node.userData[key];
  });
  return value;
}

function attachWeapon(character, asset, name) {
  const data = metadata(asset.scene, 'sojournWeapon');
  if (
    !data ||
    !['hand_r', 'hand_l'].includes(data.hand) ||
    !['position', 'quaternion', 'scale'].every(
      (key) =>
        Array.isArray(data[key]) &&
        data[key].length === (key === 'quaternion' ? 4 : 3) &&
        data[key].every(Number.isFinite)
    )
  ) {
    throw new Error('Waffen-GLB ohne gültige Workshop-Griffdaten');
  }
  const hand = character.getObjectByName(data.hand);
  if (!hand?.isBone) throw new Error('Handknochen fehlt: ' + data.hand);
  const slot = new Group();
  slot.name = name;
  const mount = clone(asset.scene);
  mount.position.fromArray(data.position);
  mount.quaternion.fromArray(data.quaternion);
  mount.scale.fromArray(data.scale);
  slot.add(mount);
  hand.add(slot);
}

// No asset is selected in the UI and no existing V49 data is replaced.
// Missing optional manifest => existing renderer continues to use V49.
export async function loadSeparatedBoardingAssets(base) {
  const response = await fetch(base + 'boarding/character-assets.json');
  if (!response.ok) return null;
  let manifest;
  try {
    manifest = await response.json();
  } catch {
    // Vite can serve index.html for an absent public file.
    return null;
  }
  if (manifest.schema !== 1 || !manifest.default || !manifest.characters) {
    throw new Error('Ungültiger Enterkampf-Assetkatalog');
  }
  const loader = new GLTFLoader();
  const cache = new Map();
  const get = (path) => {
    if (typeof path !== 'string' || !/^[a-zA-Z0-9_./-]+\\.glb$/.test(path)) {
      throw new Error('Ungültiger GLB-Pfad im Assetkatalog');
    }
    if (path.startsWith('/') || path.split('/').includes('..')) {
      throw new Error('GLB-Pfad außerhalb des Assetordners');
    }
    if (!cache.has(path)) cache.set(path, loader.loadAsync(base + 'boarding/' + path));
    return cache.get(path);
  };
  const variants = new Map();
  for (const [id, entry] of Object.entries(manifest.characters)) {
    const [character, library, rifle, melee] = await Promise.all([
      get(entry.model),
      get(entry.animations),
      get(entry.rifle),
      get(entry.melee),
    ]);
    const scene = clone(character.scene);
    const animations = mapBoardingClips(
      bindBoardingClips(library.animations, library.scene, scene),
      entry.clips
    );
    attachWeapon(scene, rifle, 'Weapon_Rifle');
    attachWeapon(scene, melee, 'Weapon_Machete');
    variants.set(id, { scene, animations, separated: true });
  }
  const fallback = variants.get(manifest.default);
  if (!fallback) throw new Error('Standardcharakter fehlt im Assetkatalog');
  return {
    ...fallback,
    variants,
    byUnit: manifest.byUnit || {},
    byTeam: manifest.byTeam || {},
    defaultId: manifest.default,
  };
}
