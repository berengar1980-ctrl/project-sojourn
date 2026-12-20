'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { AnimationMixer, Group, Vector3 } = require('three');

const folder = path.resolve(__dirname, '../../public/boarding/unvanquished-local');

async function load(file) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const bytes = fs.readFileSync(path.join(folder, file + '.glb'));
  return new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    ''
  );
}

async function run() {
  const {
    rangedVisual,
    unvanquishedWeapons,
    prepareUnvanquishedClips,
    createUnvanquishedModel,
    tryLoadUnvanquished,
  } = await import('../../src/ui/boarding/boarding-unvanquished.js');
  const {
    boardingClips,
    boardingDeathClip,
    playBoardingClip,
    returnToBoardingIdle,
    setBoardingWeapon,
  } = await import('../../src/ui/boarding/boarding-animation.js');
  assert.equal(Object.keys(unvanquishedWeapons).length, 10);
  assert.equal(rangedVisual('sidearm'), 'blaster');
  assert.equal(rangedVisual('shotgun'), 'shotgun');
  assert.equal(rangedVisual('breacher'), 'prifle');
  assert.equal(rangedVisual('hotshot_lasgun'), 'lgun');
  assert.equal(rangedVisual('salvage_needle_rifle_power'), 'mdriver');
  assert.equal(rangedVisual('boltgun'), 'chaingun');
  assert.equal(rangedVisual('melta_gun'), 'lcannon');
  assert.equal(rangedVisual('flamer'), 'flamer');
  // No local proprietary conversions in a clean CI checkout.
  if (!fs.existsSync(path.join(folder, 'manifest.json'))) {
    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = async () => ({ ok: false });
      assert.equal(await tryLoadUnvanquished('/', {}, () => {}), null);
    } finally {
      globalThis.fetch = originalFetch;
    }
    return;
  }
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 });
  const character = await load('character');
  const animations = await load('animations');
  assert.equal(character.animations.length, 0);
  assert.equal(animations.animations.length, 41);
  const weapons = {};
  for (const id of Object.keys(unvanquishedWeapons)) weapons[id] = (await load(id)).scene;
  for (const ranged of Object.keys(unvanquishedWeapons).filter((id) => id !== 'psaw')) {
    const clips = prepareUnvanquishedClips(animations, ranged);
    const model = createUnvanquishedModel(character.scene, weapons, ranged);
    const actor = {
      body: new Group(),
      model,
      mixer: new AnimationMixer(model),
      mode: 'rifle',
      action: null,
      dead: false,
    };
    const gun = model.getObjectByName('Weapon_Revolver');
    const saw = model.getObjectByName('Weapon_Machete');
    assert.equal(gun.parent.name, 'tag_weapon');
    assert.equal(saw.parent, gun.parent);
    assert(model.getObjectByName('Revolver_Muzzle'));
    if (ranged === 'shotgun') {
      playBoardingClip(actor, clips, boardingClips.rifle.idle, true, true);
      model.updateMatrixWorld(true);
      assert(new Vector3(1, 0, 0).transformDirection(gun.matrixWorld).z > 0.8);
    }
    for (const mode of ['rifle', 'melee']) {
      setBoardingWeapon(actor, mode);
      for (const event of ['idle', 'walk', 'attack', 'hit']) {
        const name = boardingClips[mode][event];
        playBoardingClip(actor, clips, name, event === 'idle' || event === 'walk', true);
        actor.mixer.update(0.1);
        assert.equal(actor.action.getClip().name, name);
        assert.equal(gun.visible, mode === 'rifle');
        assert.equal(saw.visible, mode === 'melee');
      }
      returnToBoardingIdle(actor, clips);
      assert.equal(actor.action.getClip().name, boardingClips[mode].idle);
    }
    playBoardingClip(actor, clips, boardingDeathClip, false, true);
    assert.equal(actor.action.getClip().name, boardingDeathClip);
  }
  delete globalThis.createImageBitmap;
  delete globalThis.self;
}

run().then(
  () => console.log('PASS Unvanquished catalog, fallback and optional real GLB integration'),
  (error) => {
    console.error(error);
    process.exitCode = 1;
  }
);
