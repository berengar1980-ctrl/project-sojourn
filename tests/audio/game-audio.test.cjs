'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');

const audio = read('src/systems/audio/game-audio-service.ts');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const {
  engineLoopLevel,
  rcsLoopLevel,
  createRcsPlaybackGate,
  resolveAudioSettings,
  updateCombatShipAudio,
} = loadStandaloneTypeScriptModule(root, 'src/systems/audio/game-audio-service.ts');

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
const gate = createRcsPlaybackGate();
let weakOnsets = 0;
let previous = 0;
let weakFrames = 0;
for (let frame = 0; frame < 3600; frame++) {
  const current = gate.update(0.2, frame / 60);
  if (current > 0 && previous === 0) weakOnsets++;
  if (current > 0) weakFrames++;
  previous = current;
}
assert(weakOnsets <= 67 && weakFrames < 750, 'weak corrections must not become continuous audio');
gate.reset();
for (let frame = 0; frame < 600; frame++) {
  assert.equal(gate.update(0.02, frame / 60), 0, 'idle micro-corrections are silent');
}
for (let frame = 0; frame < 600; frame++) {
  assert.equal(gate.update(0.8, 10 + frame / 60), 0.8, 'strong sustained thrust stays audible');
}
assert.equal(gate.update(0, 20.2), 0);
assert.equal(gate.update(0.2, 21, true), 0.2, 'weak translation remains audible');
assert.equal(gate.update(0, 21.1, true), 0, 'translation audio stops with thrust');
assert.equal(gate.update(0.04, 22, false, true), 0.04, 'idle impulse is quiet but audible');
assert.equal(gate.update(0, 22.1, false, true), 0);
const { activeManeuverThrusterBursts } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/ships/ship-maneuver-thrusters.ts'
);
const hardpoints = {
  pivot: { x: 0, y: 0 },
  maneuverThrusters: [{ id: 'test', x: 1, y: 0, forceX: 0, forceY: 1 }],
};
const idle = {
  turnRateRadiansPerSecond: 0.3,
  angularThrust: 0,
  lateralThrust: 0,
  longitudinalThrust: 0,
};
let visualStarts = 0;
let wasActive = false;
for (let frame = 0; frame < 3600; frame++) {
  const now = frame / 60;
  assert.equal(activeManeuverThrusterBursts(hardpoints, idle, now).length, 0);
  const active =
    activeManeuverThrusterBursts(hardpoints, { ...idle, angularThrust: 0.2 }, now).length > 0;
  if (active && !wasActive) visualStarts++;
  wasActive = active;
}
assert(
  visualStarts >= 59 && visualStarts <= 61,
  'weak visual pulses limited to about one per second'
);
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
    audio.includes('rcsGate.update(intensity, timeSeconds, sustained, demand.rcsOnly)') &&
    audio.includes('RCS_WEAK_INTERVAL_SECONDS'),
  'RCS audio must follow actual thrust and bound weak retriggers'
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
