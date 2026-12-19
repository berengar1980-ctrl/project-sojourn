'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { AnimationMixer, Group, Vector3 } = require('three');

async function load(file) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const bytes = fs.readFileSync(path.resolve(__dirname, '../../public/boarding', file));
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  return new GLTFLoader().parseAsync(data, '');
}

async function run() {
  const {
    boardingClips,
    playBoardingClip,
    returnToBoardingIdle,
    setBoardingWeapon,
    boardingDeathClip,
  } = await import('../../src/ui/boarding/boarding-animation.js');
  const { prepareBoardingClips, createBoardingModel } =
    await import('../../src/ui/boarding/boarding-assets.js');
  // Node has no image decoder. Exercise actual geometry, rig and animation data;
  // the embedded revolver atlas is decoded normally by browsers.
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 });
  const source = await load('boarding-ual.glb');
  const weapons = {
    revolver: (await load('gun-revolver.glb')).scene,
    machete: (await load('boarding-machete.glb')).scene,
  };
  for (const file of ['boarding-trooper-01.glb', 'boarding-trooper-02.glb']) {
    const template = (await load(file)).scene;
    const clips = prepareBoardingClips(template, source);
    const model = createBoardingModel(template, weapons, clips);
    const actor = {
      body: new Group(),
      model,
      mixer: new AnimationMixer(model),
      mode: 'rifle',
      action: null,
      dead: false,
    };
    const revolver = model.getObjectByName('Weapon_Revolver');
    const machete = model.getObjectByName('Weapon_Machete');
    assert.equal(revolver.parent.name, 'weapon_hand_r');
    assert.equal(machete.parent, revolver.parent);
    assert(model.getObjectByName('Gun_Revolver').isMesh);
    playBoardingClip(actor, clips, boardingClips.rifle.idle);
    actor.mixer.update(0.5);
    model.updateMatrixWorld(true);
    assert(revolver.visible && !machete.visible);
    const gun = model.getObjectByName('Gun_Revolver');
    assert(new Vector3(-1, 0, 0).transformDirection(gun.matrixWorld).z > 0.8);
    const oldPosition = revolver.getWorldPosition(new Vector3());
    playBoardingClip(actor, clips, boardingClips.rifle.walk);
    actor.mixer.update(0.4);
    assert(oldPosition.distanceTo(revolver.getWorldPosition(new Vector3())) > 0.01);
    for (const mode of ['melee', 'rifle']) {
      setBoardingWeapon(actor, mode);
      for (const event of ['attack', 'hit']) {
        playBoardingClip(actor, clips, boardingClips[mode][event], false);
        const previous = actor.action;
        actor.mixer.update(previous.getClip().duration + 0.1);
        returnToBoardingIdle(actor, clips);
        assert.equal(actor.action.getClip().name, boardingClips[mode].idle);
        assert(actor.action.isRunning());
        assert(!previous.isScheduled());
        assert.equal(revolver.visible, mode === 'rifle');
        assert.equal(machete.visible, mode === 'melee');
      }
    }
    playBoardingClip(actor, clips, boardingDeathClip, false);
    actor.dead = true;
    actor.mixer.update(3);
    returnToBoardingIdle(actor, clips);
    assert.equal(actor.action.getClip().name, boardingDeathClip);
  }
  delete globalThis.createImageBitmap;
  delete globalThis.self;
}

run().then(
  () => console.log('PASS both UAL troopers, gun mount, movement, idle restoration and death'),
  (error) => {
    console.error(error);
    process.exitCode = 1;
  }
);
