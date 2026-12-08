import {
  synthesizeCombatSound,
  type CombatSoundFamily,
  type CombatSoundPhase,
} from './combat-audio-profiles';

export const COMBAT_RECORDINGS = {
  naval: 'naval-cannon.mp3',
  tank: 'tank-cannon.mp3',
  report: 'gun-report.mp3',
  steel: 'steel-heavy.ogg',
  crack: 'steel-crack.ogg',
  debris: 'blast-debris.ogg',
  thunder: 'thunder.ogg',
} as const;

export type Recording = keyof typeof COMBAT_RECORDINGS;
type RecordedSamples = ReadonlyMap<Recording, Float32Array>;

// Playback rates, offsets, relative gains and maximum durations of the source layers.
type Layer = readonly [
  recording: Recording,
  rate: number,
  offset: number,
  gain: number,
  seconds: number,
];

type Recipe = readonly [report: Layer, body: Layer, detail: Layer];

const LAUNCHES: Readonly<Record<CombatSoundFamily, Recipe>> = {
  pulse_laser: [
    ['report', 1.28, 0, 0.72, 0.15],
    ['thunder', 1.25, 0.009, 0.42, 0.38],
    ['debris', 1.32, 0.018, 0.22, 0.25],
  ],
  front_repeater: [
    ['report', 1.45, 0, 0.85, 0.12],
    ['tank', 1.28, 0.004, 0.28, 0.17],
    ['crack', 1.2, 0.018, 0.18, 0.12],
  ],
  flux_projector: [
    ['naval', 0.85, 0, 0.8, 0.53],
    ['thunder', 0.85, 0.016, 0.75, 1.05],
    ['debris', 0.84, 0.04, 0.25, 0.65],
  ],
  plasma_battery: [
    ['tank', 0.81, 0, 0.88, 0.65],
    ['debris', 0.76, 0.017, 0.6, 0.8],
    ['thunder', 0.9, 0.04, 0.54, 1.1],
  ],
  guided_missile: [
    ['tank', 1.02, 0, 0.75, 0.43],
    ['debris', 1.1, 0.018, 0.45, 0.65],
    ['steel', 0.92, 0.065, 0.34, 0.24],
  ],
  ion_laser: [
    ['report', 1.1, 0, 0.61, 0.13],
    ['thunder', 1.15, 0.012, 0.45, 0.8],
    ['debris', 1.28, 0.022, 0.32, 0.5],
  ],
  ion_cannon: [
    ['tank', 0.93, 0, 0.92, 0.58],
    ['report', 1.16, 0.003, 0.51, 0.16],
    ['thunder', 1.03, 0.025, 0.53, 0.8],
  ],
  autocannon: [
    ['report', 0.96, 0, 1.0, 0.24],
    ['tank', 1.2, 0.009, 0.58, 0.34],
    ['steel', 1.15, 0.052, 0.35, 0.23],
  ],
  railgun: [
    ['naval', 0.9, 0, 1.0, 0.8],
    ['thunder', 0.85, 0.008, 0.7, 1.05],
    ['steel', 0.86, 0.038, 0.32, 0.32],
  ],
  he_missile: [
    ['naval', 0.88, 0, 0.84, 0.8],
    ['debris', 0.72, 0.016, 0.75, 1.0],
    ['thunder', 0.8, 0.045, 0.58, 1.25],
  ],
  ion: [
    ['tank', 0.95, 0, 0.85, 0.55],
    ['debris', 1.05, 0.025, 0.58, 0.65],
    ['thunder', 0.99, 0.03, 0.52, 0.85],
  ],
  shaped_charge: [
    ['naval', 0.73, 0, 1.0, 0.8],
    ['steel', 0.72, 0.006, 0.82, 0.5],
    ['debris', 0.79, 0.028, 0.66, 0.9],
  ],
  hunter: [
    ['tank', 0.8, 0, 0.95, 0.65],
    ['steel', 0.84, 0.006, 0.57, 0.4],
    ['debris', 0.85, 0.026, 0.65, 0.8],
  ],
};

