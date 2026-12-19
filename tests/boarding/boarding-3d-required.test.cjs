'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const panel = read('src/ui/boarding/boarding-tactical-panel.ts');
const css = read('src/ui/styles.css');
const scene = read('src/ui/boarding/boarding-scene.js');
const pkg = JSON.parse(read('package.json'));
const lock = JSON.parse(read('package-lock.json'));

assert(!/cellMarkup|gridMarkup|boarding-cell|2D-Ersatzansicht/.test(panel));
assert(!/\.boarding-grid\b|\.boarding-cell\b/.test(css));
assert(panel.includes('3D-ENTERKAMPF NICHT VERFÜGBAR'));
assert(panel.includes('const unavailable = !this.scene || busy'));
assert(panel.includes('class="boarding-controls"'));
assert(panel.includes('class="boarding-briefing"'));
assert(css.includes("'scene roster'"));
assert(css.includes('grid-area: scene;'));
assert(!css.includes('height: clamp(360px, 58vh, 760px)'));
assert(scene.includes('boarding-scene-health'));
assert(!scene.includes('boarding-scene-unit-label'));
assert.equal(pkg.dependencies.three, lock.packages[''].dependencies.three);
assert.equal(pkg.dependencies.three, lock.packages['node_modules/three'].version);
assert(pkg.scripts.predev.includes('ensure-boarding-dependency.cjs'));
assert(pkg.scripts.prestart.includes('ensure-boarding-dependency.cjs'));

const assets = read('src/ui/boarding/boarding-assets.js');
assert(scene.includes('loadBoardingAssets'));
assert(!scene.includes('createObjectURL'), 'boarding must not require local file selection');
function manifest(file) {
  assert(assets.includes('boarding/' + file));
  const model = fs.readFileSync(path.join(root, 'public/boarding', file));
  assert.equal(model.toString('ascii', 0, 4), 'glTF');
  assert.equal(model.readUInt32LE(4), 2);
  assert.equal(model.readUInt32LE(8), model.length);
  return JSON.parse(model.toString('utf8', 20, 20 + model.readUInt32LE(12)));
}
for (const file of ['boarding-trooper-01.glb', 'boarding-trooper-02.glb']) {
  const model = manifest(file);
  assert(model.skins.length > 0);
  assert(model.nodes.some((node) => node.name === 'weapon_hand_r'));
  assert(!model.animations?.length, 'character geometry must be separate from animation clips');
}
const animations = manifest('boarding-ual.glb');
for (const name of [
  'UAL1_Pistol_Idle_Loop',
  'UAL1_Pistol_Aim_Neutral',
  'UAL1_Pistol_Shoot',
  'UAL1_Hit_Chest',
  'UAL1_Sword_Idle',
  'UAL1_Sword_Attack',
  'UAL1_Jog_Fwd_Loop',
  'UAL1_Death01',
]) {
  assert(
    animations.animations.some((clip) => clip.name === name),
    'missing UAL clip ' + name
  );
}
assert(manifest('gun-revolver.glb').nodes.some((node) => node.name === 'Gun_Revolver'));
assert(manifest('boarding-machete.glb').nodes.some((node) => node.name === 'Weapon_Machete'));

// Every cap texture is shipped locally; WebP container length must be intact.
for (const variant of ['steel', 'grate', 'maintenance', 'hazard']) {
  const texture = fs.readFileSync(
    path.join(root, 'public', 'boarding', 'floor', variant + '.webp')
  );
  assert.equal(texture.toString('ascii', 0, 4), 'RIFF');
  assert.equal(texture.toString('ascii', 8, 12), 'WEBP');
  assert.equal(texture.readUInt32LE(4) + 8, texture.length);
}
assert(scene.includes('[side, cap, side]'));
assert(scene.includes('side.clippingPlanes = clip'));
assert(scene.includes('clippingPlanes: clip'));
assert(scene.includes('setFloorTint('));

console.log('PASS 3D boarding is required and renderer dependency is declared');
