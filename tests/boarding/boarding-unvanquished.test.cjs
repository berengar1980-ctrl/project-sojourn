'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  AnimationClip,
  AnimationMixer,
  Group,
  NumberKeyframeTrack,
  QuaternionKeyframeTrack,
  Vector3,
} = require('three');

const folder = path.resolve(__dirname, '../../public/boarding/unvanquished-local');

async function load(file, directory = folder) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const bytes = fs.readFileSync(path.join(directory, file + '.glb'));
  return new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    ''
  );
}

function checkCatalog(rangedVisual, meleeVisual, unvanquishedWeapons) {
  assert.equal(Object.keys(unvanquishedWeapons).length, 10);
  assert.equal(rangedVisual('sidearm'), 'blaster');
  assert.equal(rangedVisual('shotgun'), 'shotgun');
  assert.equal(rangedVisual('breacher'), 'rifle');
  assert.equal(rangedVisual('stub_revolver'), 'revolver');
  assert.equal(rangedVisual('bolt_pistol'), null);
  assert.equal(rangedVisual('missing'), null);
  assert.equal(meleeVisual('chainsword_short'), 'psaw');
  assert.equal(meleeVisual('combat_knife'), 'sword');
  assert.equal(meleeVisual('power_axe'), null);
  assert.equal(rangedVisual('hotshot_lasgun'), 'lgun');
  assert.equal(rangedVisual('salvage_needle_rifle_power'), 'mdriver');
  assert.equal(rangedVisual('boltgun'), 'chaingun');
  assert.equal(rangedVisual('melta_gun'), 'lcannon');
  assert.equal(rangedVisual('flamer'), 'flamer');
}

function checkWalkingCycle(prepareClips, boardingClips) {
  const end = Math.fround(70 / 60);
  const names = ['idle', 'walk', 'rifle_delta', 'psaw_delta', 'attack', 'psaw_attack', 'death2'];
  const source = {
    animations: names.map(
      (name) =>
        new AnimationClip(name, -1, [
          new NumberKeyframeTrack('foot.L.test', [0, 0.6, end, 89 / 60], [0, 1, 0, 0]),
        ])
    ),
  };
  const walk = source.animations.find((clip) => clip.name === 'walk');
  const clips = prepareClips(source, 'rifle', 'psaw');
  for (const mode of ['rifle', 'melee']) {
    const cycle = clips.find((clip) => clip.name === boardingClips[mode].walk);
    assert.equal(cycle.duration, end);
    const track = cycle.tracks[0];
    assert.equal(track.times.at(-1), end);
    assert.equal(track.values.at(-1), track.values[0]);
    assert.equal(track.values.length, 3);
  }
  assert(walk.duration > end, 'the source clip must remain intact');
  assert.equal(walk.tracks[0].times.length, 4);
}

function checkSawLoop(makeSawAttack) {
  const source = new AnimationClip('psaw_attack', 1 / 6, [
    new NumberKeyframeTrack('motor.test', [0, 1 / 12, 1 / 6], [0, 1, 0]),
  ]);
  const clip = makeSawAttack(source, 'saw');
  assert.equal(clip.duration, 1);
  assert.equal(source.tracks[0].times.length, 3);
  const interpolant = clip.tracks[0].createInterpolant();
  for (let cycle = 0; cycle < 6; cycle++) {
    assert(Math.abs(interpolant.evaluate(cycle / 6)[0]) < 0.00001);
    assert(Math.abs(interpolant.evaluate((cycle + 0.5) / 6)[0] - 1) < 0.00001);
  }
  assert(Math.abs(interpolant.evaluate(1)[0]) < 0.00001);
}

function checkAttackMotion(actor, clips, names, play, idle) {
  for (const mode of ['rifle', 'melee']) {
    actor.mode = mode;
    play(actor, clips, names[mode].idle, true, true);
    const hand = actor.model.getObjectByName('handR');
    const initial = hand.quaternion.clone();
    const tag = actor.model.getObjectByName('tag_weapon');
    const position = tag.getWorldPosition(new Vector3());
    play(actor, clips, names[mode].attack, false, true);
    const attack = actor.action;
    assert(attack.getClip().duration >= 0.48);
    actor.mixer.update(attack.getClip().duration * 0.45);
    if (mode === 'rifle') {
      assert(initial.angleTo(hand.quaternion) < 0.001, 'attack must preserve the weapon grip');
    } else assert.equal(attack.getClip().duration, 1);
    assert(position.distanceTo(tag.getWorldPosition(new Vector3())) > 0.001);
    actor.mixer.update(attack.getClip().duration);
    idle(actor, clips);
    assert(initial.angleTo(hand.quaternion) < 0.001);
    assert(!attack.isScheduled());
  }
  actor.mode = 'rifle';
}

async function checkSword(character, animations, weapons, prepareClips, createModel, names) {
  const { createBoardingSword, createSwordMotion } =
    await import('../../src/ui/boarding/boarding-unvanquished-sword.js');
  const motion = createSwordMotion(animations);
  weapons.sword = createBoardingSword();
  const model = createModel(character.scene, weapons, 'rifle', 'sword');
  const clips = prepareClips(animations, 'rifle', 'sword', motion);
  const clip = clips.find((c) => c.name === names.melee.attack);
  assert.equal(clip.duration, 1.75);
  const source = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../../src/data/boarding/sojourn-sword-attack.json'))
  );
  const socket = source.tracks.find((track) => track.name === 'tag_weapon.quaternion');
  assert.equal(socket.times.length, 11);
  const mixer = new AnimationMixer(model);
  const action = mixer.clipAction(clip).play();
  const tag = model.getObjectByName('tag_weapon');
  for (let i = 0; i < socket.times.length; i++) {
    mixer.setTime(Math.min(socket.times[i], clip.duration - 0.000001));
    const expected = socket.values.slice(i * 4, i * 4 + 4);
    const actual = tag.quaternion.toArray();
    const dot = Math.abs(expected.reduce((sum, value, j) => sum + value * actual[j], 0));
    assert(dot > 0.999, 'edited socket rotation must be played');
  }
  action.stop();
  assert(model.getObjectByName('Weapon_Machete').children[0].children.length >= 4);
}

