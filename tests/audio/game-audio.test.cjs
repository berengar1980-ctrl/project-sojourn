'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');

const audioPath = 'src/systems/audio/game-audio-service.ts';
const audio = read(audioPath);
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const api = loadStandaloneTypeScriptModule(root, audioPath);
const { engineLoopLevel, rcsLoopLevel, resolveAudioSettings, updateCombatShipAudio } = api;

assert.deepEqual(resolveAudioSettings({ ambienceVolume: 0.32, rcsVolume: 1 }), {
  ambienceVolume: 0.32,
  engineVolume: 0.32,
  rcsVolume: 1,
});
assert.deepEqual(resolveAudioSettings({ ambienceVolume: 0, engineVolume: 0.8, rcsVolume: 0.5 }), {
  ambienceVolume: 0,
  engineVolume: 0.8,
  rcsVolume: 0.5,
});
assert.equal(resolveAudioSettings({ engineVolume: 0 }).engineVolume, 0);
const combatAudioCalls = [];
const combatAudio = {
  updatePlayerRcs: (...args) => combatAudioCalls.push(args),
  clearPlayerRcs: () => combatAudioCalls.push('clear'),
};
const combatHardpoints = { engines: [], maneuverThrusters: [] };
const attacker = { hullHp: 10, longitudinalThrust: 0.8, angularThrust: 0.5 };
const liveCombat = { attacker, winner: null };
updateCombatShipAudio(combatAudio, combatHardpoints, liveCombat, 1);
updateCombatShipAudio(combatAudio, combatHardpoints, null, 2);
updateCombatShipAudio(combatAudio, combatHardpoints, { ...liveCombat, winner: 'attacker' }, 3);
updateCombatShipAudio(
  combatAudio,
  combatHardpoints,
  { ...liveCombat, attacker: { ...attacker, hullHp: 0 } },
  4
);
updateCombatShipAudio(combatAudio, undefined, liveCombat, 5);
assert.deepEqual(combatAudioCalls, [
  [combatHardpoints, attacker, 1],
  'clear',
  'clear',
  'clear',
  'clear',
]);
assert.equal(engineLoopLevel(0, 0.5), 0);
assert.equal(engineLoopLevel(-1, 0.5), 0);
assert.equal(engineLoopLevel(1, 0), 0);
assert.equal(engineLoopLevel(1, 0.5), 0.4);
assert(engineLoopLevel(0.5, 0.5) < engineLoopLevel(1, 0.5));
assert(audio.includes('state.longitudinalThrust ?? 0'));
assert(audio.includes('engine.setThrust(0)'));
assert(audio.includes('audio.loop = true'));
assert.equal(rcsLoopLevel(0, 0.46), 0);
assert.equal(rcsLoopLevel(1, 0), 0);
assert.equal(rcsLoopLevel(1, 1), 0.25);
const thrusterPath = 'src/systems/ships/ship-maneuver-thrusters.ts';
const thrusters = loadStandaloneTypeScriptModule(root, thrusterPath);
const activeBursts = thrusters.activeManeuverThrusterBursts;
const { mainEngineThrust, ThrusterPresentation } = thrusters;
const hardpoints = {
  pivot: { x: 0, y: 0 },
  engines: [{ id: 'main' }],
  maneuverThrusters: [{ id: 'test', x: 1, y: 0, forceX: 0, forceY: 1 }],
};
const idle = {
  turnRateRadiansPerSecond: 0.3,
  angularThrust: 0,
  lateralThrust: 0,
  longitudinalThrust: 0,
};
const envelope = new ThrusterPresentation();
const neutral = { ...idle, turnRateRadiansPerSecond: 0 };
for (let frame = 0; frame < 3600; frame++) {
  const now = frame / 60;
  assert.equal(activeBursts(hardpoints, idle, now).length, 0);
  for (const angularThrust of [0.2, 0.8]) {
    const active = activeBursts(hardpoints, { ...idle, angularThrust }, now);
    assert.equal(active[0].intensity, angularThrust, 'turns must not be clock-pulsed');
  }
  const powered = { ...neutral, angularThrust: 0.2, longitudinalThrust: 0.5 };
  const raw = frame % 4 === 0 ? neutral : powered;
  const presented = envelope.update(hardpoints, raw, now);
  if (frame > 0) {
    assert.equal(activeBursts(hardpoints, presented, now)[0].intensity, 0.2);
    assert.equal(mainEngineThrust(presented), 0.5, 'brief gaps must not extinguish the drive');
  }
}
assert.deepEqual(envelope.update(hardpoints, neutral, 61), neutral, 'long gaps end all effects');
const turn = { ...neutral, angularThrust: 0.5 };
envelope.update(hardpoints, turn, 62);
assert.equal(envelope.update(hardpoints, neutral, 62.2).angularThrust, 0.5);
assert.equal(envelope.update(hardpoints, neutral, 62.3).angularThrust, 0);
envelope.update(hardpoints, turn, 63);
const reversed = envelope.update(hardpoints, { ...turn, angularThrust: -0.5 }, 63.1);
assert.equal(reversed.angularThrust, -0.5);
const translation = { ...neutral, lateralThrust: 0.3 };
assert.deepEqual(envelope.update(hardpoints, translation, 63.2), translation);
assert.equal(envelope.update(hardpoints, neutral, 63.3).lateralThrust, 0.3);
const impulse = { ...neutral, angularThrust: 0.04, rcsOnly: true };
assert.deepEqual(envelope.update(hardpoints, impulse, 63.4), impulse);
const idlePulseEnd = { ...neutral, rcsOnly: true };
assert.deepEqual(envelope.update(hardpoints, idlePulseEnd, 63.5), idlePulseEnd);
assert.deepEqual(envelope.update(hardpoints, neutral, 63.6), neutral);
envelope.update(hardpoints, turn, 64);
assert.deepEqual(envelope.update({ ...hardpoints }, neutral, 64.1), neutral);
envelope.update(hardpoints, turn, 65);
assert.deepEqual(envelope.update(hardpoints, neutral, 1), neutral, 'clock rewind resets effects');
envelope.update(hardpoints, { ...neutral, longitudinalThrust: 0.7 }, 2);
const braking = envelope.update(hardpoints, { ...neutral, longitudinalThrust: -0.5 }, 2.1);
assert.equal(mainEngineThrust(braking), 0);
envelope.reset();
assert.deepEqual(envelope.update(hardpoints, neutral, 2.2), neutral);
const bursts = read('src/systems/ships/ship-maneuver-thrusters.ts');
const visual = read('src/ui/ships/ship-maneuver-effects-renderer.ts');
const controller = read('src/app/game-controller.ts');
const sceneTick = read('src/app/game-controller-scene-tick.ts');
const salvage = read('src/app/game-controller-salvage.ts');
const settings = read('src/ui/settings/settings-menu.ts');
const duel = read('src/ui/start/duel-lobby.ts');
const styles = read('src/ui/styles.css');
const settingsCall =
  read('src/app/game-controller-career-install.ts').match(/createSettingsMenu\([^;]+\);/s)?.[0] ??
  '';

