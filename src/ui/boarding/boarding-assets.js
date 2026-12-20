import { AnimationMixer, Box3, Group, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { tryLoadUnvanquished } from './boarding-unvanquished.js';
import { boardingClips, boardingDeathClip } from './boarding-animation.js';

export const boardingAssetPaths = {
  player: 'boarding/boarding-trooper-01.glb',
  enemy: 'boarding/boarding-trooper-02.glb',
  animations: 'boarding/boarding-ual.glb',
  revolver: 'boarding/gun-revolver.glb',
  machete: 'boarding/boarding-machete.glb',
};

const requiredClips = [
  ...Object.values(boardingClips).flatMap(({ idle, attack, hit }) => [idle, attack, hit]),
  boardingDeathClip,
  'UAL1_Jog_Fwd_Loop',
  'UAL1_Pistol_Aim_Neutral',
];

export function prepareBoardingClips(model, source) {
  for (const name of requiredClips) {
    if (!source.animations.some((clip) => clip.name === name)) throw new Error('UAL: ' + name);
  }
  const clips = source.animations.map((original) => {
    const clip = original.clone();
    for (const track of clip.tracks) {
      const [name, property] = track.name.split('.');
      const bone = model.getObjectByName(name);
      if (!bone) throw new Error('UAL-Zielknochen fehlt: ' + name);
      // Workshop shoulder-width customization changes local clavicle offsets.
      // Other pose offsets in the export are the preview stance, not bind-pose edits.
      if (property === 'position' && /^Shoulder_[LR]$/.test(name)) {
        const offset = bone.position.clone().sub(source.scene.getObjectByName(name).position);
        for (let i = 0; i < track.values.length; i += 3) {
          track.values[i] += offset.x;
          track.values[i + 1] += offset.y;
          track.values[i + 2] += offset.z;
        }
      }
    }
    return clip;
  });
  // Jog uses in-place legs. Keep the corresponding UAL weapon stance above the waist.
  for (const mode of Object.keys(boardingClips)) {
    const jog = clips.find((clip) => clip.name === 'UAL1_Jog_Fwd_Loop').clone();
    const stance = clips.find((clip) => clip.name === boardingClips[mode].idle);
    const upper =
      /^(Abdomen|Torso|spine_03|Neck|Head|Shoulder_|UpperArm_|LowerArm_|hand_|Index|Middle|middle_|Ring|Pinky|Thumb)/;
    jog.tracks = jog.tracks.filter((track) => !upper.test(track.name));
    for (const track of stance.tracks.filter((entry) => upper.test(entry.name))) {
      const fixed = track.clone();
      fixed.trim(0, 0);
      jog.tracks.push(fixed);
    }
    jog.name = boardingClips[mode].walk;
    clips.push(jog);
  }
  return clips;
}

function mountWeapon(model, template, clip, mode) {
  const hand = model.getObjectByName('weapon_hand_r') ?? model.getObjectByName('hand_r');
  if (!hand) throw new Error('Waffenhand fehlt');
  const mixer = new AnimationMixer(model);
  mixer.clipAction(clip).play();
  mixer.update(0);
  model.updateMatrixWorld(true);
  const object = template.clone(true);
  const mount = new Group();
  mount.name = mode === 'ranged' ? 'Weapon_Revolver' : 'Weapon_Machete';
  mount.add(object);
  const grip = hand.getWorldPosition(new Vector3());
  const finger = model.getObjectByName('Middle2_R');
  if (finger) grip.lerp(finger.getWorldPosition(new Vector3()), 0.57);
  if (mode === 'ranged') {
    const bounds = new Box3().setFromObject(object);
    const size = bounds.getSize(new Vector3());
    const anchor = new Vector3(
      bounds.max.x - size.x * 0.22,
      bounds.min.y + size.y * 0.22,
      bounds.getCenter(new Vector3()).z
    );
    const muzzle = new Group();
    muzzle.name = 'Revolver_Muzzle';
    muzzle.position.set(
      bounds.min.x,
      bounds.max.y - size.y * 0.24,
      bounds.getCenter(new Vector3()).z
    );
    object.add(muzzle);
    object.scale.setScalar(0.3 / size.x);
    object.rotation.y = Math.PI / 2;
    object.position.copy(
      anchor.multiplyScalar(object.scale.x).applyQuaternion(object.quaternion).negate()
    );
  }
  mount.position.copy(grip);
  // Match the workshop's calibrated pistol aim (+Z) and sword idle orientation.
  model.add(mount);
  model.updateMatrixWorld(true);
  hand.attach(mount);
  mixer.stopAllAction();
  mixer.uncacheRoot(model);
  return mount;
}

export function createBoardingModel(template, weapons, clips) {
  const model = clone(template);
  const revolver = mountWeapon(
    model,
    weapons.revolver,
    clips.find((c) => c.name === 'UAL1_Pistol_Aim_Neutral'),
    'ranged'
  );
  const machete = mountWeapon(
    model,
    weapons.machete,
    clips.find((c) => c.name === boardingClips.melee.idle),
    'melee'
  );
  revolver.visible = false;
  machete.visible = false;
  return model;
}

export async function loadBoardingAssets(baseUrl, dispose) {
  const loader = new GLTFLoader();
  const local = await tryLoadUnvanquished(baseUrl, loader, dispose);
  if (local) return local;
  const entries = Object.entries(boardingAssetPaths);
  const results = await Promise.allSettled(
    entries.map(([, path]) => loader.loadAsync(baseUrl + path))
  );
  const loaded = results
    .filter((result) => result.status === 'fulfilled')
    .map((result) => result.value);
  try {
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;
    const assets = Object.fromEntries(entries.map(([name], i) => [name, loaded[i]]));
    const teams = Object.fromEntries(
      ['player', 'enemy'].map((team) => [
        team,
        {
          scene: assets[team].scene,
          clips: prepareBoardingClips(assets[team].scene, assets.animations),
        },
      ])
    );
    return {
      loaded,
      teams,
      weapons: { revolver: assets.revolver.scene, machete: assets.machete.scene },
    };
  } catch (error) {
    loaded.forEach(dispose);
    throw error;
  }
}