async function checkOtherWeapons(
  character,
  animations,
  weapons,
  createUnvanquishedModel,
  prepareUnvanquishedClips,
  boardingClips
) {
  const standard = path.dirname(folder);
  weapons.revolver = (await load('gun-revolver', standard)).scene;
  const blades = createUnvanquishedModel(character.scene, weapons, 'revolver', 'psaw');
  const blade = blades.getObjectByName('Weapon_Machete');
  assert(blade && blade.children[0].name === weapons.psaw.name);
  assert(blades.getObjectByName('Weapon_Revolver'));
  assert(
    prepareUnvanquishedClips(animations, 'revolver', 'psaw').some(
      (c) => c.name === boardingClips.melee.attack
    )
  );
  assert(
    prepareUnvanquishedClips(animations, null, null).some(
      (c) => c.name === boardingClips.rifle.attack
    )
  );
  const unsupported = createUnvanquishedModel(character.scene, weapons, null, null);
  assert(!unsupported.getObjectByName('Weapon_Revolver'));
  assert(!unsupported.getObjectByName('Weapon_Machete'));
  const saw = createUnvanquishedModel(character.scene, weapons, 'rifle', 'psaw');
  assert(saw.getObjectByName('Weapon_Machete'));
}

function checkHitReaction(makeHitReaction, parseGrips) {
  const stance = new AnimationClip('stance', 1, [
    new QuaternionKeyframeTrack('hips.quaternion', [0], [0, 0, 0, 1]),
    new QuaternionKeyframeTrack('spine.quaternion', [0], [0, 0, 0, 1]),
    new QuaternionKeyframeTrack('handR.quaternion', [0], [0, 0, 0, 1]),
  ]);
  const hit = makeHitReaction(stance, 'hit');
  assert.equal(hit.duration, 0.4);
  const spine = hit.tracks[1];
  assert(Math.abs(spine.createInterpolant().evaluate(0.08)[2]) > 0.05);
  assert.deepEqual([...spine.values.slice(-4)], [0, 0, 0, 1]);
  assert.deepEqual([...hit.tracks[2].values], [...stance.tracks[2].values]);
  assert.equal(stance.tracks[1].times.length, 1);
  const rifle = { position: [1, 2, 3], quaternion: [0, 0, 0, 1], scale: 0.8 };
  assert.deepEqual(
    parseGrips({
      version: 6,
      quaternionOrder: 'xyzw',
      rotationSpace: 'local',
      weapons: {
        rifle,
        blaster: { ...rifle, scale: -1 },
        psaw: { ...rifle, quaternion: [0, 0, 0, 0] },
      },
    }),
    { rifle }
  );
  assert.deepEqual(parseGrips({ version: 5 }), {});
}

async function run() {
  const {
    rangedVisual,
    meleeVisual,
    unvanquishedWeapons,
    prepareUnvanquishedClips,
    createUnvanquishedModel,
    tryLoadUnvanquished,
    parseUnvanquishedGrips,
    unvanquishedHitClip,
  } = await import('../../src/ui/boarding/boarding-unvanquished.js');
  const {
    boardingClips,
    boardingDeathClip,
    playBoardingClip,
    returnToBoardingIdle,
    setBoardingWeapon,
  } = await import('../../src/ui/boarding/boarding-animation.js');
  const { makeSawAttack, makeHitReaction } =
    await import('../../src/ui/boarding/boarding-unvanquished-attacks.js');
  checkSawLoop(makeSawAttack);
  checkHitReaction(makeHitReaction, parseUnvanquishedGrips);
  checkCatalog(rangedVisual, meleeVisual, unvanquishedWeapons);
  checkWalkingCycle(prepareUnvanquishedClips, boardingClips);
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
    const clips = prepareUnvanquishedClips(animations, ranged, 'psaw');
    const model = createUnvanquishedModel(character.scene, weapons, ranged, 'psaw');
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
    checkAttackMotion(actor, clips, boardingClips, playBoardingClip, returnToBoardingIdle);
    if (ranged === 'shotgun') {
      playBoardingClip(actor, clips, boardingClips.rifle.idle, true, true);
      model.updateMatrixWorld(true);
      assert(new Vector3(1, 0, 0).transformDirection(gun.matrixWorld).z > 0.8);
    }
    for (const mode of ['rifle', 'melee']) {
      setBoardingWeapon(actor, mode);
      for (const event of ['idle', 'walk', 'attack', 'hit']) {
        const name = event === 'hit' ? unvanquishedHitClip(mode) : boardingClips[mode][event];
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
  await checkSword(
    character,
    animations,
    weapons,
    prepareUnvanquishedClips,
    createUnvanquishedModel,
    boardingClips
  );
  await checkOtherWeapons(
    character,
    animations,
    weapons,
    createUnvanquishedModel,
    prepareUnvanquishedClips,
    boardingClips
  );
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
