/** Approved contact signatures; screen-space size remains visible at tactical zoom. */
import { clamp, local, type WeaponFxPoint } from './combat-weapon-lab03-primitives';
import {
  LAB04_COLORS,
  fxNoise,
  lab04Pen,
  type Lab04Family,
  type Lab04Pen,
} from './combat-weapon-lab04-primitives';

export const LAB04_IMPACT_SECONDS: Readonly<Record<Lab04Family, number>> = {
  railgun: 0.67,
  pulse_laser: 0.57,
  front_repeater: 0.42,
  flux_projector: 0.72,
  plasma_battery: 0.76,
  ion_laser: 0.65,
};

interface ImpactFrame {
  readonly pen: Lab04Pen;
  readonly age: number;
  readonly u: number;
  readonly a: number;
  readonly radius: number;
  readonly k: number;
  readonly color: string;
  readonly shield: boolean;
}

export function lab04ImpactRadius(shipHeight: number, shield: boolean): number {
  return Math.min(42, Math.max(10, shipHeight * (shield ? 0.34 : 0.53)));
}

function shock(
  pen: Lab04Pen,
  x: number,
  y: number,
  r: number,
  u: number,
  color: string,
  a: number,
  shield: boolean,
  thick = 1.5
) {
  const rr = r * (0.18 + 0.82 * u);
  if (shield) {
    pen.ellipse(x + rr * 0.2, y, rr * 0.55, rr, color, a, thick, Math.PI * 0.5, Math.PI * 1.51);
    pen.ellipse(
      x + rr * 0.15,
      y,
      rr * 0.42,
      rr * 0.72,
      '#e0fbff',
      a * 0.54,
      1,
      Math.PI * 0.48,
      Math.PI * 1.52
    );
  } else {
    pen.ellipse(x - r * 0.07, y, rr, rr * 0.65, color, a, thick, Math.PI * 0.35, Math.PI * 1.65);
  }
}

function sparks(
  pen: Lab04Pen,
  y: number,
  r: number,
  u: number,
  color: string,
  count: number,
  seed: number,
  spread: number,
  thick: number
) {
  const a = (1 - clamp(u)) ** 1.4;
  for (let i = 0; i < count; i++) {
    const angle = Math.PI + (fxNoise(seed + i * 11) - 0.5) * spread;
    const len = r * (0.22 + 0.78 * fxNoise(seed + i * 7 + 1));
    const dist = len * (0.12 + u);
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    const px = dx * dist,
      py = y + dy * dist;
    const tail = (2 + len * 0.14) * (1 - u);
    pen.line(
      px,
      py,
      px - dx * tail,
      py - dy * tail,
      i % 4 === 0 ? '#f7f5e5' : color,
      thick * (i % 3 === 0 ? 1.35 : 0.8),
      a * (0.5 + 0.5 * fxNoise(i * 8))
    );
  }
}

function rail({ pen, radius: r, u, a, color, shield, k }: ImpactFrame) {
  shock(pen, 0, 0, r, u, color, a, shield, Math.max(1.3, 1.65 * k));
  pen.line(
    -r * 0.78 * u,
    0,
    Math.min(3, r * 0.12),
    0,
    shield ? '#d5faff' : '#ffe6c1',
    Math.max(1.2, 1.8 * k),
    a
  );
  sparks(pen, 0, r * 1.35, u, shield ? '#bdeeff' : '#ffb47c', 13, 17, 1.5, 1.1);
  if (!shield) {
    pen.dot(0, 0, 2.9 * k, '#1c1716', Math.min(1, u * 2) * a);
    pen.ellipse(0, 0, 3.8 * k, 2.9 * k, '#ffb783', a * 0.9, 1.25);
  }
}

function pulse({ pen, radius: r, u, a, color, shield, k }: ImpactFrame) {
  shock(pen, 0, 0, r, u, color, a, shield);
  for (let i = 0; i < 2; i++) {
    const q = clamp((u - i * 0.18) / (0.82 - i * 0.12));
    if (q <= 0) continue;
    shock(pen, 0, 0, r * 0.76, q, shield ? '#b9efff' : '#ffc2a3', a * 0.65, shield, 1.15 * k);
  }
  if (!shield) sparks(pen, 0, r * 0.86, u, '#ff9b7d', 9, 32, 2.3, 1.1);
}

