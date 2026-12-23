export type CombatSound = 'shield' | 'hull' | 'destruction';

// Excite damped hull modes with a short crack and delayed reflections.
// Generate once during audio unlock so a fleet volley only schedules buffers.
export function impactBank(ctx: AudioContext) {
  const rate = ctx.sampleRate;
  function render(kind: CombatSound) {
    const blast = kind === 'destruction',
      shield = kind === 'shield';
    const buffer = ctx.createBuffer(
      1,
      Math.round(rate * (blast ? 2.8 : shield ? 0.68 : 1.32)),
      rate
    );
    const data = buffer.getChannelData(0);
    let low = 0,
      mid = 0,
      seed = 5149;
    const modes = shield ? [91, 183, 409, 731] : blast ? [32, 53, 79, 122] : [59, 117, 287, 493];
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      low += (noise - low) * Math.min(1, 620 / rate);
      mid += (noise - mid) * Math.min(1, 6800 / rate);
      const pressure = (low * 4 + mid * 0.52) * Math.exp(-t * (blast ? 2.2 : shield ? 13 : 7));
      const crack = (noise - mid) * 0.46 * Math.exp(-t * 82);
      const tail = blast ? Math.max(0, t - 0.31) : Math.max(0, t - 0.054);
      const echo =
        tail > 0
          ? (low * 3 + mid * 0.6) *
            (1 - Math.exp(-tail * 45)) *
            Math.exp(-tail * (blast ? 2.8 : 10))
          : 0;
      let metal = 0;
      for (let j = 0; j < modes.length; j++) {
        const phase = 2 * Math.PI * modes[j]! * (t + 0.009 * (1 - Math.exp(-t * 38)));
        metal +=
          (0.28 / (1 + j)) *
          Math.sin(phase) *
          Math.exp(-t * (blast ? 3 : shield ? 12 : 6) * (1 + 0.35 * j));
      }
      data[i] =
        Math.tanh(pressure + crack + metal + echo) *
        Math.min(1, t * 1200, (data.length - i) / (0.04 * rate));
    }
    return buffer;
  }
  return { hull: render('hull'), shield: render('shield'), destruction: render('destruction') };
}
