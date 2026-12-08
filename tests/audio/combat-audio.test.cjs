'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (module) => loadStandaloneTypeScriptModule(root, module);
const { COMBAT_SOUND_PROFILES, synthesizeCombatSound } = load(
  'src/systems/audio/combat-audio-profiles.ts'
);
const { COMBAT_RECORDINGS, cleanCombatRecording, mixRecordedCombatSound } = load(
  'src/systems/audio/combat-recordings.ts'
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
// Noisy lead-in, DC offset, strong attack and a quiet residual tail.
const noisy = Float32Array.from({ length: 24000 }, (_, i) => {
  const background = 0.14 + 0.008 * Math.sin(i * 2.1);
  const t = i - 4800;
  return background + (t < 0 ? 0 : 0.8 * Math.exp(-t / 500) * Math.sin(t * 0.35));
});
const clean = cleanCombatRecording(noisy, 24000);
assert(clean.length < 20500, 'low-level recording lead-in must be removed');
assert(clean.length > 18000, 'the real attack and tail are preserved');
assert(clean[0] === 0 && clean.every(Number.isFinite));
assert(clean.some((value) => Math.abs(value) > 0.85), 'strong transients remain intact');
const tailEnergy = clean.slice(-2400).reduce((sum, value) => sum + value * value, 0) / 2400;
assert(tailEnergy < 0.00003, 'quiet residual noise is attenuated');
assert.equal(cleanCombatRecording(new Float32Array(1000).fill(0.2), 24000).length, 0);
const recordingKeys = Object.keys(COMBAT_RECORDINGS);
const fakeRecording = Float32Array.from({ length: 24000 }, (_, i) =>
  i < 80 ? i / 80 : Math.exp(-(i - 80) / 1800) * Math.cos(i * 0.7)
);
const recorded = new Map(recordingKeys.map((key) => [key, fakeRecording]));
for (const name of Object.values(COMBAT_RECORDINGS)) {
  const file = fs.readFileSync(path.join(root, 'public/audio/combat', name));
  assert(file.length > 3000, 'recorded source is bundled: ' + name);
}
for (const family of families) {
  for (const phase of ['launch', 'shield', 'hull']) {
    const synth = synthesizeCombatSound(family, phase, 24000);
    const mixed = mixRecordedCombatSound(family, phase, 24000, recorded);
    assert.notDeepEqual(mixed, synth, 'recorded layers must affect every cue');
    assert(mixed.every((value) => Number.isFinite(value) && Math.abs(value) <= 0.89));
    assert.equal(mixed[mixed.length - 1], 0);
    assert.deepEqual(mixRecordedCombatSound(family, phase, 24000, new Map()), synth);
  }
}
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
