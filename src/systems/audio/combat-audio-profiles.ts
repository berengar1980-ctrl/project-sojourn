import type { ShipWeaponFamily } from '../../core/ship-types';
import type { ShipMineKind } from '../../core/combat-types';

export type CombatSoundFamily = ShipWeaponFamily | ShipMineKind;
export type CombatSoundPhase = 'launch' | 'shield' | 'hull';

type Mechanism = 'ballistic' | 'energy' | 'rocket' | 'explosive';

type Profile = readonly [
  mechanism: Mechanism,
  seconds: number,
  pressureHz: number,
  pressure: number,
  crack: number,
  grit: number,
  metal: number,
  colorHz: number,
];

// Broad-spectrum industrial sound design: the low modes give mass rather than melody.
export const COMBAT_SOUND_PROFILES: Readonly<Record<CombatSoundFamily, Profile>> = {
  pulse_laser: ['energy', 0.4, 82, 0.72, 0.92, 0.74, 0.22, 3100],
  front_repeater: ['energy', 0.24, 108, 0.52, 1.1, 0.8, 0.32, 3900],
  flux_projector: ['energy', 0.76, 49, 1.25, 0.45, 1.0, 0.18, 1100],
  plasma_battery: ['energy', 0.64, 56, 1.12, 0.7, 1.2, 0.28, 1800],
  guided_missile: ['rocket', 0.95, 78, 0.92, 0.62, 1.35, 0.38, 2400],
  ion_laser: ['energy', 0.88, 91, 0.64, 0.54, 1.1, 0.12, 4700],
  ion_cannon: ['energy', 0.55, 62, 1.05, 1.12, 1.25, 0.26, 3500],
  autocannon: ['ballistic', 0.36, 96, 0.9, 1.45, 0.76, 0.92, 3900],
  railgun: ['ballistic', 0.66, 45, 1.55, 1.5, 0.94, 1.15, 5300],
  he_missile: ['rocket', 1.16, 46, 1.4, 0.92, 1.5, 0.48, 1500],
  ion: ['explosive', 0.74, 68, 0.85, 1.1, 1.25, 0.25, 3700],
  shaped_charge: ['explosive', 0.86, 43, 1.5, 1.5, 1.15, 1.15, 2800],
  hunter: ['explosive', 0.8, 57, 1.25, 1.25, 1.35, 0.75, 2200],
};

interface NoiseFrame {
  readonly low: number;
  readonly mid: number;
  readonly high: number;
  readonly turbulent: number;
}

function pole(hz: number, rate: number): number {
  return 1 - Math.exp((-2 * Math.PI * hz) / rate);
}

/** Correlated noise makes pressure, exhaust and electrical arcs non-periodic. */
function noiseGenerator(rate: number, colorHz: number, initialSeed: number) {
  let seed = initialSeed;
  let low = 0;
  let mid = 0;
  let fast = 0;
  let turbulent = 0;
  const lowPole = pole(120, rate);
  const midPole = pole(720, rate);
  const fastPole = pole(Math.min(colorHz, rate * 0.42), rate);
  const turbulencePole = pole(24, rate);
  return (): NoiseFrame => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    low += (white - low) * lowPole;
    mid += (white - mid) * midPole;
    fast += (white - fast) * fastPole;
    turbulent += (Math.abs(white) - turbulent) * turbulencePole;
    return {
      low: low * 4.5,
      mid: (mid - low) * 2.8,
      high: (fast - mid) * 2.1,
      turbulent: Math.max(0, Math.min(1, (turbulent - 0.38) * 5)),
    };
  };
}

function decay(t: number, seconds: number): number {
  return t < 0 ? 0 : Math.exp(-t / seconds);
}

function strike(t: number, duration: number): number {
  return t < 0 ? 0 : Math.min(1, t / 0.0015) * decay(t, duration);
}

/** Three inharmonic, heavily damped modes: no pitched arcade sweeps. */
function metalModes(t: number, base: number): number {
  if (t < 0) return 0;
  const angle = 2 * Math.PI * base * t;
  return (
    Math.sin(angle) * decay(t, 0.105) +
    0.46 * Math.sin(angle * 2.37) * decay(t, 0.042) +
    0.19 * Math.sin(angle * 5.13) * decay(t, 0.017)
  );
}

function pressureBody(t: number, hz: number, seconds: number, noise: NoiseFrame): number {
  const angle = 2 * Math.PI * hz * (t + 0.014 * (1 - Math.exp(-t / 0.05)));
  const body = Math.sin(angle) + 0.28 * Math.sin(angle * 1.67);
  return strike(t, seconds) * (body * 0.54 + noise.low * 0.85);
}

function launchTexture(profile: Profile, t: number, noise: NoiseFrame): number {
  const [mechanism, seconds, , , crack, grit, metal, color] = profile;
  const snap = noise.high * strike(t, 0.013) * crack * 2.2;
  const grind = noise.mid * strike(t, 0.075) * grit;
  const ring = metalModes(t - 0.024, color * 0.075) * metal * 0.34;
  if (mechanism === 'ballistic') {
    const action = strike(t - 0.066, 0.016) + 0.45 * strike(t - 0.103, 0.013);
    return snap + grind + ring + action * (noise.high + noise.mid) * metal * 0.75;
  }
  if (mechanism === 'rocket') {
    const exhaust = Math.min(1, t / 0.045) * decay(t, seconds * 0.24);
    const roar = noise.low * 0.95 + noise.mid * 0.72 + noise.high * 0.21;
    return snap * 0.65 + grind + ring + exhaust * roar * grit * (0.8 + noise.turbulent);
  }
  if (mechanism === 'explosive') {
    return snap + grind * 1.3 + ring + noise.low * strike(t, seconds * 0.17) * grit;
  }
  const arc = strike(t, seconds * 0.18) * (0.35 + noise.turbulent * 1.2);
  const discharge = noise.high * 0.8 + noise.mid * 0.8 + noise.low * 0.35;
  return snap + grind * 0.55 + discharge * arc * grit + ring;
}

