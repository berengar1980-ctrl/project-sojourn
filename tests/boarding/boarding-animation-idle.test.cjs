'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { AnimationMixer, Group } = require('three');

async function run() {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { boardingClips, playBoardingClip, returnToBoardingIdle, setBoardingWeapon } =
    await import('../../src/ui/boarding/boarding-animation.js');
  const bytes = fs.readFileSync(
    path.resolve(__dirname, '../../public/boarding/sojourn_boarding_infantry_v49_poses.glb')
  );
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const gltf = await new GLTFLoader().parseAsync(data, '');
  for (const clip of gltf.animations) {
    clip.tracks = clip.tracks.filter((track) => !/Weapon_(Rifle|Machete)\.scale$/.test(track.name));
  }
  const actor = {
    body: new Group(),
    model: gltf.scene,
    mixer: new AnimationMixer(gltf.scene),
    mode: 'rifle',
    action: null,
    dead: false,
  };
  const clips = gltf.animations;
  const rifle = actor.model.getObjectByName('Weapon_Rifle');
  const machete = actor.model.getObjectByName('Weapon_Machete');

  playBoardingClip(actor, clips, boardingClips.rifle.idle);
  actor.mixer.update(0.5);
  setBoardingWeapon(actor, 'melee');
  playBoardingClip(actor, clips, boardingClips.melee.attack, false);
  const slash = actor.action;
  actor.mixer.update(slash.getClip().duration + 0.1);
  returnToBoardingIdle(actor, clips);
  assert.equal(actor.action.getClip().name, 'Idle_Machete');
  assert.equal(actor.action.isRunning(), true);
  assert.equal(slash.isScheduled(), false);
  assert.equal(rifle.visible, false);
  assert.equal(machete.visible, true);
  actor.mixer.update(2);
  assert.equal(actor.action.isRunning(), true);
  assert.equal(actor.mode, 'melee');
  assert.equal(machete.visible, true);

  playBoardingClip(actor, clips, boardingClips.melee.hit, false);
  actor.mixer.update(1);
  returnToBoardingIdle(actor, clips);
  assert.equal(actor.action.getClip().name, 'Idle_Machete');
  assert.equal(machete.visible, true);

  setBoardingWeapon(actor, 'rifle');
  playBoardingClip(actor, clips, boardingClips.rifle.attack, false);
  actor.mixer.update(3);
  returnToBoardingIdle(actor, clips);
  assert.equal(actor.action.getClip().name, 'Idle_Breathing');
  assert.equal(rifle.visible, true);
  assert.equal(machete.visible, false);
}

run().then(
  () => console.log('PASS real V49 clips restore weapon-specific idle after combat'),
  (error) => {
    console.error(error);
    process.exitCode = 1;
  }
);