function impactRecipe(family: CombatSoundFamily, phase: 'shield' | 'hull'): Recipe {
  const [report, body] = LAUNCHES[family];
  const rate = report[1];
  const heavy = Math.max(0.65, Math.min(1.25, rate));
  if (phase === 'shield') {
    return [
      ['tank', heavy * 1.08, 0, 0.85, 0.32],
      ['thunder', heavy, 0.008, 0.62, 0.58 / heavy],
      ['crack', heavy * 1.2, 0.009, 0.32, 0.16],
    ];
  }
  return [
    ['steel', heavy * 0.92, 0, 1, 0.36 / heavy],
    [report[0], rate * 0.96, 0.006, 0.66, Math.min(0.42, report[4])],
    ['debris', body[1] * 0.95, 0.016, 0.48, 0.6 / heavy],
  ];
}

function peakOf(samples: Float32Array): number {
  let peak = 0;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  return peak;
}

function lowPassCoefficient(hz: number, sampleRate: number): number {
  return 1 - Math.exp((-2 * Math.PI * Math.min(hz, sampleRate * 0.42)) / sampleRate);
}

/** Remove DC, subsonic handling noise and excess recording hiss without crushing attacks. */
function cleanFrequencyBand(samples: Float32Array, sampleRate: number): Float32Array {
  const result = new Float32Array(samples.length);
  const subPole = lowPassCoefficient(32, sampleRate);
  const airPole = lowPassCoefficient(10500, sampleRate);
  let sub = samples[0] ?? 0;
  let air = 0;
  for (let i = 0; i < samples.length; i++) {
    const value = samples[i]!;
    sub += (value - sub) * subPole;
    const highPassed = value - sub;
    air += (highPassed - air) * airPole;
    result[i] = air * 0.7 + highPassed * 0.3;
  }
  return result;
}

function attackStart(samples: Float32Array, peak: number, sampleRate: number): number {
  const coefficient = lowPassCoefficient(160, sampleRate);
  let envelope = 0;
  for (let i = 0; i < samples.length; i++) {
    envelope += (Math.abs(samples[i]!) - envelope) * coefficient;
    if (envelope > peak * 0.065) {
      return Math.max(0, i - Math.round(sampleRate * 0.009));
    }
  }
  return 0;
}

/** Trim low-level lead-in and gently expand the residual floor after the initial strike. */
export function cleanCombatRecording(samples: Float32Array, sampleRate: number): Float32Array {
  const filtered = cleanFrequencyBand(samples, sampleRate);
  const peak = peakOf(filtered);
  if (peak < 0.0001) return new Float32Array(0);
  const start = attackStart(filtered, peak, sampleRate);
  const result = filtered.slice(start);
  const release = lowPassCoefficient(9, sampleRate);
  const attack = lowPassCoefficient(1200, sampleRate);
  let envelope = 0;
  for (let i = 0; i < result.length; i++) {
    const value = result[i]! / peak;
    const magnitude = Math.abs(value);
    envelope += (magnitude - envelope) * (magnitude > envelope ? attack : release);
    const floorGain = Math.min(1, envelope / 0.035);
    const expand = i < sampleRate * 0.065 ? 1 : 0.12 + 0.88 * floorGain * floorGain;
    const fade = Math.min(1, i / Math.max(1, sampleRate * 0.001));
    result[i] = value * expand * fade * 0.94;
  }
  return result;
}

/** Keep the report full-band; reserve separate frequency space for body and detail. */
function createLayerFilter(role: number, sampleRate: number): (value: number) => number {
  const lowPole = lowPassCoefficient(role === 1 ? 42 : 105, sampleRate);
  const midPole = lowPassCoefficient(role === 1 ? 1150 : 430, sampleRate);
  const highPole = lowPassCoefficient(role === 2 ? 7600 : 9800, sampleRate);
  let low = 0;
  let mid = 0;
  let high = 0;
  return (value) => {
    low += (value - low) * lowPole;
    mid += (value - mid) * midPole;
    high += (value - high) * highPole;
    if (role === 1) return (mid - low) * 0.95;
    if (role === 2) return high - mid;
    // Preserve the broadband crack while lightly reducing congested low mids.
    return high - low * 0.32 - (mid - low) * 0.23 + (value - high) * 0.32;
  };
}

