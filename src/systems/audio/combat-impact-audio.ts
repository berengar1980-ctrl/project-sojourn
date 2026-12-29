export type CombatSound = 'shield' | 'hull' | 'destruction';

export type ImpactBank = Partial<Record<CombatSound, AudioBuffer>>;

// Generate the existing destruction effect once on audio unlock.
export function impactBank(ctx: AudioContext): ImpactBank {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.round(rate * 2.8), rate);
  const data = buffer.getChannelData(0);
  let low = 0,
    mid = 0,
    seed = 5149;
  const modes = [32, 53, 79, 122];
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    low += (noise - low) * Math.min(1, 620 / rate);
    mid += (noise - mid) * Math.min(1, 6800 / rate);
    const pressure = (low * 4 + mid * 0.52) * Math.exp(-t * 2.2);
    const crack = (noise - mid) * 0.46 * Math.exp(-t * 82);
    const tail = Math.max(0, t - 0.31);
    const echo =
      tail > 0 ? (low * 3 + mid * 0.6) * (1 - Math.exp(-tail * 45)) * Math.exp(-tail * 2.8) : 0;
    let metal = 0;
    for (let j = 0; j < modes.length; j++) {
      const phase = 2 * Math.PI * modes[j]! * (t + 0.009 * (1 - Math.exp(-t * 38)));
      metal += (0.28 / (1 + j)) * Math.sin(phase) * Math.exp(-t * 3 * (1 + 0.35 * j));
    }
    data[i] =
      Math.tanh(pressure + crack + metal + echo) *
      Math.min(1, t * 1200, (data.length - i) / (0.04 * rate));
  }
  return { destruction: buffer };
}

/** Decode the supplied samples once; never fetch or decode inside a hit callback. */
export async function loadCombatImpacts(
  ctx: AudioContext,
  bank: ImpactBank,
  loadOgg: (url: string) => Promise<ArrayBuffer | null>
): Promise<void> {
  await Promise.all(
    (['shield', 'hull'] as const).map(async (kind) => {
      try {
        const data = await loadOgg(`/audio/${kind}-impact.ogg`);
        if (data) bank[kind] = await ctx.decodeAudioData(data);
      } catch {
        // Missing or unsupported audio stays silent.
      }
    })
  );
}

/** Restrained variation keeps the recorded impact's attack and natural tail.
 * Playback speed changes pitch AND duration; a broad shelf varies timbre
 * independently so repeated hits do not sound like a pitched sequence. */
export function hullImpactVariation(random = Math.random) {
  return {
    rate: 0.82 + random() * 0.36,
    shelfDb: -5 + random() * 8,
    shelfHz: 1800 + random() * 1200,
  };
}

export function connectImpactVoice(
  ctx: AudioContext,
  source: AudioBufferSourceNode,
  envelope: GainNode,
  kind: CombatSound
): void {
  if (kind !== 'hull') {
    source.playbackRate.value = 0.89 + Math.random() * 0.18;
    source.connect(envelope);
    return;
  }
  const variation = hullImpactVariation();
  source.playbackRate.value = variation.rate;
  const tone = ctx.createBiquadFilter();
  tone.type = 'highshelf';
  tone.frequency.value = variation.shelfHz;
  tone.gain.value = variation.shelfDb;
  source.connect(tone).connect(envelope);
  source.onended = () => {
    source.disconnect();
    tone.disconnect();
    envelope.disconnect();
  };
}