const rcsPath = path.join(root, 'public/audio/spacecraft-rcs-thruster-burst.ogg');
const rcs = fs.readFileSync(rcsPath);
assert.equal(rcs.subarray(0, 4).toString('ascii'), 'OggS');

assert(
  audio.includes('AMBIENCE_URL') &&
    audio.includes('loadOptionalOgg') &&
    audio.includes('ambience.loop = true') &&
    audio.includes("window.addEventListener('pointerdown', unlock") &&
    audio.includes("window.addEventListener('keydown', unlock"),
  'optional deep-space ambience must loop and unlock after the first browser user gesture'
);

assert(
  bursts.includes('activeManeuverThrusterBursts') &&
    visual.includes('activeManeuverThrusterBursts') &&
    audio.includes('activeManeuverThrusterBursts'),
  'RCS visual and audio must use the same burst decision function'
);

assert(
  audio.includes('state.longitudinalThrust ?? 0') &&
    audio.includes('presentation.update(hardpoints, raw, timeSeconds)') &&
    audio.includes('presentation.reset()'),
  'RCS audio must follow the common presentation envelope and reset on scene transitions'
);

assert(
  controller.includes('tickControllerScene(context, deltaSeconds)') &&
    sceneTick.includes('context.audio.updatePlayerRcs') &&
    salvage.includes('options.audio.updatePlayerRcs'),
  'player RCS audio must run in mining/local and salvage spaces'
);

assert(
  audio.includes('getSettings(): GameAudioSettings') &&
    audio.includes('setAmbienceVolume(volume: number)') &&
    audio.includes('setEngineVolume(volume: number)') &&
    audio.includes('setRcsVolume(volume: number)') &&
    audio.includes('localStorage.setItem'),
  'audio volume settings must be adjustable and persist in browser storage'
);

assert(
  settingsCall.includes('context.audio') &&
    settingsCall.includes('options.onReturnToMainMenu') &&
    settingsCall.includes('state.playerProfile') &&
    settings.includes('EINSTELLUNGEN') &&
    settings.includes('data-audio-volume="ambience"') &&
    settings.includes('data-audio-volume="engine"') &&
    settings.includes('data-audio-volume="rcs"') &&
    settings.includes('settings-menu__main-menu') &&
    settings.includes('settings-menu__backdrop') &&
    settings.includes('settings-menu__chrome') &&
    settings.includes("document.body.classList.add('app-has-system-bar')") &&
    settings.includes('aria-modal="true"') &&
    settings.includes("event.key === 'Escape'") &&
    settings.includes("event.key !== 'Tab'") &&
    settings.includes("backdrop.addEventListener('click', onClose)") &&
    settings.includes('confirmation.request(') &&
    settings.includes('onReturnToMainMenu'),
  'general settings menu must expose audio controls and a main-menu return action'
);

