import type { LocalShipState } from '../../core/local-space-types';
import type { ShipHardpoints } from '../../core/ship-types';
import {
  activeManeuverThrusterBursts,
  longitudinalManeuverDemand,
  type ManeuverDemand,
} from '../ships/ship-maneuver-thrusters';

// Bundled ambience and drive loops; missing or invalid assets remain silent.
const AMBIENCE_URL = '/audio/deep-space.ogg';
const ENGINE_URL = '/audio/ion-drive.ogg';
const RCS_BURST_URL = '/audio/spacecraft-rcs-thruster-burst.ogg';

const DEFAULT_AMBIENCE_VOLUME = 0.22;
const DEFAULT_RCS_VOLUME = 0.46;
const AUDIO_SETTINGS_STORAGE_KEY = 'sojourn.audio-settings.v1';
const RCS_POOL_SIZE = 4;
const RCS_RETRIGGER_SECONDS = 0.12;

export interface GameAudioSettings {
  readonly ambienceVolume: number;
  readonly rcsVolume: number;
}

export interface GameAudioService {
  getSettings(): GameAudioSettings;
  setAmbienceVolume(volume: number): void;
  setRcsVolume(volume: number): void;
  updatePlayerRcs(
    hardpoints: ShipHardpoints,
    state: Pick<
      LocalShipState,
      'speed' | 'turnRateRadiansPerSecond' | 'angularThrust' | 'lateralThrust'
    > & { readonly longitudinalThrust?: number },
    timeSeconds: number
  ): void;
  setEngineThrust(thrust: number): void;
  clearPlayerRcs(): void;
  destroy(): void;
}

function clampVolume(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function loadStoredSettings(): GameAudioSettings {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(AUDIO_SETTINGS_STORAGE_KEY) ?? '{}') as {
      ambienceVolume?: unknown;
      rcsVolume?: unknown;
    };
    return {
      ambienceVolume:
        typeof parsed.ambienceVolume === 'number'
          ? clampVolume(parsed.ambienceVolume)
          : DEFAULT_AMBIENCE_VOLUME,
      rcsVolume:
        typeof parsed.rcsVolume === 'number' ? clampVolume(parsed.rcsVolume) : DEFAULT_RCS_VOLUME,
    };
  } catch {
    return {
      ambienceVolume: DEFAULT_AMBIENCE_VOLUME,
      rcsVolume: DEFAULT_RCS_VOLUME,
    };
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

function createEngineLoop(initialVolume: number) {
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
    const target = engineLoopLevel(thrust, volume);
    const dt = lastTime ? Math.min(0.1, (now - lastTime) / 1000) : 1 / 60;
    lastTime = now;
    const next = audio.volume + (target - audio.volume) * (1 - Math.exp(-dt / 0.12));
    audio.volume = Math.abs(next - target) < 0.001 ? target : clampVolume(next);
    if (audio.volume !== target) frame = requestAnimationFrame(step);
    else if (target === 0) audio.pause();
  };

  const update = (): void => {
    if (destroyed || !unlocked || !objectUrl) return;
    if (engineLoopLevel(thrust, volume) > 0 && audio.paused && !pending) {
      pending = true;
      void audio
        .play()
        .catch(() => {})
        .finally(() => {
          pending = false;
          if (destroyed || engineLoopLevel(thrust, volume) === 0) audio.pause();
        });
    }
    if (!frame) {
      lastTime = 0;
      frame = requestAnimationFrame(step);
    }
  };

  attachOptionalAudio(
    ENGINE_URL,
    (url) => {
      objectUrl = url;
      audio.src = url;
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

function playRcsAudio(audio: HTMLAudioElement, volume: number, intensity: number): void {
  audio.pause();
  audio.currentTime = 0;
  audio.volume = Math.min(1, volume * (0.7 + intensity * 0.3));
  void audio.play().catch(() => {
    // A future user gesture will unlock playback if the browser blocked this attempt.
  });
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
  const engine = createEngineLoop(settings.ambienceVolume);

  const rcsPool = Array.from({ length: RCS_POOL_SIZE }, () => createAudio('', settings.rcsVolume));
  let ambienceObjectUrl: string | null = null;
  let rcsObjectUrl: string | null = null;
  let rcsPoolIndex = 0;
  let activeThrusters = new Set<string>();
  let lastRcsPlaySeconds = Number.NEGATIVE_INFINITY;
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
  attachOptionalAudio(
    RCS_BURST_URL,
    (url) => {
      rcsObjectUrl = url;
      for (const audio of rcsPool) audio.src = url;
    },
    () => destroyed
  );

  const unlock = (): void => {
    if (destroyed) return;
    unlocked = true;
    playAmbience();
    engine.unlock();
  };

  const playRcsBurst = (intensity: number, timeSeconds: number): void => {
    if (!unlocked || !rcsObjectUrl || timeSeconds - lastRcsPlaySeconds < RCS_RETRIGGER_SECONDS) {
      return;
    }
    lastRcsPlaySeconds = timeSeconds;

    const audio = rcsPool[rcsPoolIndex]!;
    rcsPoolIndex = (rcsPoolIndex + 1) % rcsPool.length;
    playRcsAudio(audio, settings.rcsVolume, intensity);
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
      engine.setVolume(settings.ambienceVolume);
      storeSettings(settings);
    },

    setRcsVolume(volume) {
      settings = { ...settings, rcsVolume: clampVolume(volume) };
      for (const audio of rcsPool) audio.volume = settings.rcsVolume;
      storeSettings(settings);
    },

    updatePlayerRcs(hardpoints, state, timeSeconds) {
      playAmbience();
      engine.setThrust(hardpoints.engines.length ? (state.longitudinalThrust ?? 0) : 0);
      const demand: ManeuverDemand = {
        turnRateRadiansPerSecond: state.turnRateRadiansPerSecond,
        angularThrust: state.angularThrust,
        lateralThrust: state.lateralThrust,
        longitudinalThrust: longitudinalManeuverDemand(state.speed),
      };
      const bursts = activeManeuverThrusterBursts(hardpoints, demand, timeSeconds);
      const next = new Set(bursts.map((burst) => burst.id));
      const started = bursts.filter((burst) => !activeThrusters.has(burst.id));
      if (started.length > 0) {
        playRcsBurst(Math.max(...started.map((burst) => burst.intensity)), timeSeconds);
      }
      activeThrusters = next;
    },

    setEngineThrust(thrust) {
      engine.setThrust(thrust);
    },

    clearPlayerRcs() {
      engine.setThrust(0);
      activeThrusters = new Set();
      playAmbience();
    },

    destroy() {
      destroyed = true;
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      engine.destroy();
      releaseAudio([ambience], ambienceObjectUrl);
      releaseAudio(rcsPool, rcsObjectUrl);
      activeThrusters.clear();
    },
  };
}
