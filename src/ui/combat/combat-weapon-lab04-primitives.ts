/** Visual-only screen-space geometry for the six approved Waffenlabor 04 designs. */
import type { ShipWeaponFamily } from '../../core/ship-types';
import { clamp, pen, points } from './combat-weapon-lab03-primitives';

export const LAB04_COLORS = {
  pulse_laser: '#ff817c',
  front_repeater: '#d78bff',
  flux_projector: '#68f2e6',
  plasma_battery: '#fa9b5b',
  ion_laser: '#48eacb',
  railgun: '#ffe5cc',
} as const;

export type Lab04Family = keyof typeof LAB04_COLORS;

export function isLab04Family(family: ShipWeaponFamily): family is Lab04Family {
  return Object.hasOwn(LAB04_COLORS, family);
}

export function fxNoise(seed: number): number {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export type Lab04Pen = ReturnType<typeof lab04Pen>;

/** Use a single local transform; widths are now screen pixels with a small visibility floor. */
export function lab04Pen(ctx: CanvasRenderingContext2D, color: string) {
  const p = pen(ctx, color);
  const line = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    col: string,
    width = 1,
    alpha = 1
  ) => p.line(x1, y1, x2, y2, Math.max(0.4, width), alpha, col);
  const path = (ps: readonly (readonly [number, number])[], col: string, width = 1, alpha = 1) =>
    p.path(ps, Math.max(0.4, width), alpha, col);
  const dot = (x: number, y: number, radius: number, col: string, alpha = 1) =>
    p.dot(x, y, radius, col, alpha);
  const ellipse = (
    x: number,
    y: number,
    rx: number,
    ry: number,
    col: string,
    alpha = 1,
    width = 1,
    start = 0,
    end = Math.PI * 2
  ) => {
    if (rx <= 0 || ry <= 0 || alpha <= 0) return;
    path(
      points(25, (t) => {
        const angle = start + (end - start) * t;
        return [x + Math.cos(angle) * rx, y + Math.sin(angle) * ry];
      }),
      col,
      width,
      alpha
    );
  };
  const bloom = (x: number, y: number, radius: number, col: string, alpha = 1) => {
    if (radius <= 0 || alpha <= 0) return;
    ctx.globalAlpha = clamp(alpha);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, col);
    gradient.addColorStop(0.24, col);
    gradient.addColorStop(1, 'transparent');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  };
  const beam = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    col: string,
    width: number,
    alpha = 1
  ) => {
    line(x1, y1, x2, y2, col, width * 3.1, alpha * 0.1);
    line(x1, y1, x2, y2, col, width * 1.65, alpha * 0.38);
    line(x1, y1, x2, y2, '#f3f7ff', width, alpha);
  };
  return { line, path, dot, ellipse, bloom, beam };
}