assert(
  duel.includes('createSettingsMenu(audio, onBack)') &&
    duel.includes('settingsMenu.destroy()') &&
    duel.includes('updateCombatShipAudio(audio, hardpoints, simulationPaused ? null : snapshot') &&
    sceneTick.includes('updateCombatShipAudio(') &&
    salvage.includes('updateCombatShipAudio(') &&
    styles.includes('.settings-menu__chrome') &&
    styles.includes('body.app-has-system-bar #app') &&
    !styles.includes('body:has(.local-space-shell) .settings-menu'),
  'duels and campaign must share one scene-independent system console'
);

assert(
  settings.includes('data-career-save') &&
    settings.includes('data-career-status') &&
    settings.includes('settings-menu__main-menu:not([data-career-save])'),
  'settings console must expose a separate Career save action without hijacking main menu'
);

console.log('PASS bundled ambience loop, RCS audio and settings menu wiring');

{
  const calls = [];
  const service = {
    ...combatAudio,
    combat: { drive: { hardpoints: combatHardpoints, state: attacker, gain: 0.4 } },
    updatePlayerRcs: (...args) => calls.push(args),
    clearPlayerRcs: () => calls.push('clear'),
  };
  updateCombatShipAudio(service, undefined, liveCombat, 6);
  assert.deepEqual(calls[0], [combatHardpoints, attacker, 6]);
  updateCombatShipAudio(service, undefined, null, 7);
  service.combat.silenceDrive = true;
  updateCombatShipAudio(service, combatHardpoints, liveCombat, 8);
  assert.deepEqual(calls.slice(1), ['clear', 'clear']);
}

async function testCombatImpactSamples() {
  const original = globalThis.AudioContext;
  const originalFetch = globalThis.fetch;
  const samples = new Map(
    ['shield', 'hull'].map((kind) => {
      const bytes = fs.readFileSync(path.join(root, `public/audio/${kind}-impact.ogg`));
      assert.equal(bytes.subarray(0, 4).toString('ascii'), 'OggS');
      return [`/audio/${kind}-impact.ogg`, bytes];
    })
  );
  const requested = [];
  globalThis.fetch = async (url) => {
    requested.push(url);
    const bytes = samples.get(url);
    assert(bytes, `unexpected combat audio request: ${url}`);
    return {
      ok: true,
      arrayBuffer: async () =>
        bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    };
  };
  const notes = [];
  const pans = [];
  let volume = 0.5;
  const param = {
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  };
  function connect(node) {
    return node;
  }
  globalThis.AudioContext = class {
    state = 'running';
    currentTime = 1;
    sampleRate = 24000;
    createBuffer(_, size, rate) {
      const data = new Float32Array(size);
      return { duration: size / rate, getChannelData: () => data };
    }
    async decodeAudioData(data) {
      const bytes = Buffer.from(data);
      const duration = bytes.equals(samples.get('/audio/shield-impact.ogg')) ? 0.7 : 1.3;
      assert([...samples.values()].some((sample) => bytes.equals(sample)));
      return { duration, getChannelData: () => Float32Array.of(0.5) };
    }
    createBufferSource() {
      return {
        playbackRate: {},
        connect,
        start() {
          const data = this.buffer.getChannelData(0);
          assert.ok(data.every(Number.isFinite));
          assert.ok(data.some((n) => Math.abs(n) > 0.1));
          notes.push(this.buffer.duration);
        },
      };
    }
    createGain() {
      return { gain: param, connect };
    }
    createStereoPanner() {
      const pan = { value: 0 };
      pans.push(pan);
      return { pan, connect };
    }
    close() {
      return Promise.resolve();
    }
  };
  try {
    const mix = new api.CombatAudio(() => volume);
    mix.play('shield', 1, 0);
    assert.equal(notes.length, 0);
    mix.unlock();
    mix.play('shield', 1, -2);
    assert.equal(notes.length, 0, 'old synthesized hits must never play');
    mix.unlock();
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(requested.sort(), [...samples.keys()].sort());
    mix.play('shield', 1, -2);
    mix.play('hull', 1, 0.5);
    mix.play('destruction', 1, 1);
    volume = 0;
    mix.play('hull', 1, 1);
    assert.deepEqual(notes, [0.7, 1.3, 2.8]);
    assert.deepEqual(
      pans.map((p) => p.value),
      [-1, 0.5, 1]
    );
    mix.destroy();
  } finally {
    globalThis.fetch = originalFetch;
    if (original === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = original;
  }
}

testCombatImpactSamples().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
