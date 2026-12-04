import { labBeam, labImpact } from './combat-weapon-lab03';
export interface FluxPoint {
  readonly x: number;
  readonly y: number;
}
export function drawFluxProjectorPulse(
  context: CanvasRenderingContext2D,
  from: FluxPoint,
  to: FluxPoint,
  ageSeconds: number,
  scale = 1
): void {
  labBeam(context, 'flux_projector', from, to, ageSeconds, 0.45, 0.13, scale);
}
export function drawFluxProjectorImpact(
  context: CanvasRenderingContext2D,
  point: FluxPoint,
  ageSeconds: number,
  _seed: number,
  shield: boolean
): void {
  labImpact(context, 'flux_projector', point, ageSeconds, shield);
}
