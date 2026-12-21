import { Quaternion, QuaternionKeyframeTrack, Vector3 } from 'three';

const recoilBones = /^(spine|ribs|shoulder|upper_arm|forearm)/;

// Transfer the source recoil relative to its own first frame, not its absolute
// rifle pose. Each weapon keeps its own grip, fingers, wrist and weapon tag.
export function makeRangedAttack(stance, source, name) {
  const clip = stance.clone();
  clip.name = name;
  clip.duration = 0.48;
  const sourceTracks = new Map(source.tracks.map((track) => [track.name, track]));
  clip.tracks = clip.tracks.map((track) => {
    const motion = sourceTracks.get(track.name);
    if (!motion || !recoilBones.test(track.name) || !track.name.endsWith('.quaternion'))
      return track;
    const base = new Quaternion().fromArray(track.values);
    const inverseStart = new Quaternion().fromArray(motion.values).invert();
    const values = [];
    for (let i = 0; i < motion.values.length; i += 4) {
      const delta = inverseStart.clone().multiply(new Quaternion().fromArray(motion.values, i));
      values.push(...base.clone().multiply(delta).normalize().toArray());
    }
    const times = Array.from(motion.times, (time) => (time / source.duration) * clip.duration);
    return new QuaternionKeyframeTrack(track.name, times, values);
  });
  return clip;
}

// Fold six native cycles into one finite attack. The existing combat queue
// can wait for the full second, then restore the normal weapon stance.
export function makeSawAttack(source, name) {
  const repeats = 6;
  const duration = 1;
  const clip = source.clone();
  clip.name = name;
  clip.duration = duration;
  clip.tracks = clip.tracks.map((track) => {
    if (track.times.length <= 1) return track;
    const stride = track.getValueSize();
    const times = [];
    const values = [];
    for (let cycle = 0; cycle < repeats; cycle++) {
      for (let i = 0; i < track.times.length; i++) {
        const phase = track.times[i] / source.duration;
        // The next cycle starts at the same instant as the previous endpoint.
        if (phase >= 1 && cycle < repeats - 1) continue;
        times.push(((cycle + phase) / repeats) * duration);
        values.push(...track.values.slice(i * stride, (i + 1) * stride));
      }
    }
    track.times = new Float32Array(times);
    track.values = new Float32Array(values);
    return track;
  });
  return clip;
}

// Provisional movement for other melee equipment that has no native clip.
export function makeMeleeAttack(stance, name) {
  const clip = stance.clone();
  clip.name = name;
  clip.duration = 0.78;
  const get = (bone) => clip.tracks.find((track) => track.name === bone + '.quaternion');
  const hips = get('hips');
  const spine = get('spine');
  if (!hips || !spine) return clip;
  const parent = new Quaternion().fromArray(hips.values).invert();
  const pitchAxis = new Vector3(0, 0, 1).applyQuaternion(parent);
  const yawAxis = new Vector3(0, 1, 0).applyQuaternion(parent);
  const base = new Quaternion().fromArray(spine.values);
  const values = [];
  for (const [pitch, yaw] of [
    [0, 0],
    [0.15, -0.26],
    [-0.38, 0.2],
    [-0.17, 0.09],
    [0, 0],
  ]) {
    values.push(
      ...new Quaternion()
        .setFromAxisAngle(pitchAxis, pitch)
        .multiply(new Quaternion().setFromAxisAngle(yawAxis, yaw))
        .multiply(base)
        .normalize()
        .toArray()
    );
  }
  clip.tracks = clip.tracks.map((track) =>
    track === spine
      ? new QuaternionKeyframeTrack(track.name, [0, 0.19, 0.35, 0.49, 0.78], values)
      : track
  );
  return clip;
}

/** A short additive recoil from the current weapon stance, with no grip changes. */
export function makeHitReaction(stance, name) {
  const clip = stance.clone();
  clip.name = name;
  clip.duration = 0.4;
  clip.tracks.forEach((track) => track.trim(0, 0));
  const hips = clip.tracks.find((track) => track.name === 'hips.quaternion');
  const spine = clip.tracks.find((track) => track.name === 'spine.quaternion');
  if (!hips || !spine) return clip;
  const axis = new Vector3(0, 0, 1).applyQuaternion(
    new Quaternion().fromArray(hips.values).invert()
  );
  const base = new Quaternion().fromArray(spine.values);
  const values = [0, -0.22, 0.08, 0].flatMap((angle) =>
    new Quaternion().setFromAxisAngle(axis, angle).multiply(base).normalize().toArray()
  );
  clip.tracks = clip.tracks.map((track) =>
    track === spine ? new QuaternionKeyframeTrack(track.name, [0, 0.08, 0.2, 0.4], values) : track
  );
  return clip;
}
