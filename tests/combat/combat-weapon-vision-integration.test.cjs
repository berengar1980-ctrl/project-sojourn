'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const effects = loadStandaloneTypeScriptModule(
  root,
  'src/ui/combat/combat-weapon-vision-renderer.ts'
);
const timing = loadStandaloneTypeScriptModule(root, 'src/core/combat-visual-timings.ts');

function recordingCanvas() {
  const operations = [];
  const context = {
    globalAlpha: 1,
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale(x, y) {
      operations.push({ type: 'scale', x, y });
    },
    beginPath() {},
    closePath() {},
    rect() {},
    clip() {},
    arc() {},
    moveTo() {},
    lineTo() {},
    fillRect() {
      operations.push({ type: 'rect', color: this.fillStyle });
    },
    fill() {
      operations.push({ type: 'fill', color: this.fillStyle });
    },
    stroke() {
      operations.push({ type: 'stroke', color: this.strokeStyle });
    },
  };
  return { context, operations };
}

const from = { x: 30, y: 50 },
  to = { x: 750, y: 50 };
const lab = loadStandaloneTypeScriptModule(root, 'src/ui/combat/combat-weapon-lab03.ts');
const families = Object.keys(lab.LAB_IMPACT_SECONDS);
assert.equal(families.length, 10);
const beams = {
  pulse_laser: [timing.VISION_PULSE_SECONDS, 0.42],
  front_repeater: [timing.VISION_REPEATER_SECONDS, 0.045],
  flux_projector: [0.45, 0.13],
  ion_laser: [timing.VISION_ION_LASER_SECONDS, 0.1],
  ion_cannon: [timing.ION_CANNON_ARC_SECONDS, 0.075],
  railgun: [timing.RAIL_LANCE_SECONDS, 0.045],
};
for (const [family, [lifetime, delay]] of Object.entries(beams)) {
  for (const scale of [0.25, 1, 2]) {
    const image = recordingCanvas();
    lab.labBeam(image.context, family, from, to, 0.02, lifetime, delay, scale);
    assert.deepEqual(
      image.operations[0],
      { type: 'scale', x: scale, y: scale },
      family + ' uses camera scale exactly once'
    );
    assert(image.operations.length > 1, family + ' draws visible shot geometry');
    const expired = recordingCanvas();
    lab.labBeam(expired.context, family, from, to, lifetime + 0.01, lifetime, delay, scale);
    assert.equal(expired.operations.length, 0);
  }
}
for (const family of ['plasma_battery', 'guided_missile', 'he_missile']) {
  for (const scale of [0.25, 1, 2]) {
    const image = recordingCanvas();
    assert(
      effects.drawVisionProjectile(image.context, family, to, { x: 1, y: 0 }, 0.25, 5, scale, 0.8)
    );
    assert.deepEqual(image.operations[0], { type: 'scale', x: scale, y: scale });
    assert(image.operations.length > 1);
  }
}
assert.equal(
  effects.drawVisionProjectile(recordingCanvas().context, 'railgun', to, { x: 1, y: 0 }, 0.2, 1),
  false
);
const cannon = recordingCanvas();
effects.drawVisionAutocannon(cannon.context, from, to, 0.24, 0.6);
assert(
  cannon.operations.some((op) => op.color === '#b2b4a9'),
  'Schrapnellnadel has a metal body'
);
for (const family of families) {
  for (const shield of [true, false]) {
    const hit = recordingCanvas();
    effects.drawVisionWeaponImpact(hit.context, family, to, 0.13, 37, shield);
    assert(hit.operations.length >= 2, family + ' renders a contact effect');
    const faded = recordingCanvas();
    effects.drawVisionWeaponImpact(
      faded.context,
      family,
      to,
      lab.LAB_IMPACT_SECONDS[family] + 0.01,
      37,
      shield
    );
    assert.equal(faded.operations.length, 0, family + ' expires cleanly');
  }
}
const ionImpact = recordingCanvas(),
  cannonImpact = recordingCanvas();
effects.drawVisionWeaponImpact(ionImpact.context, 'ion_laser', to, 0.2, 19, false);
effects.drawVisionWeaponImpact(cannonImpact.context, 'ion_cannon', to, 0.2, 19, false);
assert.notDeepEqual(
  ionImpact.operations,
  cannonImpact.operations,
  'Interferometer and Koronafalle have distinct contact visuals'
);
const runtime = fs.readFileSync(
  path.join(root, 'src/systems/combat/strategic-combat-weapons.ts'),
  'utf8'
);
const renderer = fs.readFileSync(
  path.join(root, 'src/ui/combat/fleet-native-combat-renderer.ts'),
  'utf8'
);
const impactBatch = fs.readFileSync(
  path.join(root, 'src/ui/combat/combat-impact-visual-batch.ts'),
  'utf8'
);
const types = fs.readFileSync(
  path.join(root, 'src/systems/combat/strategic-combat-types.ts'),
  'utf8'
);
const nativeWeaponPainters = fs.readFileSync(
  path.join(root, 'src/ui/combat/combat-native-weapon-painters.ts'),
  'utf8'
);
const fleetRenderer = fs.readFileSync(
  path.join(root, 'src/ui/combat/fleet-native-combat-renderer.ts'),
  'utf8'
);
const nativeBeam = fs.readFileSync(path.join(root, 'src/ui/combat/combat-beam-visual.ts'), 'utf8');
assert(
  types.includes('readonly weaponFamily?: ShipWeaponFamily'),
  'weapon identity is retained on the existing impact event'
);
assert(
  runtime.includes('weaponFamily: weapon.weapon.family') &&
    runtime.includes('weaponFamily: projectile.family'),
  'instant beams and travelling projectiles both attribute impacts to the correct weapon'
);
assert(
  renderer.includes('drawCombatBeamVisual(') &&
    nativeBeam.includes('drawIonCannonArc(') &&
    nativeBeam.includes('drawRailgunLance('),
  'existing ion cannon and railgun flight effects remain in use'
);
assert(
  nativeBeam.includes('drawVisionIonLaser(') &&
    nativeBeam.includes('drawVisionPulseLaser(') &&
    fleetRenderer.includes('paintNativeAutocannonBursts(') &&
    nativeWeaponPainters.includes('drawVisionAutocannon(') &&
    renderer.includes('drawCombatImpactBatch(') &&
    impactBatch.includes('drawVisionWeaponImpact('),
  'the game renderer uses the requested new beam, burst and contact effects'
);
assert(
  !runtime.includes('AUTOCANNON_ROUNDS'),
  'visual seven-shot salvo never multiplies real weapon damage'
);
console.log('PASS ten selected Waffenlabor 03 effects, scale, expiry and native integration');
