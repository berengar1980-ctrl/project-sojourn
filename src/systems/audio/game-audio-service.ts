import type { ShipHardpoints } from '../../core/ship-types';
import {
  activeManeuverThrusterBursts,
  hasRotationDemand,
  mainEngineThrust,
  type ManeuverDemand,
} from '../ships/ship-maneuver-thrusters';

// Bundled ambience and drive loops; missing or invalid assets remain silent.
const AMBIENCE_URL = '/audio/deep-space.ogg';
const ENGINE_URL = '/audio/ion-drive.ogg';
const RCS_BURST_URL = '/audio/spacecraft-rcs-thruster-burst.ogg';

const DEFAULT_AMBIENCE_VOLUME = 0.22;
const DEFAULT_RCS_VOLUME = 0.46;
const AUDIO_SETTINGS_STORAGE_KEY = 'sojourn.audio-settings.v1';
const RCS_WEAK_INTERVAL_SECONDS = 0.9;
const RCS_MIN_BURST_SECONDS = 0.16;

export interface GameAudioSettings {
  readonly ambienceVolume: number;
  readonly engineVolume: number;
  readonly rcsVolume: number;
}

export interface GameAudioService {
  getSettings(): GameAudioSettings;
  setAmbienceVolume(volume: number): void;
  setEngineVolume(volume: number): void;
  setRcsVolume(volume: number): void;
  updatePlayerRcs(
    hardpoints: ShipHardpoints,
    state: Partial<ManeuverDemand>,
    timeSeconds: number
  ): void;
  setEngineThrust(thrust: number): void;
  clearPlayerRcs(): void;
  destroy(): void;
}

/** The same cockpit audio route for standalone and embedded combat. */
export function updateCombatShipAudio(
  audio: GameAudioService,
  hardpoints: ShipHardpoints | undefined,
  combat:
    | {
        readonly attacker: Partial<ManeuverDemand> & { readonly hullHp: number };
        readonly winner: string | null;
      }
    | null
    | undefined,
  timeSeconds: number
): void {
  if (!hardpoints || !combat || combat.winner !== null || combat.attacker.hullHp <= 0) {
    audio.clearPlayerRcs();
    return;
  }
  audio.updatePlayerRcs(hardpoints, combat.attacker, timeSeconds);
}