function addLayer(
  target: Float32Array,
  source: Float32Array,
  layer: Layer,
  sampleRate: number,
  role: number
): void {
  const [, rate, delay, gain, seconds] = layer;
  const filter = createLayerFilter(role, sampleRate);
  const layerGain = gain * (role === 0 ? 1 : role === 1 ? 0.8 : 0.66);
  const offset = Math.round(delay * sampleRate);
  const length = Math.min(Math.floor(source.length / rate), Math.round(seconds * sampleRate));
  const fade = Math.max(1, Math.min(Math.round(sampleRate * 0.045), length));
  const attack = Math.max(1, sampleRate * (role === 1 ? 0.008 : 0.0007));
  for (let i = 0; i < length && i + offset < target.length; i++) {
    const pos = i * rate;
    const index = Math.floor(pos);
    const fraction = pos - index;
    const value = source[index]! * (1 - fraction) + (source[index + 1] ?? 0) * fraction;
    const envelope = Math.min(1, i / attack, (length - i) / fade);
    target[i + offset] = target[i + offset]! + filter(value) * layerGain * envelope;
  }
}

/** Real recordings carry the attack and body. Synthesis contributes only the sci-fi texture. */
export function mixRecordedCombatSound(
  family: CombatSoundFamily,
  phase: CombatSoundPhase,
  sampleRate: number,
  samples: RecordedSamples
): Float32Array {
  const dry = synthesizeCombatSound(family, phase, sampleRate);
  const recipe = phase === 'launch' ? LAUNCHES[family] : impactRecipe(family, phase);
  const layers = recipe.filter((layer) => samples.has(layer[0]));
  if (!layers.length) return dry;
  const seconds = Math.max(dry.length / sampleRate, ...layers.map((layer) => layer[2] + layer[4]));
  const mixed = new Float32Array(Math.ceil(seconds * sampleRate));
  const textureGain = phase === 'shield' ? 0.3 : phase === 'hull' ? 0.1 : 0.19;
  // Give the physical recording the first few milliseconds instead of stacking two attacks.
  const textureAttack = Math.max(1, sampleRate * 0.014);
  for (let i = 0; i < dry.length; i++) {
    mixed[i] = dry[i]! * textureGain * Math.min(1, i / textureAttack);
  }
  for (const [role, layer] of recipe.entries()) {
    const source = samples.get(layer[0]);
    if (source) addLayer(mixed, source, layer, sampleRate, role);
  }
  const peak = peakOf(mixed);
  const scale = peak > 0 ? Math.min(1.6, 0.86 / peak) : 1;
  const tailFade = Math.max(1, Math.round(sampleRate * 0.04));
  for (let i = 0; i < mixed.length; i++) {
    const fade = Math.min(1, (mixed.length - 1 - i) / tailFade);
    mixed[i] = mixed[i]! * scale * fade;
  }
  mixed[mixed.length - 1] = 0;
  return mixed;
}

async function loadRecording(context: AudioContext, name: string): Promise<Float32Array | null> {
  try {
    const response = await fetch('/audio/combat/' + name);
    if (!response.ok) return null;
    const decoded = await context.decodeAudioData(await response.arrayBuffer());
    const mono = new Float32Array(decoded.length);
    for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
      const samples = decoded.getChannelData(channel);
      for (let i = 0; i < mono.length; i++) {
        mono[i] = mono[i]! + samples[i]! / decoded.numberOfChannels;
      }
    }
    const trimmed = cleanCombatRecording(mono, context.sampleRate);
    return trimmed.length > 0 ? trimmed : null;
  } catch {
    return null;
  }
}

export function createCombatRecordingBank() {
  const samples = new Map<Recording, Float32Array>();
  let revision = 0;
  let disposed = false;
  return {
    revision: () => revision,
    async prepare(context: AudioContext): Promise<void> {
      const entries = Object.entries(COMBAT_RECORDINGS) as [Recording, string][];
      const loaded = await Promise.all(
        entries.map(async ([key, name]) => ({ key, pcm: await loadRecording(context, name) }))
      );
      if (disposed) return;
      for (const { key, pcm } of loaded) {
        if (pcm) samples.set(key, pcm);
      }
      revision += 1;
    },
    mix(family: CombatSoundFamily, phase: CombatSoundPhase, sampleRate: number): Float32Array {
      return mixRecordedCombatSound(family, phase, sampleRate, samples);
    },
    destroy(): void {
      disposed = true;
      samples.clear();
    },
  };
}
