/** Selected visual-only effects from Waffenlabor 03. All dimensions are local world units.
 * No projectile positions, damage, firing cadence, or gameplay timers are modified. */
import type { ShipWeaponFamily } from '../../core/ship-types';
export interface WeaponFxPoint {
  readonly x: number;
  readonly y: number;
}

type Pair = readonly [number, number];
const { sin, cos, PI } = Math;
export const TAU = 2 * PI;
export const white = '#f5fbff';
export const hot = '#ffcb91';
export const field = '#8ed7ff';
export const metal = '#b2b4a9';
export const dark = '#081016';
export const palette: Record<ShipWeaponFamily, string> = {
  pulse_laser: '#ff817c',
  front_repeater: '#d24fff',
  flux_projector: '#68f2e6',
  plasma_battery: '#fa9b5b',
  guided_missile: '#8debc4',
  ion_laser: '#48eacb',
  ion_cannon: '#86e9ff',
  autocannon: '#e4aa7c',
  railgun: '#ffe5cc',
  he_missile: '#ff9660',
};
export const clamp = (n: number) => Math.max(0, Math.min(1, n));
export const points = (count: number, fn: (p: number, i: number) => Pair): Pair[] =>
  Array.from({ length: count }, (_, i) => fn(i / (count - 1), i));

export function pen(ctx: CanvasRenderingContext2D, color: string) {
  function path(ps: readonly Pair[], width = 1, alpha = 1, col = color) {
    if (alpha <= 0 || !ps.length) return;
    ctx.globalAlpha = clamp(alpha);
    ctx.strokeStyle = col;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ps.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }
  function line(x: number, y: number, x2: number, y2: number, width = 1, alpha = 1, col = color) {
    path(
      [
        [x, y],
        [x2, y2],
      ],
      width,
      alpha,
      col
    );
  }
  function dot(x: number, y: number, r: number, col = color, alpha = 1) {
    if (alpha <= 0 || r <= 0) return;
    ctx.globalAlpha = clamp(alpha);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  function poly(ps: readonly Pair[], col = color, alpha = 1) {
    if (alpha <= 0 || !ps.length) return;
    ctx.globalAlpha = clamp(alpha);
    ctx.fillStyle = col;
    ctx.beginPath();
    ps.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
  }
  function ellipse(
    x: number,
    y: number,
    rx: number,
    ry: number,
    col = color,
    alpha = 1,
    width = 1
  ) {
    if (alpha <= 0 || rx <= 0 || ry <= 0) return;
    path(
      points(33, (p) => [x + rx * cos(p * TAU), y + ry * sin(p * TAU)]),
      width,
      alpha,
      col
    );
  }
  return { path, line, dot, poly, ellipse };
}

export function local(
  ctx: CanvasRenderingContext2D,
  point: WeaponFxPoint,
  angle: number,
  scale: number,
  draw: () => void
) {
  ctx.save();
  try {
    ctx.translate(point.x, point.y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.shadowBlur = 0;
    draw();
  } finally {
    ctx.restore();
  }
}
