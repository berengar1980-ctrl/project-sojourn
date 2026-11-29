import type { ScreenPoint } from '../map/map-camera';

export interface WorkBeamStyle {
  readonly glowColor: string;
  readonly glowStrokeColor: string;
  readonly glowWidth: number;
  readonly glowBlur: number;
  readonly glowAlpha?: number;
  readonly coreColor: string;
  readonly coreWidth: number;
  readonly coreBlur: number;
  readonly coreDash?: readonly number[];
  readonly dashOffset?: number;
  readonly lineCap?: CanvasLineCap;
}

/** Shared two-layer beam painter; tool-specific colors and motion stay with the caller. */
export function drawWorkBeam(
  context: CanvasRenderingContext2D,
  start: ScreenPoint,
  end: ScreenPoint,
  style: WorkBeamStyle
): void {
  context.save();
  context.shadowColor = style.glowColor;
  context.shadowBlur = style.glowBlur;
  context.strokeStyle = style.glowStrokeColor;
  if (style.lineCap) context.lineCap = style.lineCap;
  if (style.glowAlpha !== undefined) context.globalAlpha = style.glowAlpha;
  context.lineWidth = style.glowWidth;
  context.beginPath();
  context.moveTo(start.x, start.y);
  context.lineTo(end.x, end.y);
  context.stroke();

  context.shadowBlur = style.coreBlur;
  context.strokeStyle = style.coreColor;
  context.lineWidth = style.coreWidth;
  if (style.coreDash) {
    context.setLineDash([...style.coreDash]);
    context.lineDashOffset = style.dashOffset ?? 0;
  }
  context.beginPath();
  context.moveTo(start.x, start.y);
  context.lineTo(end.x, end.y);
  context.stroke();
  context.restore();
}