function clampVolume(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function storedVolume(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? clampVolume(value) : fallback;
}

export function resolveAudioSettings(
  parsed: Partial<Record<keyof GameAudioSettings, unknown>> | null
): GameAudioSettings {
  const ambienceVolume = storedVolume(parsed?.ambienceVolume, DEFAULT_AMBIENCE_VOLUME);
  return {
    ambienceVolume,
    engineVolume: storedVolume(parsed?.engineVolume, ambienceVolume),
    rcsVolume: storedVolume(parsed?.rcsVolume, DEFAULT_RCS_VOLUME),
  };
}

function loadStoredSettings(): GameAudioSettings {
  try {
    return resolveAudioSettings(
      JSON.parse(window.localStorage.getItem(AUDIO_SETTINGS_STORAGE_KEY) ?? '{}')
    );
  } catch {
    return resolveAudioSettings(null);
  }
}

function storeSettings(settings: GameAudioSettings): void {
  try {
    window.localStorage.setItem(AUDIO_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Audio remains usable when browser storage is unavailable.
  }
}

function createAudio(url: string, volume: number): HTMLAudioElement {
  const audio = new Audio(url);
  audio.preload = 'auto';
  audio.volume = volume;
  return audio;
}

async function loadOptionalOgg(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const data = await response.arrayBuffer();
    const header = new Uint8Array(data, 0, Math.min(data.byteLength, 4));
    // Vite may return index.html for a missing public file: reject non-Ogg data.
    if (header.length < 4 || String.fromCharCode(...header) !== 'OggS') return null;
    return URL.createObjectURL(new Blob([data], { type: 'audio/ogg' }));
  } catch {
    return null;
  }
}

function attachOptionalAudio(
  path: string,
  onLoaded: (objectUrl: string) => void,
  isDestroyed: () => boolean
): void {
  void loadOptionalOgg(path).then((objectUrl) => {
    if (!objectUrl) return;
    if (isDestroyed()) {
      URL.revokeObjectURL(objectUrl);
      return;
    }
    onLoaded(objectUrl);
  });
}

function tryPlayAmbience(ambience: HTMLAudioElement, enabled: boolean): void {
  if (!enabled || !ambience.src || !ambience.paused) return;
  void ambience.play().catch(() => {
    // Browsers may reject autoplay until the next user gesture.
  });
}

/** The same actual forward thrust that drives the exhaust controls the audio layer. */
export function engineLoopLevel(thrust: number, volume: number): number {
  const active = Number.isFinite(thrust) ? clampVolume(thrust) : 0;
  return active > 0.01 ? clampVolume(volume) * (0.45 + active * 0.55) * 0.8 : 0;
}

/** Quiet cabin-level output, including when a previously saved RCS slider is at 100%. */
export function rcsLoopLevel(thrust: number, volume: number): number {
  const active = Number.isFinite(thrust) ? clampVolume(thrust) : 0;
  return clampVolume(volume) * Math.sqrt(active) * 0.25;
}

/** One audible cabin layer for all jets; do not stack weak, staggered valve pulses. */
export function createRcsPlaybackGate() {
  let holdUntil = -Infinity;
  let nextWeakAt = -Infinity;
  let heldIntensity = 0;
  return {
    update(intensity: number, now: number, sustained = false, microPulse = false): number {
      if (sustained || microPulse) {
        heldIntensity = 0;
        holdUntil = -Infinity;
        return intensity;
      }
      if (intensity >= 0.45 || (intensity >= 0.12 && now >= nextWeakAt)) {
        heldIntensity = intensity;
        holdUntil = now + RCS_MIN_BURST_SECONDS;
        nextWeakAt = now + RCS_WEAK_INTERVAL_SECONDS;
      }
      return now < holdUntil ? heldIntensity : 0;
    },
    reset(): void {
      holdUntil = -Infinity;
      nextWeakAt = -Infinity;
      heldIntensity = 0;
    },
  };
}

function createThrustLoop(
  url: string,
  initialVolume: number,
  level: (thrust: number, volume: number) => number,
  attackSeconds: number,
  releaseSeconds: number
) {
  const audio = createAudio('', 0);
  audio.loop = true;
  let volume = initialVolume;
  let thrust = 0;
  let unlocked = false;
  let destroyed = false;
  let frame = 0;
  let objectUrl: string | null = null;
  let pending = false;
  let lastTime = 0;

  const step = (now: number): void => {
    frame = 0;
    const target = level(thrust, volume);
    const dt = lastTime ? Math.min(0.1, (now - lastTime) / 1000) : 1 / 60;
    lastTime = now;
    const tau = target > audio.volume ? attackSeconds : releaseSeconds;
    const next = audio.volume + (target - audio.volume) * (1 - Math.exp(-dt / tau));
    audio.volume = Math.abs(next - target) < 0.001 ? target : clampVolume(next);
    if (audio.volume !== target) frame = requestAnimationFrame(step);
    else if (target === 0) audio.pause();
  };

  const update = (): void => {
    if (destroyed || !unlocked || !objectUrl) return;
    if (level(thrust, volume) > 0 && audio.paused && !pending) {
      pending = true;
      void audio
        .play()
        .catch(() => {})
        .finally(() => {
          pending = false;
          if (destroyed || (level(thrust, volume) === 0 && audio.volume === 0)) audio.pause();
        });
    }
    if (!frame) {
      lastTime = 0;
      frame = requestAnimationFrame(step);
    }
  };

  attachOptionalAudio(
    url,
    (loadedUrl) => {
      objectUrl = loadedUrl;
      audio.src = loadedUrl;
      update();
    },
    () => destroyed
  );

  return {
    unlock() {
      unlocked = true;
      update();
    },
    setVolume(next: number) {
      volume = next;
      update();
    },
    setThrust(next: number) {
      if (thrust === next) return;
      thrust = next;
      update();
    },
    destroy() {
      destroyed = true;
      if (frame) cancelAnimationFrame(frame);
      audio.pause();
      audio.removeAttribute('src');
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    },
  };
}

function releaseAudio(elements: readonly HTMLAudioElement[], objectUrl: string | null): void {
  for (const audio of elements) {
    audio.pause();
    audio.removeAttribute('src');
  }
  if (objectUrl) URL.revokeObjectURL(objectUrl);
}

export function createGameAudioService(): GameAudioService {
  let settings = loadStoredSettings();
  const ambience = createAudio('', settings.ambienceVolume);
  ambience.loop = true;
  const engine = createThrustLoop(ENGINE_URL, settings.engineVolume, engineLoopLevel, 0.12, 0.12);
  const rcs = createThrustLoop(RCS_BURST_URL, settings.rcsVolume, rcsLoopLevel, 0.025, 0.055);
  const rcsGate = createRcsPlaybackGate();
  let ambienceObjectUrl: string | null = null;
  let unlocked = false;
  let destroyed = false;

  const playAmbience = (): void => tryPlayAmbience(ambience, unlocked && !destroyed);

  attachOptionalAudio(
    AMBIENCE_URL,
    (url) => {
      ambienceObjectUrl = url;
      ambience.src = url;
      playAmbience();
    },
    () => destroyed
  );

  const unlock = (): void => {
    if (destroyed) return;
    unlocked = true;
    playAmbience();
    engine.unlock();
    rcs.unlock();
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);

  return {
    getSettings() {
      return { ...settings };
    },

    setAmbienceVolume(volume) {
      settings = { ...settings, ambienceVolume: clampVolume(volume) };
      ambience.volume = settings.ambienceVolume;
      storeSettings(settings);
    },

    setEngineVolume(volume) {
      settings = { ...settings, engineVolume: clampVolume(volume) };
      engine.setVolume(settings.engineVolume);
      storeSettings(settings);
    },

    setRcsVolume(volume) {
      settings = { ...settings, rcsVolume: clampVolume(volume) };
      rcs.setVolume(settings.rcsVolume);
      storeSettings(settings);
    },

    updatePlayerRcs(hardpoints, state, timeSeconds) {
      playAmbience();
      engine.setThrust(hardpoints.engines.length ? mainEngineThrust(state) : 0);
      const demand: ManeuverDemand = {
        turnRateRadiansPerSecond: state.turnRateRadiansPerSecond ?? 0,
        angularThrust: state.angularThrust ?? 0,
        lateralThrust: state.lateralThrust ?? 0,
        longitudinalThrust: state.longitudinalThrust ?? 0,
        ...(state.rcsOnly ? { rcsOnly: true } : {}),
      };
      const bursts = activeManeuverThrusterBursts(hardpoints, demand, timeSeconds);
      const intensity = Math.max(0, ...bursts.map((burst) => burst.intensity));
      const sustained =
        hasRotationDemand(demand) ||
        Math.abs(demand.lateralThrust) > 0.08 ||
        demand.longitudinalThrust < -0.08 ||
        (!hardpoints.engines.length && demand.longitudinalThrust > 0.08);
      rcs.setThrust(rcsGate.update(intensity, timeSeconds, sustained, demand.rcsOnly));
    },

    setEngineThrust(thrust) {
      engine.setThrust(thrust);
    },

    clearPlayerRcs() {
      engine.setThrust(0);
      rcsGate.reset();
      rcs.setThrust(0);
      playAmbience();
    },

    destroy() {
      destroyed = true;
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      engine.destroy();
      releaseAudio([ambience], ambienceObjectUrl);
      rcs.destroy();
      rcsGate.reset();
    },
  };
}