function shieldTexture(profile: Profile, t: number, noise: NoiseFrame): number {
  const [, seconds, hz, , crack, grit, , color] = profile;
  const flash = strike(t, 0.018) * noise.high * crack * 1.55;
  const field = metalModes(t, hz * 2.7 + color * 0.017) * strike(t, 0.19) * 0.58;
  const arcs = strike(t - 0.008, seconds * 0.19) * (0.18 + noise.turbulent * 1.25);
  const breakup = strike(t - 0.044, 0.032) + 0.5 * strike(t - 0.092, 0.036);
  return flash + field + arcs * (noise.high + noise.mid) * grit + breakup * noise.high * 0.35;
}

function hullTexture(profile: Profile, t: number, noise: NoiseFrame): number {
  const [, seconds, hz, , crack, grit, metal, color] = profile;
  const bite = strike(t, 0.012) * (noise.high + noise.mid) * crack * 1.4;
  const crush = strike(t, seconds * 0.14) * (noise.low * 1.1 + noise.mid) * grit;
  const resonance = metalModes(t, hz * 2.25 + color * 0.023) * (0.4 + metal * 0.65);
  const fragments = strike(t - 0.037, 0.018) + 0.65 * strike(t - 0.081, 0.021);
  const debris = fragments * (noise.high * 0.75 + noise.mid) * (0.55 + metal);
  return bite + crush + resonance * Math.min(1, t / 0.002) + debris;
}

function phaseDuration(profile: Profile, phase: CombatSoundPhase): number {
  const [mechanism, seconds] = profile;
  if (phase === 'launch') return seconds;
  if (phase === 'shield') return Math.max(0.42, seconds * 0.85);
  return Math.max(0.48, seconds * (mechanism === 'rocket' ? 1.22 : 1.05));
}

function renderDrySample(
  profile: Profile,
  phase: CombatSoundPhase,
  t: number,
  noise: NoiseFrame
): number {
  const [mechanism, seconds, hz, pressure] = profile;
  const shield = phase === 'shield';
  const hull = phase === 'hull';
  const bassHz = hz * (shield ? 1.18 : hull ? 0.78 : 1);
  const bassDecay = seconds * (hull ? 0.24 : shield ? 0.15 : 0.13);
  const weight = pressure * (shield ? 0.65 : hull ? 1.22 : 1);
  const body = pressureBody(t, bassHz, bassDecay, noise) * weight;
  const texture =
    phase === 'launch'
      ? launchTexture(profile, t, noise)
      : phase === 'shield'
        ? shieldTexture(profile, t, noise)
        : hullTexture(profile, t, noise);
  const tail = mechanism === 'rocket' || hull ? noise.low * strike(t, seconds * 0.29) : 0;
  return Math.tanh((body + texture + tail * weight * 0.37) * 0.85);
}

function seedFor(family: CombatSoundFamily, phase: CombatSoundPhase): number {
  let seed = 2166136261;
  for (const char of family + ':' + phase) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return seed >>> 0;
}

function finishSample(output: Float32Array, peak: number): void {
  if (peak <= 0) return;
  const scale = 0.8 / peak;
  for (let i = 0; i < output.length; i++) output[i] = output[i]! * scale;
}

/** Original layered mono effects, with short diffuse reflections and a click-free tail. */
export function synthesizeCombatSound(
  family: CombatSoundFamily,
  phase: CombatSoundPhase,
  sampleRate: number
): Float32Array {
  const profile = COMBAT_SOUND_PROFILES[family];
  const duration = phaseDuration(profile, phase);
  const output = new Float32Array(Math.ceil(duration * sampleRate));
  const color = profile[7] * (phase === 'shield' ? 1.15 : phase === 'hull' ? 0.78 : 1);
  const nextNoise = noiseGenerator(sampleRate, color, seedFor(family, phase));
  const early = Math.max(1, Math.round(sampleRate * 0.031));
  const late = Math.max(1, Math.round(sampleRate * 0.079));
  const reflection = phase === 'hull' ? 0.21 : 0.13;
  let peak = 0;
  let reflected = 0;
  for (let i = 0; i < output.length; i++) {
    const t = i / sampleRate;
    const dry = renderDrySample(profile, phase, t, nextNoise());
    const echo = (output[i - early] ?? 0) * reflection + (output[i - late] ?? 0) * 0.09;
    reflected += (echo - reflected) * 0.22;
    const fade = Math.min(1, t / 0.002, Math.max(0, (duration - t) / 0.055));
    const value = (dry + reflected) * fade;
    output[i] = value;
    peak = Math.max(peak, Math.abs(value));
  }
  output[output.length - 1] = 0;
  finishSample(output, peak);
  return output;
}
