import type { CombatImpactSnapshot } from '../../systems/combat/strategic-combat-types';
import type { Point } from './strategic-combat-renderer-types';

type Blast = NonNullable<CombatImpactSnapshot['mineBlast']>;
const TAU = Math.PI * 2;
const clamp = (v: number): number => Math.max(0, Math.min(1, v));
const ease = (v: number): number => 1 - Math.pow(1 - clamp(v), 2.6);
function random(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}
function rgba(rgb: string, a: number): string {
  return `rgba(${rgb},${clamp(a)})`;
}
function glow(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rgb: string,
  a: number,
  hot = false
): void {
  if (r < 0.1 || a <= 0) return;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(hot ? '255,255,243' : rgb, a));
  g.addColorStop(0.15, rgba(hot ? '255,228,165' : rgb, a * 0.8));
  g.addColorStop(0.42, rgba(rgb, a * 0.4));
  g.addColorStop(1, rgba(rgb, 0));
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
function ring(c: CanvasRenderingContext2D, r: number, rgb: string, a: number, w: number): void {
  if (r <= 0) return;
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.strokeStyle = rgba(rgb, a);
  c.lineWidth = w;
  c.stroke();
}
function line(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  ex: number,
  ey: number,
  color: string,
  width: number
): void {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(ex, ey);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function fragments(
  c: CanvasRenderingContext2D,
  t: number,
  r: number,
  rgb: string,
  count: number,
  seed: number,
  spread = TAU,
  direction = 0,
  travel = 1
): void {
  for (let i = 0; i < count; i++) {
    const k = seed + i * 19;
    const delay = random(k + 2) * 0.08;
    if (t < delay) continue;
    const q = clamp((t - delay) / (1 - delay));
    const a = direction + (random(k) - 0.5) * spread;
    const d = r * travel * (0.28 + random(k + 1) * 0.72) * ease(q);
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    const tail = r * 0.2 * (0.3 + random(k + 5)) * (1 - q);
    const alpha = Math.pow(1 - q, 1.35);
    const size = Math.max(0.35, r * (0.008 + random(k + 3) * 0.015));
    line(c, x - Math.cos(a) * tail, y - Math.sin(a) * tail, x, y, rgba(rgb, alpha * 0.65), size);
    c.fillStyle = rgba(q < 0.18 ? '255,246,220' : rgb, alpha);
    c.save();
    c.translate(x, y);
    c.rotate(a + q * 3);
    c.fillRect(-size, -size * 0.36, size * 2, size * 0.72);
    c.restore();
  }
}
function chain(c: CanvasRenderingContext2D, t: number, r: number, seed: number): void {
  const rgb = '74,193,255';
  const f = 1 - t;
  glow(c, 0, 0, r * 0.38, rgb, 0.72 * f, true);
  for (let i = 0; i < 13; i++) {
    const a = (i * TAU) / 13 + random(i + 50 + seed) * 0.5;
    const length = r * (0.25 + 0.75 * ease(t)) * (0.6 + random(i + seed) * 0.4);
    const k = seed + i * 24 + Math.floor(t * 28) * 17;
    c.beginPath();
    c.moveTo(0, 0);
    let bx = 0;
    let by = 0;
    for (let j = 1; j <= 7; j++) {
      const q = j / 7;
      const offset = (random(k + j) - 0.5) * length * 0.23 * Math.sin(q * Math.PI);
      const x = Math.cos(a) * length * q - Math.sin(a) * offset;
      const y = Math.sin(a) * length * q + Math.cos(a) * offset;
      c.lineTo(x, y);
      if (j === 4) {
        bx = x;
        by = y;
      }
    }
    c.strokeStyle = rgba(rgb, f * 0.25);
    c.lineWidth = Math.max(0.6, r * 0.055);
    c.stroke();
    c.strokeStyle = rgba('230,248,255', f * 0.85);
    c.lineWidth = Math.max(0.35, r * 0.012);
    c.stroke();
    const branch = a + (random(k + 41) - 0.5) * 1.8;
    line(
      c,
      bx,
      by,
      bx + Math.cos(branch) * length * 0.25,
      by + Math.sin(branch) * length * 0.25,
      rgba(rgb, f * 0.6),
      Math.max(0.3, r * 0.01)
    );
  }
  ring(c, r * ease(t), rgb, f * 0.3, Math.max(0.4, r * 0.012));
  fragments(c, t, r, rgb, 23, seed + 33);
}
function cloud(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  r: number,
  seed: number,
  alpha = 1
): void {
  const q = ease(t);
  const fade = Math.pow(1 - t, 1.3) * alpha;
  for (let i = 0; i < 14; i++) {
    const a = random(seed + i * 4) * TAU;
    const d = r * q * (0.12 + random(seed + i * 4 + 1) * 0.46);
    glow(
      c,
      x + Math.cos(a) * d,
      y + Math.sin(a) * d,
      r * (0.09 + 0.22 * q) * (0.5 + random(seed + i * 4 + 2)),
      '255,83,27',
      fade * 0.48
    );
  }
  glow(c, x, y, r * (0.13 + 0.45 * q), '255,147,44', fade * 0.8, true);
}
function shaped(c: CanvasRenderingContext2D, t: number, r: number, seed: number): void {
  const rgb = '255,141,54';
  const f = 1 - t;
  const length = r * 1.6 * ease(t * 4);
  cloud(c, 0, 0, t, r * 0.85, seed + 55);
  for (let i = 0; i < 5; i++) {
    const delay = 0.06 + i * 0.045;
    if (t < delay) continue;
    const s = (t - delay) / (1 - delay);
    const a = (i * TAU) / 5 + 0.3;
    const d = r * (0.25 + random(seed + i + 2) * 0.21);
    cloud(c, Math.cos(a) * d, Math.sin(a) * d, s, r * 0.55, seed + 110 + i * 20, 0.8);
  }
  c.save();
  c.translate(length * 0.45, 0);
  c.scale(1, (r * 0.19 * f + 0.5) / Math.max(1, length * 0.65));
  glow(c, 0, 0, Math.max(1, length * 0.65), rgb, f, true);
  c.restore();
  line(c, 0, 0, length, 0, rgba(rgb, f * 0.68), Math.max(0.5, r * 0.13 * f));
  line(c, 0, 0, length, 0, rgba('255,246,215', f), Math.max(0.5, r * 0.055 * f));
  fragments(c, t, r, rgb, 56, seed + 44, 0.34, 0, 1.5);
  fragments(c, t, r, rgb, 35, seed + 123);
}
export function drawMineDetonation(
  c: CanvasRenderingContext2D,
  point: Point,
  blast: Blast,
  age: number,
  scale: number,
  heading: number,
  seed: number
): void {
  const duration = blast.kind === 'ion' ? 0.92 : blast.kind === 'hunter' ? 1.04 : 1.08;
  const t = age / duration;
  const r = blast.radiusMeters * scale;
  if (t < 0 || t >= 1 || !(r > 0)) return;
  c.save();
  c.translate(point.x, point.y);
  c.rotate(heading);
  c.globalCompositeOperation = 'lighter';
  const rgb = blast.kind === 'ion' ? '74,193,255' : '255,105,43';
  glow(c, 0, 0, r * 0.5, rgb, Math.exp(-t * 24) * 0.9, true);
  if (blast.kind === 'ion') chain(c, t, r, seed);
  else if (blast.kind === 'shaped_charge') shaped(c, t, r, seed);
  else {
    glow(c, 0, 0, r * (0.12 + 0.29 * ease(t)), rgb, 0.9 * (1 - t), true);
    ring(c, r * ease(t), '255,183,99', 0.7 * (1 - t), Math.max(0.4, r * 0.02));
    ring(c, r * ease(t) * 0.95, rgb, 0.3 * (1 - t), Math.max(0.4, r * 0.03));
    fragments(c, t, r, rgb, 85, seed + 94);
  }
  c.restore();
}
