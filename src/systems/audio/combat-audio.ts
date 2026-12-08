import type { StrategicCombatSnapshot } from '../combat/strategic-combat-types';
import { WEAPON_VISUALS } from '../../core/weapon-visual-profiles';
import type { CombatSoundFamily, CombatSoundPhase } from './combat-audio-profiles';
import { createCombatRecordingBank } from './combat-recordings';

interface CombatSound {
  readonly family: CombatSoundFamily;
  readonly phase: CombatSoundPhase;
  readonly delay: number;
}

interface Cursor {
  elapsed: number;
  lastSeen: number;
  launch: number;
  impact: number;
}

function observeLaunches(
  duel: StrategicCombatSnapshot,
  cursor: Cursor,
  baseline: boolean,
  emit: (sound: CombatSound) => void
): void {
  for (const launch of duel.recentWeaponLaunches ?? []) {
    if (launch.serial <= cursor.launch) continue;
    cursor.launch = launch.serial;
    if (!baseline && duel.elapsedSeconds - launch.elapsedSeconds < 0.5) {
      emit({ family: launch.family, phase: 'launch', delay: 0 });
    }
  }
}

function observeImpacts(
  duel: StrategicCombatSnapshot,
  cursor: Cursor,
  baseline: boolean,
  emit: (sound: CombatSound) => void
): void {
  // The final impact may also be present in recentImpacts: serial deduplication
  // ensures exactly one sound per real shield/hull damage event.
  const impacts = [
    ...(duel.recentImpacts ?? []),
    ...(duel.recentMineImpacts ?? []),
    ...(duel.lastImpact ? [duel.lastImpact] : []),
  ].sort((a, b) => a.serial - b.serial);
  for (const impact of impacts) {
    if (impact.serial <= cursor.impact) continue;
    cursor.impact = impact.serial;
    const family = impact.weaponFamily ?? impact.mineKind;
    if (
      baseline ||
      !family ||
      impact.damage <= 0 ||
      (impact.layer !== 'shield' && impact.layer !== 'hull')
    ) {
      continue;
    }
    emit({
      family,
      phase: impact.layer,
      delay: impact.weaponFamily ? WEAPON_VISUALS[impact.weaponFamily].impactDelaySeconds : 0,
    });
  }
}

/** One shared cursor per duel, independent of the number of views or redraws. */
export class CombatAudioEvents {
  private readonly cursors = new Map<string, Cursor>();
  private lastCleanup = 0;

  observe(
    duels: readonly StrategicCombatSnapshot[],
    now: number,
    emit: (sound: CombatSound) => void
  ): void {
    if (now - this.lastCleanup > 5) {
      this.lastCleanup = now;
      for (const [key, cursor] of this.cursors) {
        if (now - cursor.lastSeen > 5) this.cursors.delete(key);
      }
    }
    for (const duel of duels) {
      const key = JSON.stringify([duel.attacker.id, duel.defender.id]);
      let cursor = this.cursors.get(key);
      if (!cursor || duel.elapsedSeconds < cursor.elapsed - 0.5) {
        cursor = { elapsed: -1, lastSeen: now, launch: -1, impact: -1 };
        this.cursors.set(key, cursor);
      }
      const baseline = cursor.elapsed < 0 && duel.elapsedSeconds > 0.3;
      cursor.elapsed = Math.max(cursor.elapsed, duel.elapsedSeconds);
      cursor.lastSeen = now;
      observeLaunches(duel, cursor, baseline, emit);
      observeImpacts(duel, cursor, baseline, emit);
    }
  }
}

interface CombatAudio {
  unlock(): void;
  setVolume(volume: number): void;
  destroy(): void;
  observe(duels: readonly StrategicCombatSnapshot[], intensity: number): void;
}

let activeAudio: CombatAudio | null = null;
const MAX_VOICES = 24;

/** Only the existing scene audio service owns this channel and its lifetime. */
export function observeCombatAudio(duels: readonly StrategicCombatSnapshot[], intensity = 1): void {
  activeAudio?.observe(duels, intensity);
}

export function createCombatAudio(initialVolume: number): CombatAudio {
  let volume = initialVolume;
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  const samples = new Map<string, AudioBuffer>();
  const voices = new Set<AudioBufferSourceNode>();
  const events = new CombatAudioEvents();
  let variation = 0;
  const recordings = createCombatRecordingBank();

  const play = (sound: CombatSound, intensity: number): void => {
    if (!context || !master || context.state !== 'running' || volume <= 0) return;
    if (voices.size >= MAX_VOICES) return;
    const key = sound.family + ':' + sound.phase + ':' + recordings.revision();
    let sample = samples.get(key);
    if (!sample) {
      const waveform = recordings.mix(sound.family, sound.phase, context.sampleRate);
      sample = context.createBuffer(1, waveform.length, context.sampleRate);
      sample.getChannelData(0).set(waveform);
      samples.set(key, sample);
    }
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = sample;
    // Small playback variations avoid identical repeated mechanical transients.
    variation = (variation + 1) % 11;
    source.playbackRate.value = 0.985 + variation * 0.003;
    const headroom = 1 / Math.sqrt(1 + voices.size * 0.2);
    gain.gain.value = intensity * headroom * (sound.phase === 'launch' ? 0.57 : 0.7);
    source.connect(gain);
    gain.connect(master);
    voices.add(source);
    source.onended = () => {
      voices.delete(source);
      source.disconnect();
      gain.disconnect();
    };
    source.start(context.currentTime + sound.delay);
  };

  const audio: CombatAudio = {
    unlock() {
      try {
        if (!context) {
          context = new AudioContext();
          master = context.createGain();
          master.gain.value = volume;
          const limiter = context.createDynamicsCompressor();
          limiter.threshold.value = -8;
          limiter.ratio.value = 5;
          limiter.attack.value = 0.004;
          limiter.release.value = 0.12;
          master.connect(limiter);
          limiter.connect(context.destination);
          void recordings.prepare(context).then(() => samples.clear());
        }
        if (context.state === 'suspended') void context.resume().catch(() => {});
      } catch {
        // Unsupported or blocked browser audio must not interrupt gameplay.
      }
    },
    setVolume(next) {
      volume = next;
      if (master) master.gain.value = volume;
    },
    observe(duels, intensity) {
      events.observe(duels, performance.now() / 1000, (sound) => play(sound, intensity));
    },
    destroy() {
      if (activeAudio === audio) activeAudio = null;
      for (const voice of voices) voice.stop();
      voices.clear();
      samples.clear();
      recordings.destroy();
      if (context) void context.close().catch(() => {});
      context = null;
      master = null;
    },
  };
  activeAudio = audio;
  return audio;
}
