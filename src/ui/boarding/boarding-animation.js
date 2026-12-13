import { LoopOnce, LoopRepeat } from 'three';

export const boardingClips = {
  rifle: {
    idle: 'Idle_Breathing',
    walk: 'Walk_Combat_InPlace',
    attack: 'Idle_Aim_SingleShot_Idle',
    hit: 'Hit_React_Rifle',
  },
  melee: {
    idle: 'Idle_Machete',
    walk: 'Walk_Machete_InPlace',
    attack: 'Slash_Machete',
    hit: 'Hit_React_Machete',
  },
};

export function setBoardingWeapon(actor, mode) {
  actor.mode = mode;
  if (!actor.model) return;
  for (const [name, visible] of [
    ['Weapon_Rifle', mode === 'rifle'],
    ['Weapon_Machete', mode === 'melee'],
  ]) {
    const object = actor.model.getObjectByName(name);
    if (object) {
      object.visible = visible;
      object.scale.setScalar(1);
    }
  }
}

export function playBoardingClip(actor, clips, name, loop = true, immediate = false) {
  if (!actor.mixer) return;
  const clip = clips.find((entry) => entry.name === name);
  if (!clip) return;
  const action = actor.mixer.clipAction(clip);
  if (!immediate && actor.action === action && loop && action.isRunning()) return;
  const previous = actor.action;
  if (immediate) actor.mixer.stopAllAction();
  action.reset();
  action.setEffectiveTimeScale(1);
  action.setEffectiveWeight(1);
  action.setLoop(loop ? LoopRepeat : LoopOnce, loop ? Infinity : 1);
  action.clampWhenFinished = !loop;
  action.play();
  if (!immediate && previous && previous !== action) {
    action.crossFadeFrom(previous, 0.12, false);
  }
  actor.action = action;
  if (immediate) actor.mixer.update(0);
  setBoardingWeapon(actor, actor.mode);
}

/** A completed combat action must leave exactly one active stance, not a held attack pose. */
export function returnToBoardingIdle(actor, clips) {
  if (actor.dead) return;
  actor.body.rotation.x = 0;
  playBoardingClip(actor, clips, boardingClips[actor.mode].idle, true, true);
}
