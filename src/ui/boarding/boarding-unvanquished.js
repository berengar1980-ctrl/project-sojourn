/* global fetch, console */
import { Box3, Group, Vector3 } from 'three';
import { createBoardingSword, createSwordMotion } from './boarding-unvanquished-sword.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { boardingClips, boardingDeathClip } from './boarding-animation.js';
import {
  makeHitReaction,
  makeMeleeAttack,
  makeRangedAttack,
  makeSawAttack,
} from './boarding-unvanquished-attacks.js';

import {
  weaponModels,
  weaponAnimationProfile,
} from '../../data/boarding/personal-weapon-visuals.js';

export {
  unvanquishedWeapons,
  rangedVisual,
  meleeVisual,
} from '../../data/boarding/personal-weapon-visuals.js';

export function weaponClipKey(ranged, melee) {
  return `${ranged ?? 'none'}:${melee ?? 'none'}`;
}

export const unvanquishedHitClip = (mode) =>
  mode === 'melee' ? 'Boarding_Unvanquished_MeleeHit' : boardingClips.rifle.hit;

export function prepareUnvanquishedClips(source, ranged, melee, swordMotion = null) {
  const clips = source.animations;
  const find = (name) => {
    const clip = clips.find((c) => c.name === name);
    if (!clip) throw new Error('Unvanquished clip missing: ' + name);
    return clip;
  };
  const upper =
    /^(spine|ribs|neck|head|shoulder|upper_arm|forearm|hand|finger_|thumb|IKhand|IKfinger|IKthumb|elbow|IKshoulder|tag_weapon)/;
  const alias = (name, target, pose, stance = null) => {
    const clip = find(name).clone();
    clip.name = target;
    // The exported walk repeats its starting leg pose at frame 70, then holds it
    // until frame 89. Loop at the actual stride boundary, not the idle tail.
    if (name === 'walk') {
      clip.duration = Math.min(clip.duration, Math.fround(70 / 60));
      clip.trim();
    }
    if (pose) {
      clip.tracks = clip.tracks.filter((track) => !upper.test(track.name));
      for (const track of (stance ?? find(pose)).tracks.filter((t) => upper.test(t.name))) {
        const fixed = track.clone();
        fixed.trim(0, 0);
        clip.tracks.push(fixed);
      }
    }
    return clip;
  };
  const result = [...clips];
  for (const [mode, weapon] of [
    ['rifle', ranged],
    ['melee', melee],
  ]) {
    const names = boardingClips[mode];
    const { pose, attack } = weaponAnimationProfile(weapon, mode);
    const sword = weapon === 'sword' && swordMotion;
    const stance = (sword ? sword.stance : find(pose)).clone();
    stance.name = names.idle;
    stance.duration = 1;
    result.push(stance, makeHitReaction(stance, unvanquishedHitClip(mode)));
    result.push(alias('walk', names.walk, pose, sword ? stance : null));
    if (mode === 'melee') {
      if (sword) {
        const swing = sword.attack.clone();
        swing.name = names.attack;
        result.push(swing);
      } else
        result.push(
          weapon === 'psaw'
            ? makeSawAttack(find(attack), names.attack)
            : makeMeleeAttack(stance, names.attack)
        );
    } else result.push(makeRangedAttack(stance, find(attack), names.attack));
  }
  result.push(alias('death2', boardingDeathClip));
  return result;
}

// Match the V6 workshop's exported local socket offsets, normalized quaternions and scale.
export function parseUnvanquishedGrips(document) {
  if (
    document?.version !== 6 ||
    document.quaternionOrder !== 'xyzw' ||
    document.rotationSpace !== 'local'
  )
    return {};
  const result = {};
  for (const id of Object.keys(weaponModels)) {
    const grip = document.weapons?.[id];
    if (
      !grip ||
      !Array.isArray(grip.position) ||
      grip.position.length !== 3 ||
      !grip.position.every(Number.isFinite) ||
      !Array.isArray(grip.quaternion) ||
      grip.quaternion.length !== 4 ||
      !grip.quaternion.every(Number.isFinite) ||
      Math.hypot(...grip.quaternion) < 0.001 ||
      !Number.isFinite(grip.scale) ||
      grip.scale <= 0
    )
      continue;
    result[id] = grip;
  }
  return result;
}

