import type { ShipWeaponFamily } from '../../core/ship-types';
import type { ShipMineKind } from '../../core/combat-types';

export type CombatSoundFamily = ShipWeaponFamily | ShipMineKind;
export type CombatSoundPhase = 'launch' | 'shield' | 'hull';

// Each family has a distinct pitch contour, texture, duration and low-frequency body.
// All waveforms are original deterministic synthesis; no downloaded samples are required.
type Profile = readonly [
  seconds: number,
  startHz: number,
  endHz: number,
  noise: number,
  modulation: number,
  bass: number,
];

export const COMBAT_SOUND_PROFILES: Readonly<Record<CombatSoundFamily, Profile>> = {
  pulse_laser: [0.24, 1350, 360, 0.12, 35, 0.12],
  front_repeater: [0.12, 720, 230, 0.35, 83, 0.25],
  flux_projector: [0.48, 260, 680, 0.28, 17, 0.52],
  plasma_battery: [0.38, 190, 75, 0.46, 11, 0.62],
  guided_missile: [0.62, 115, 370, 0.78, 19, 0.38],
  ion_laser: [0.65, 900, 1100, 0.2, 57, 0.18],
  ion_cannon: [0.31, 470, 95, 0.53, 96, 0.48],
  autocannon: [0.19, 155, 64, 0.78, 48, 0.65],
  railgun: [0.34, 1800, 88, 0.53, 22, 0.8],
  he_missile: [0.7, 85, 180, 0.88, 13, 0.72],
  ion: [0.55, 550, 130, 0.48, 74, 0.48],
  shaped_charge: [0.58, 140, 43, 0.84, 19, 0.9],
  hunter: [0.47, 210, 62, 0.75, 27, 0.72],
};

/** A short mono PCM sample, with a smooth attack and release to avoid clicks. */
export function synthesizeCombatSound(
  family: CombatSoundFamily,
  phase: CombatSoundPhase,
  sampleRate: number
): Float32Array {
  const [seconds, startHz, endHz, noise, modulation, bass] = COMBAT_SOUND_PROFILES[family];
  const shield = phase === 'shield';
  const hull = phase === 'hull';
  const duration = seconds * (shield ? 0.95 : hull ? 1.15 : 1);
  const output = new Float32Array(Math.ceil(duration * sampleRate));
  let seed = 123456789;
  let filteredNoise = 0;
  let angle = 0;
  let lowAngle = 0;
  let peak = 0;
  for (let i = 0; i < output.length; i++) {
    const t = i / sampleRate;
    const u = t / duration;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    filteredNoise += (white - filteredNoise) * (hull ? 0.22 : 0.48);
    const frequency = startHz * Math.pow(endHz / startHz, u) * (shield ? 1.45 : hull ? 0.6 : 1);
    angle += (2 * Math.PI * frequency) / sampleRate;
    lowAngle += (2 * Math.PI * (48 + 76 * (1 - u))) / sampleRate;
    const ring = Math.sin(angle + 0.7 * Math.sin(angle * 1.37));
    const flutter = 0.7 + 0.3 * Math.sin(2 * Math.PI * modulation * t);
    const texture = hull ? 0.45 * white + filteredNoise : white - 0.55 * filteredNoise;
    const envelope = Math.min(1, t / 0.004) * Math.pow(1 - u, hull ? 2.8 : 1.8);
    const body = Math.sin(lowAngle) * Math.exp(-4 * u) * (bass + (hull ? 0.4 : 0));
    const tone = shield ? ring + 0.4 * Math.sin(angle * 1.71) : ring;
    const tonalComponent = tone * (1 - noise * 0.8) * flutter;
    const noiseComponent = texture * (noise + (hull ? 0.28 : 0));
    const value = envelope * (tonalComponent + noiseComponent + body);
    output[i] = value;
    peak = Math.max(peak, Math.abs(value));
  }
  if (peak > 0) {
    for (let i = 0; i < output.length; i++) output[i] = (output[i]! / peak) * 0.8;
  }
  return output;
}
