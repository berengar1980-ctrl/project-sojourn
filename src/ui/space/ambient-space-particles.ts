interface AmbientParticleView {
  readonly width: number;
  readonly height: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly timeSeconds: number;
  readonly density: number;
  readonly seed: number;
}

const layers = [
  { factor: 0.85, size: 1.1, alpha: 0.24, drift: 2 },
  { factor: 1.15, size: 1.7, alpha: 0.38, drift: 4 },
] as const;

function wrap(value: number, span: number): number {
  return ((value % span) + span) % span;
}

/** Decorative dust only: no entities, physics, or per-frame particle allocations. */
export function drawAmbientSpaceParticles(
  context: CanvasRenderingContext2D,
  view: AmbientParticleView
): void {
  if (view.width <= 0 || view.height <= 0) return;
  const spanX = view.width + 40;
  const spanY = view.height + 40;
  const count = Math.min(
    120,
    Math.max(0, Math.round((view.width * view.height * view.density) / 18000))
  );
  context.save();
  context.fillStyle = '#b7c8d1';
  for (const layer of layers) {
    for (let index = 0; index < count; index += 1) {
      const key = (view.seed + Math.imul(index + 1, 2654435761)) >>> 0;
      const x =
        wrap(
          (key / 4294967296) * spanX + view.offsetX * layer.factor + view.timeSeconds * layer.drift,
          spanX
        ) - 20;
      const y =
        wrap(
          ((Math.imul(key ^ 0x9e3779b9, 2246822519) >>> 0) / 4294967296) * spanY +
            view.offsetY * layer.factor +
            view.timeSeconds * layer.drift * 0.35,
          spanY
        ) - 20;
      context.globalAlpha = layer.alpha * (0.65 + (key % 7) * 0.05);
      context.fillRect(x, y, layer.size, layer.size);
    }
  }
  context.restore();
}