function mountVisual(tag, template, id, groupName, height, calibration) {
  if (!id || !template) return;
  const grip = weaponModels[id];
  const asset = template.clone(true);
  const box = new Box3().setFromObject(asset);
  const size = box.getSize(new Vector3());
  if (!grip.socketOrigin) asset.position.sub(box.getCenter(new Vector3()));
  const mount = new Group();
  mount.name = groupName;
  mount.add(asset);
  if (groupName === 'Weapon_Revolver') {
    const muzzle = new Group();
    muzzle.name = 'Revolver_Muzzle';
    muzzle.position.set(
      grip.muzzleEnd === 'min' ? box.min.x : box.max.x,
      box.max.y - size.y * 0.2,
      box.getCenter(new Vector3()).z
    );
    muzzle.position.add(asset.position);
    mount.add(muzzle);
  }
  mount.scale.setScalar((height * grip.size) / Math.max(size.x, size.y, size.z));
  mount.rotation.set(...grip.rotation.map((deg) => (deg * Math.PI) / 180)); // Converted to quaternion by Three.js.
  if (calibration) {
    mount.position.fromArray(calibration.position);
    mount.quaternion.fromArray(calibration.quaternion).normalize();
    mount.scale.multiplyScalar(calibration.scale);
  }
  mount.visible = false;
  tag.add(mount);
}

export function createUnvanquishedModel(template, weapons, ranged, melee, grips = {}) {
  const model = clone(template);
  const tag = model.getObjectByName('tag_weapon');
  if (!tag) throw new Error('Unvanquished weapon tag missing');
  const box = new Box3().setFromObject(model);
  const height = box.getSize(new Vector3()).y;
  if (!(height > 0)) throw new Error('Unvanquished character has no geometry');
  mountVisual(tag, weapons[ranged], ranged, 'Weapon_Revolver', height, grips[ranged]);
  mountVisual(tag, weapons[melee], melee, 'Weapon_Machete', height, grips[melee]);
  const group = new Group();
  group.add(model);
  // Source character faces +X; the boarding controller faces +Z.
  group.rotation.y = -Math.PI / 2;
  const scale = 1.65 / height;
  model.scale.multiplyScalar(scale);
  model.position.y -= box.min.y * scale;
  return group;
}

export async function tryLoadUnvanquished(baseUrl, loader, dispose) {
  const url = baseUrl + 'boarding/unvanquished-local/';
  const loaded = [];
  try {
    const response = await fetch(url + 'manifest.json');
    if (!response.ok || !response.headers.get('content-type')?.includes('json')) return null;
    const manifest = await response.json();
    if (manifest.version !== 1) return null;
    const grips = parseUnvanquishedGrips(manifest.grips);
    const weaponIds = Object.keys(weaponModels).filter((id) => id !== 'sword');
    const entries = ['character', 'animations', ...weaponIds];
    const results = await Promise.allSettled(
      entries.map((id) =>
        loader.loadAsync(
          weaponModels[id]?.path ? baseUrl + weaponModels[id].path : url + id + '.glb'
        )
      )
    );
    for (const result of results) if (result.status === 'fulfilled') loaded.push(result.value);
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;
    const assets = Object.fromEntries(entries.map((id, i) => [id, loaded[i]]));
    const weapons = Object.fromEntries(weaponIds.map((id) => [id, assets[id].scene]));
    weapons.sword = createBoardingSword();
    loaded.push({ scene: weapons.sword });
    const swordMotion = createSwordMotion(assets.animations);
    const scene = assets.character.scene;
    const clipCache = new Map();
    const clipsForWeapon = (ranged, melee) => {
      const key = weaponClipKey(ranged, melee);
      if (!clipCache.has(key)) {
        clipCache.set(key, prepareUnvanquishedClips(assets.animations, ranged, melee, swordMotion));
      }
      return clipCache.get(key);
    };
    // Validate all supported stances before installing the bundle into a live scene.
    if (!scene.getObjectByName('tag_weapon')) throw new Error('Unvanquished weapon tag missing');
    for (const id of weaponIds.filter((id) => id !== 'psaw')) clipsForWeapon(id, 'psaw');
    clipsForWeapon(null, 'sword');
    return {
      loaded,
      weapons,
      grips,
      teams: { player: { scene }, enemy: { scene } },
      unvanquished: true,
      clipsForWeapon,
    };
  } catch (error) {
    loaded.forEach(dispose);
    console.warn('Local Unvanquished assets unavailable; using standard boarding assets.', error);
    return null;
  }
}
