import {
  AnimationClip,
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Shape,
} from 'three';
import swordAttackData from '../../data/boarding/sojourn-sword-attack.json' with { type: 'json' };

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

// The editor exports tracks already in the new rig's local coordinate system.
// Use the authored pose data directly, rather than retargeting another clip.
export function createSwordMotion(target) {
  const attack = AnimationClip.parse(swordAttackData);
  const pose = target.animations.find((clip) => clip.name === 'blaster_delta');
  if (!pose || !attack.validate() || !Number.isFinite(attack.duration) || attack.duration <= 0)
    throw new Error('Invalid authored sword animation');
  const expected = new Map(pose.tracks.map((track) => [track.name, track.getValueSize()]));
  if (
    attack.tracks.length !== expected.size ||
    new Set(attack.tracks.map((track) => track.name)).size !== expected.size ||
    attack.tracks.some((track) => expected.get(track.name) !== track.getValueSize())
  )
    throw new Error('Authored sword animation does not match the Unvanquished rig');
  const stance = attack.clone();
  stance.tracks.forEach((track) => track.trim(0, 0));
  stance.duration = 1;
  return { attack, stance };
}
