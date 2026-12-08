'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (module) => loadStandaloneTypeScriptModule(root, module);
const { COMBAT_SOUND_PROFILES, synthesizeCombatSound } = load(
  'src/systems/audio/combat-audio-profiles.ts'
);
const { CombatAudioEvents } = load('src/systems/audio/combat-audio.ts');

const families = [
  'pulse_laser',
  'front_repeater',
  'flux_projector',
  'plasma_battery',
  'guided_missile',
  'ion_laser',
  'ion_cannon',
  'autocannon',
  'railgun',
  'he_missile',
  'ion',
  'shaped_charge',
  'hunter',
];
assert.deepEqual(Object.keys(COMBAT_SOUND_PROFILES), families);
const signatures = new Set();
for (const family of families) {
  for (const phase of ['launch', 'shield', 'hull']) {
    const pcm = synthesizeCombatSound(family, phase, 24000);
    assert(pcm.length >= 4800);
    assert.deepEqual(pcm, synthesizeCombatSound(family, phase, 24000));
    assert(pcm.every((value) => Number.isFinite(value) && Math.abs(value) <= 0.81));
    assert(Math.abs(pcm[0]) < 0.001 && Math.abs(pcm[pcm.length - 1]) < 0.001);
    const energy = pcm.reduce((sum, value) => sum + value * value, 0) / pcm.length;
    assert(energy > 0.0001 && energy < 0.3, 'audible signal with headroom');
    signatures.add(Array.from(pcm.slice(100, 120)).join(','));
  }
}
assert.equal(signatures.size, families.length * 3);
const tracker = new CombatAudioEvents();
const sounds = [];
const emit = (sound) => sounds.push(sound);
const impact = { serial: 1, layer: 'shield', damage: 10, weaponFamily: 'railgun' };
const duel = {
  attacker: { id: 'a' },
  defender: { id: 'b' },
  elapsedSeconds: 0.1,
  recentWeaponLaunches: [{ serial: 1, family: 'railgun', elapsedSeconds: 0.1 }],
  recentImpacts: [impact],
  lastImpact: impact,
};
tracker.observe([duel, duel], 1, emit);
tracker.observe([duel], 1.1, emit);
assert.deepEqual(
  sounds.map((sound) => sound.phase),
  ['launch', 'shield']
);
const hull = { ...impact, serial: 2, layer: 'hull' };
const miss = { ...impact, serial: 3, layer: 'miss', damage: 0 };
tracker.observe([{ ...duel, recentImpacts: [impact, hull, miss], lastImpact: miss }], 1.2, emit);
assert.equal(sounds.length, 3);
assert.equal(sounds[2].phase, 'hull');
const mine = { serial: 4, layer: 'shield', damage: 4, mineKind: 'ion' };
tracker.observe([{ ...duel, recentMineImpacts: [mine], lastImpact: mine }], 1.3, emit);
assert.equal(sounds[3].family, 'ion');
assert.equal(sounds[3].phase, 'shield');
const fresh = new CombatAudioEvents();
fresh.observe([{ ...duel, elapsedSeconds: 30 }], 2, emit);
assert.equal(sounds.length, 4, 'joining an existing battle must not replay old shots');
console.log('PASS distinct combat sounds, layered impacts and shared event deduplication');
