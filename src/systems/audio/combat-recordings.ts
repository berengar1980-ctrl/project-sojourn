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
    ['tank', 1.12, 0.012, 0.48, 0.38],
    ['thunder', 1.4, 0.03, 0.27, 0.55],
  ],
  front_repeater: [
    ['report', 1.45, 0, 0.85, 0.12],
    ['tank', 1.42, 0.006, 0.42, 0.21],
    ['crack', 1.2, 0.025, 0.24, 0.14],
  ],
  flux_projector: [
    ['naval', 0.7, 0, 0.72, 0.75],
    ['thunder', 0.72, 0.025, 0.8, 1.35],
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
    ['naval', 0.77, 0, 1.0, 1.05],
    ['report', 0.84, 0.002, 0.75, 0.26],
    ['steel', 0.69, 0.065, 0.38, 0.48],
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
      ['tank', heavy * 1.13, 0, 0.85, 0.45],
      ['thunder', heavy, 0.012, 0.48, 0.72 / heavy],
      ['crack', heavy * 1.38, 0.003, 0.25, 0.15],
    ];
  }
  return [
    ['steel', heavy * 0.78, 0, 0.9, 0.45 / heavy],
    [report[0], rate * 0.91, 0.002, 0.8, report[4] * 1.2],
    ['debris', body[1] * 0.85, 0.022, 0.64, 0.8 / heavy],
  ];
}

function peakOf(samples: Float32Array): number {
  let peak = 0;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  return peak;
}

function trimRecording(samples: Float32Array, sampleRate: number): Float32Array {
  const peak = peakOf(samples);
  if (peak < 0.0001) return new Float32Array(0);
  const first = samples.findIndex((value) => Math.abs(value) > peak * 0.025);
  const start = Math.max(0, first - Math.round(sampleRate * 0.004));
  const result = samples.slice(start);
  for (let i = 0; i < result.length; i++) result[i] = result[i]! / peak;
  return result;
}

function addLayer(
  target: Float32Array,
  source: Float32Array,
  layer: Layer,
  sampleRate: number
): void {
  const [, rate, delay, gain, seconds] = layer;
  const offset = Math.round(delay * sampleRate);
  const length = Math.min(Math.floor(source.length / rate), Math.round(seconds * sampleRate));
  const fade = Math.max(1, Math.min(Math.round(sampleRate * 0.035), length));
  for (let i = 0; i < length && i + offset < target.length; i++) {
    const pos = i * rate;
    const index = Math.floor(pos);
    const fraction = pos - index;
    const value = source[index]! * (1 - fraction) + (source[index + 1] ?? 0) * fraction;
    const envelope = Math.min(1, i / Math.max(1, sampleRate * 0.0007), (length - i) / fade);
    target[i + offset] = target[i + offset]! + value * gain * envelope;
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
  const textureGain = phase === 'shield' ? 0.43 : phase === 'hull' ? 0.19 : 0.3;
  for (let i = 0; i < dry.length; i++) mixed[i] = dry[i]! * textureGain;
  for (const layer of layers) addLayer(mixed, samples.get(layer[0])!, layer, sampleRate);
  const peak = peakOf(mixed);
  const scale = peak > 0 ? 0.88 / peak : 1;
  for (let i = 0; i < mixed.length; i++) mixed[i] = mixed[i]! * scale;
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
    const trimmed = trimRecording(mono, context.sampleRate);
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
