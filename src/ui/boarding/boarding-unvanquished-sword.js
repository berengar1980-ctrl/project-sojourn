import {
  AnimationMixer,
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  QuaternionKeyframeTrack,
  Shape,
  Vector3,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

// Original Sojourn blade. Grip origin is the weapon socket, blade extends +X.
export function createBoardingSword() {
  const group = new Group();
  const steel = new MeshStandardMaterial({ color: 0x7d8b91, metalness: 0.85, roughness: 0.35 });
  const dark = new MeshStandardMaterial({ color: 0x283137, metalness: 0.5, roughness: 0.65 });
  const edge = new Shape();
  edge.moveTo(0.1, -0.035);
  edge.lineTo(0.64, -0.035);
  edge.lineTo(0.76, 0);
  edge.lineTo(0.64, 0.035);
  edge.lineTo(0.1, 0.035);
  edge.closePath();
  const blade = new Mesh(
    new ExtrudeGeometry(edge, {
      depth: 0.012,
      bevelEnabled: true,
      bevelSize: 0.009,
      bevelThickness: 0.004,
      bevelSegments: 1,
      steps: 1,
    }),
    steel
  );
  blade.position.z = -0.006;
  group.add(blade);
  const guard = new Mesh(new BoxGeometry(0.045, 0.18, 0.055), dark);
  guard.position.x = 0.09;
  group.add(guard);
  const grip = new Mesh(new CylinderGeometry(0.027, 0.025, 0.18, 8), dark);
  grip.rotation.z = Math.PI / 2;
  group.add(grip);
  const pommel = new Mesh(new BoxGeometry(0.035, 0.066, 0.064), steel);
  pommel.position.x = -0.1;
  group.add(pommel);
  return group;
}

const sourceToTarget = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
const direction = (from, to) =>
  to.getWorldPosition(new Vector3()).sub(from.getWorldPosition(new Vector3())).normalize();

function alignWorldDirection(bone, current, desired) {
  const rotation = new Quaternion().setFromUnitVectors(current, desired);
  const world = rotation.multiply(bone.getWorldQuaternion(new Quaternion()));
  bone.quaternion.copy(bone.parent.getWorldQuaternion(new Quaternion()).invert().multiply(world));
  bone.updateWorldMatrix(true, true);
}

function retargetArm(from, to, side) {
  const sourceNames = ['UpperArm_' + side, 'LowerArm_' + side, 'hand_' + side.toLowerCase()];
  const targetNames = ['upper_arm' + side, 'forearm' + side, 'hand' + side];
  const source = sourceNames.map((name) => from.getObjectByName(name));
  const target = targetNames.map((name) => to.getObjectByName(name));
  for (let i = 0; i < 2; i++) {
    alignWorldDirection(
      target[i],
      direction(target[i], target[i + 1]),
      direction(source[i], source[i + 1]).applyQuaternion(sourceToTarget)
    );
  }
}

// Transfer world-space segment directions rather than copying incompatible
// local bone rotations. Preserve feet and finger grip from the target rig.
export function retargetSwordAttack(target, source) {
  const from = clone(source.scene);
  const to = clone(target.scene);
  const motion = source.animations.find((clip) => clip.name === 'UAL1_Sword_Attack');
  const pose = target.animations.find((clip) => clip.name === 'blaster_delta');
  if (!motion || !pose) throw new Error('Sword animation or target stance missing');
  const fromMixer = new AnimationMixer(from);
  fromMixer.clipAction(motion).play();
  fromMixer.update(0);
  const toMixer = new AnimationMixer(to);
  toMixer.clipAction(pose).play();
  toMixer.update(0);
  const names = ['spine', 'upper_armR', 'forearmR', 'handR', 'upper_armL', 'forearmL'];
  const bones = names.map((name) => to.getObjectByName(name));
  let first = null;
  const sourceHand = from.getObjectByName('hand_r');
  // At the start of the source swing the sword points up and slightly forward.
  const bladeAxis = new Vector3(0, 0.9, 0.4)
    .normalize()
    .applyQuaternion(sourceHand.getWorldQuaternion(new Quaternion()).invert());
  const socket = to.getObjectByName('tag_weapon');
  const samples = 46;
  const times = [];
  const values = bones.map(() => []);
  const shoulderDirection = (rig, left, right) =>
    direction(rig.getObjectByName(left), rig.getObjectByName(right));
  for (let i = 0; i <= samples; i++) {
    const time = (i / samples) * motion.duration;
    fromMixer.setTime(Math.min(time, motion.duration - 0.00001));
    to.updateMatrixWorld(true);
    alignWorldDirection(
      bones[0],
      shoulderDirection(to, 'upper_armL', 'upper_armR'),
      shoulderDirection(from, 'UpperArm_L', 'UpperArm_R').applyQuaternion(sourceToTarget)
    );
    retargetArm(from, to, 'R');
    retargetArm(from, to, 'L');
    const desiredBlade = bladeAxis
      .clone()
      .applyQuaternion(sourceHand.getWorldQuaternion(new Quaternion()))
      .applyQuaternion(sourceToTarget);
    const currentBlade = new Vector3(1, 0, 0).applyQuaternion(
      socket.getWorldQuaternion(new Quaternion())
    );
    alignWorldDirection(bones[3], currentBlade, desiredBlade);
    // Transport the previous frame rather than re-solving from rest; this
    // avoids a wrist flip when two directions become almost opposite.
    if (!first) first = bones.map((bone) => bone.quaternion.clone());
    const recovery = Math.max(0, (i / samples - 0.85) / 0.15);
    if (recovery > 0) bones.forEach((bone, index) => bone.quaternion.slerp(first[index], recovery));
    times.push(time);
    bones.forEach((bone, index) => values[index].push(...bone.quaternion.toArray()));
  }
  fromMixer.stopAllAction();
  toMixer.stopAllAction();
  const attack = pose.clone();
  attack.duration = motion.duration;
  attack.tracks = attack.tracks.map((track) => {
    const index = names.indexOf(track.name.replace('.quaternion', ''));
    return index >= 0 && track.name.endsWith('.quaternion')
      ? new QuaternionKeyframeTrack(track.name, times, values[index])
      : track;
  });
  const stance = attack.clone();
  stance.tracks.forEach((track) => track.trim(0, 0));
  stance.duration = 1;
  return { attack, stance };
}
