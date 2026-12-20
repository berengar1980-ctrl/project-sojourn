/* global fetch, console */
import { Box3, Group, Vector3 } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { boardingClips, boardingDeathClip } from './boarding-animation.js';

export const unvanquishedWeapons = {
  blaster: { size: 0.16, rotation: [0, -90, 0] },
  rifle: { size: 0.43, rotation: [0, -90, 0] },
  shotgun: { size: 0.48, rotation: [0, -90, 0] },
  lgun: { size: 0.45, rotation: [0, -90, 0] },
  mdriver: { size: 0.52, rotation: [0, -90, 0] },
  chaingun: { size: 0.48, rotation: [0, -90, 0] },
  prifle: { size: 0.43, rotation: [0, -90, 0] },
  flamer: { size: 0.48, rotation: [0, 90, 180] },
  lcannon: { size: 0.55, rotation: [0, -90, 0] },
  psaw: { size: 0.42, rotation: [0, -90, 0] },
};

const rangedVisuals = {
  sidearm: 'blaster',
  rifle: 'rifle',
  shotgun: 'shotgun',
  breacher: 'prifle',
  laspistol: 'blaster',
  lasgun: 'lgun',
  hotshot_laspistol: 'blaster',
  hotshot_lasgun: 'lgun',
  autopistol: 'blaster',
  autogun: 'rifle',
  stub_revolver: 'blaster',
  naval_pistol: 'blaster',
  bolt_pistol: 'blaster',
  boltgun: 'chaingun',
  plasma_pistol: 'blaster',
  plasma_gun: 'prifle',
  melta_pistol: 'blaster',
  melta_gun: 'lcannon',
  hand_flamer: 'flamer',
  flamer: 'flamer',
  needle_pistol: 'blaster',
  needle_rifle: 'mdriver',
  laslock: 'lgun',
  off_laspistol: 'blaster',
  off_autopistol: 'blaster',
};

export function rangedVisual(id) {
  const base = id.startsWith('salvage_')
    ? Object.keys(rangedVisuals)
        .sort((a, b) => b.length - a.length)
        .find((key) => id.startsWith('salvage_' + key + '_'))
    : id;
  return rangedVisuals[base] ?? 'rifle';
}

export function prepareUnvanquishedClips(source, ranged) {
  const clips = source.animations;
  const find = (name) => {
    const clip = clips.find((c) => c.name === name);
    if (!clip) throw new Error('Unvanquished clip missing: ' + name);
    return clip;
  };
  const upper =
    /^(shoulder|upper_arm|forearm|hand|finger_|thumb|IKhand|IKfinger|IKthumb|elbow|IKshoulder|tag_weapon)/;
  const alias = (name, target, pose) => {
    const clip = find(name).clone();
    clip.name = target;
    if (pose) {
      clip.tracks = clip.tracks.filter((track) => !upper.test(track.name));
      for (const track of find(pose).tracks.filter((t) => upper.test(t.name))) {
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
    ['melee', 'psaw'],
  ]) {
    const names = boardingClips[mode];
    result.push(alias('idle', names.idle, weapon + '_delta'));
    result.push(alias('walk', names.walk, weapon + '_delta'));
    const attack =
      weapon === 'psaw' ? 'psaw_attack' : weapon === 'blaster' ? 'blaster_attack' : 'attack';
    result.push(alias(attack, names.attack));
  }
  // Source has no verified dedicated hit reaction. A short hold is safer than a false death.
  const hit = alias('idle', boardingClips.rifle.hit);
  hit.duration = 0.3;
  result.push(hit, alias('death2', boardingDeathClip));
  return result;
}

function mountVisual(tag, template, id, groupName, height) {
  const asset = template.clone(true);
  const box = new Box3().setFromObject(asset);
  const size = box.getSize(new Vector3());
  asset.position.sub(box.getCenter(new Vector3()));
  const mount = new Group();
  mount.name = groupName;
  mount.add(asset);
  if (groupName === 'Weapon_Revolver') {
    const muzzle = new Group();
    muzzle.name = 'Revolver_Muzzle';
    muzzle.position.set(box.max.x, box.max.y - size.y * 0.2, box.getCenter(new Vector3()).z);
    muzzle.position.add(asset.position);
    mount.add(muzzle);
  }
  const grip = unvanquishedWeapons[id];
  mount.scale.setScalar((height * grip.size) / Math.max(size.x, size.y, size.z));
  mount.rotation.set(...grip.rotation.map((deg) => (deg * Math.PI) / 180)); // Converted to quaternion by Three.js.
  mount.visible = false;
  tag.add(mount);
}

export function createUnvanquishedModel(template, weapons, ranged) {
  const model = clone(template);
  const tag = model.getObjectByName('tag_weapon');
  if (!tag) throw new Error('Unvanquished weapon tag missing');
  const box = new Box3().setFromObject(model);
  const height = box.getSize(new Vector3()).y;
  if (!(height > 0)) throw new Error('Unvanquished character has no geometry');
  mountVisual(tag, weapons[ranged], ranged, 'Weapon_Revolver', height);
  mountVisual(tag, weapons.psaw, 'psaw', 'Weapon_Machete', height);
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
    if ((await response.json()).version !== 1) return null;
    const entries = ['character', 'animations', ...Object.keys(unvanquishedWeapons)];
    const results = await Promise.allSettled(
      entries.map((id) => loader.loadAsync(url + id + '.glb'))
    );
    for (const result of results) if (result.status === 'fulfilled') loaded.push(result.value);
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;
    const assets = Object.fromEntries(entries.map((id, i) => [id, loaded[i]]));
    const weapons = Object.fromEntries(
      Object.keys(unvanquishedWeapons).map((id) => [id, assets[id].scene])
    );
    const scene = assets.character.scene;
    const clipsByWeapon = Object.fromEntries(
      Object.keys(unvanquishedWeapons).map((id) => [
        id,
        prepareUnvanquishedClips(assets.animations, id),
      ])
    );
    return {
      loaded,
      weapons,
      teams: { player: { scene }, enemy: { scene } },
      unvanquished: true,
      clipsByWeapon,
    };
  } catch (error) {
    loaded.forEach(dispose);
    console.warn('Local Unvanquished assets unavailable; using standard boarding assets.', error);
    return null;
  }
}
