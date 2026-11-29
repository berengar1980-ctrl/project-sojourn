export interface TetherScreenPoint {
  readonly x: number;
  readonly y: number;
}

export interface TetherLineStyle {
  readonly strokeStyle: string;
  readonly lineWidth: number;
  readonly lineDash?: readonly number[];
  readonly controlPoint?: TetherScreenPoint;
}

/** Shared screen-space path for tow and combat grapple cables. */
export function drawTetherLine(
  context: CanvasRenderingContext2D,
  start: TetherScreenPoint,
  end: TetherScreenPoint,
  style: TetherLineStyle
): void {
  context.save();
  context.strokeStyle = style.strokeStyle;
  context.lineWidth = style.lineWidth;
  context.setLineDash(style.lineDash ?? []);
  context.beginPath();
  context.moveTo(start.x, start.y);
  if (style.controlPoint) {
    context.quadraticCurveTo(style.controlPoint.x, style.controlPoint.y, end.x, end.y);
  } else {
    context.lineTo(end.x, end.y);
  }
  context.stroke();
  context.restore();
}

/** One shared metallic grapple-head silhouette for normal towing and Combat. */
export function drawGrappleHook(
  context: CanvasRenderingContext2D,
  point: TetherScreenPoint,
  angle: number,
  fillStyle: string
): void {
  context.save();
  context.translate(point.x, point.y);
  context.rotate(angle);
  context.fillStyle = fillStyle;
  context.beginPath();
  context.moveTo(11, 0);
  context.lineTo(-3, -4);
  context.lineTo(-9, -10);
  context.lineTo(-13, -7);
  context.lineTo(-7, 0);
  context.lineTo(-13, 7);
  context.lineTo(-9, 10);
  context.lineTo(-3, 4);
  context.closePath();
  context.fill();
  context.restore();
}