function repeater({ pen, age, radius: r, color, shield, k }: ImpactFrame) {
  for (let i = 0; i < 4; i++) {
    const q = (age - i * 0.047) / 0.26;
    if (q < 0 || q > 1) continue;
    const y = (i - 1.5) * 2.5 * k;
    pen.dot(-2 * k, y, Math.max(0.8, 2 * k * (1 - q)), shield ? '#e7fbff' : '#e6b5ff', 1 - q);
    shock(pen, 0, y, r * 0.43, q, color, (1 - q) * 0.75, shield, 1.1);
    sparks(pen, y, r * 0.45, q, color, 5, i * 11, 2, 0.8);
  }
}

function flux({ pen, radius: r, u, a, color, k }: ImpactFrame) {
  for (let i = 0; i < 3; i++) {
    const q = clamp((u - i * 0.16) / (0.9 - i * 0.1));
    if (!q) continue;
    shock(pen, 0, 0, r * (1 - i * 0.13), q, color, a * (1 - i * 0.18), true, 1.4 * k);
  }
  for (let j = 0; j < 7; j++) {
    const angle = (j / 6 - 0.5) * Math.PI;
    const len = r * (0.2 + 0.65 * u);
    const x = -Math.cos(angle) * len * 0.6;
    const y = Math.sin(angle) * len;
    pen.line(x, y, x - 3 * k, y + Math.sin(angle) * 3 * k, color, 1.1, a * 0.65);
  }
}

function plasma({ pen, radius: r, u, a, shield, k }: ImpactFrame) {
  shock(pen, 0, 0, r, u, shield ? '#a1e5ef' : '#ffc18a', a, shield, 1.7 * k);
  for (let i = 0; i < 12; i++) {
    const angle = Math.PI + (fxNoise(i + 20) - 0.5) * 2.6;
    const dist = r * (0.2 + 0.8 * u) * (0.4 + 0.6 * fxNoise(i + 2));
    pen.dot(
      Math.cos(angle) * dist,
      Math.sin(angle) * dist,
      k * (1.8 - fxNoise(i)) * (1 - u * 0.6),
      shield ? '#c5f7ff' : i % 3 === 0 ? '#fff0b0' : '#ff9361',
      a
    );
  }
  if (!shield) pen.bloom(0, 0, r * 0.54, '#ff974f', a * 0.37);
}

function ionLaser({ pen, age, radius: r, u, a, color, k }: ImpactFrame) {
  shock(pen, 0, 0, r, u, color, a, true, 1.35 * k);
  for (let j = 0; j < 6; j++) {
    const angle = Math.PI + (fxNoise(j + 11) - 0.5) * 3.2;
    const len = r * (0.26 + 0.7 * u) * (0.5 + fxNoise(j + 5) * 0.5);
    const points: [number, number][] = [[0, 0]];
    for (let i = 1; i <= 5; i++) {
      const q = i / 5;
      const wiggle = (fxNoise(j * 13 + i + Math.floor(age * 24)) - 0.5) * 5 * k;
      points.push([
        Math.cos(angle) * len * q + Math.sin(angle) * wiggle,
        Math.sin(angle) * len * q + Math.cos(angle) * wiggle,
      ]);
    }
    pen.path(points, j % 3 === 0 ? '#e3ffff' : color, Math.max(0.9, k), a * 0.83);
  }
}

const IMPACTS: Record<Lab04Family, (frame: ImpactFrame) => void> = {
  railgun: rail,
  pulse_laser: pulse,
  front_repeater: repeater,
  flux_projector: flux,
  plasma_battery: plasma,
  ion_laser: ionLaser,
};

export function drawLab04Impact(
  ctx: CanvasRenderingContext2D,
  family: Lab04Family,
  point: WeaponFxPoint,
  age: number,
  shield: boolean,
  shipHeight: number,
  angle = 0
): void {
  const duration = LAB04_IMPACT_SECONDS[family];
  if (age < 0 || age >= duration || !(shipHeight > 0)) return;
  const u = age / duration;
  const radius = lab04ImpactRadius(shipHeight, shield);
  const k = Math.min(1.8, Math.max(0.65, radius / 18));
  const color =
    shield && family !== 'flux_projector' && family !== 'ion_laser'
      ? '#92dce9'
      : LAB04_COLORS[family];
  local(ctx, point, angle, 1, () => {
    const pen = lab04Pen(ctx, color);
    const flash = clamp(1 - age / 0.12);
    if (flash > 0) {
      pen.bloom(0, 0, radius * 0.54, color, flash * 0.68);
      pen.dot(0, 0, Math.max(1.6, 2.6 * k) * flash, '#f6fbf7', flash);
    }
    IMPACTS[family]({ pen, age, u, a: (1 - u) ** 1.35, radius, k, color, shield });
  });
}
