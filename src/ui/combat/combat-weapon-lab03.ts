/** Weapon-lab shots use shared world-space geometry. */
import type { ShipWeaponFamily } from '../../core/ship-types';
import { missileThrust } from '../../core/missile-flight-profile';
import {
  type WeaponFxPoint,
  TAU,
  white,
  metal,
  palette,
  clamp,
  points,
  pen,
  local,
} from './combat-weapon-lab03-primitives';
export { LAB_IMPACT_SECONDS, labImpact } from './combat-weapon-lab03-impacts';

const { sin, cos, PI, abs } = Math;
function fadenNoise(seed: number): number {
  const value = sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}
const smooth = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};

function packet_pulse_laser(
  ctx: CanvasRenderingContext2D,
  family: ShipWeaponFamily,
  t: number,
  _u: number,
  _index: number
) {
  const c = palette[family];
  const { line: L, ellipse: E } = pen(ctx, c);
  const q = cos(t * 27);
  L(-40, 0, 0, 0, 0.85, 0.82, white);
  for (let j = 0; j < 3; j++) {
    const k = -8 - j * 9;
    E(k, 0, 1.2 + abs(q) * 2, 4.4, c, 0.8 - j * 0.16, 0.85);
    L(k, -4 * q, k, 4 * q, 0.55, 0.6, white);
  }
}

function packet_front_repeater(
  ctx: CanvasRenderingContext2D,
  family: ShipWeaponFamily,
  _t: number,
  _u: number,
  index: number
) {
  const c = palette[family];
  const { line: L, dot: D } = pen(ctx, c);
  const len = [4, 18, 4, 10][index % 4]!;
  L(-len, 0, 0, 0, 1.1, 1, white);
  for (let j = 0; j < 3; j++) D(-len - 4 - j * 3, 0, 0.65, c, 0.8 - j * 0.18);
}

function packet_flux_projector(
  ctx: CanvasRenderingContext2D,
  family: ShipWeaponFamily,
  t: number,
  _u: number,
  _index: number
) {
  const c = palette[family];
  const { path: P, ellipse: E } = pen(ctx, c);
  for (const q of [-1, 1])
    P(
      points(41, (p) => [
        -46 * (1 - p),
        4.8 * sin(p * 3 * PI + t * 15 + (q === 1 ? 0 : PI)) * sin(PI * p),
      ]),
      0.95,
      0.85,
      q === 1 ? c : '#f0ffff'
    );
  E(-23, 0, 18, 1.2 + 3 * abs(sin(t * 11)), c, 0.3, 0.65);
}

function packet_plasma_battery(
  ctx: CanvasRenderingContext2D,
  family: ShipWeaponFamily,
  t: number,
  _u: number,
  _index: number
) {
  const c = palette[family];
  const { path: P, line: L, poly: B } = pen(ctx, c);
  B(
    [
      [0, 0],
      [-5, -3.3],
      [-15, -3.8],
      [-23, 0],
      [-15, 3.8],
      [-5, 3.3],
    ],
    '#632e38'
  );
  B(
    [
      [-2, 0],
      [-7, -1.9],
      [-15, -2],
      [-20, 0],
      [-15, 2],
      [-7, 1.9],
    ],
    c,
    0.95
  );
  P(
    [
      [-5, -3],
      [-9, -0.6 + sin(t * 12) * 0.5],
      [-13, -2.7],
      [-17, 1.5 + cos(t * 12) * 0.5],
      [-21, 0],
    ],
    0.7,
    0.9,
    white
  );
  L(-36, 0, -22, 0, 0.8, 0.5);
}

function packet_guided_missile(
  ctx: CanvasRenderingContext2D,
  family: ShipWeaponFamily,
  t: number,
  age: number,
  _index: number
) {
  const c = palette[family];
  const { line: L, dot: D, poly: B } = pen(ctx, c);
  const he = family === 'he_missile';
  const r = he ? 1.8 : 1.9,
    len = he ? 17 : 12;
  B(
    [
      [0, 0],
      [-4, -r],
      [-len, -r],
      [-len - 2, 0],
      [-len, r],
      [-4, r],
    ],
    he ? '#aab0a6' : '#b8c5c6'
  );
  L(-len, -r, -4, -r, 0.65, 1, '#e4f2e9');
  L(-len + 2, 0, -3, 0, 0.8, 1, '#2e3b44');
  const thrust = missileThrust(family, age);
  const flame = thrust > 0 ? (he ? 25 : 19) * (0.25 + 0.75 * thrust) : 0;
  // Distinct motor housing and nozzle remain visible before ignition.
  L(-len + 1, -r, -len + 1, r, 1, 1, '#46535b');
  L(-len - 1, -r * 0.65, -len - 1, r * 0.65, 0.8, 1, '#85949b');
  if (he) L(-len + 2, -r + 1, -len + 2, r - 1, 1, 0.9);
  else D(-5, 0, 1.05, c, 0.25 + 0.75 * abs(sin(t * 20)));
  if (flame) {
    B(
      [
        [-len, -r * 0.75],
        [-len - flame, 0],
        [-len, r * 0.75],
      ],
      c,
      0.42
    );
    L(-len - flame * 0.55, 0, -len, 0, he ? 0.75 : 1.25, 0.95, '#fff4d0');
    D(-len, 0, r * 0.55, '#fff4d0', 0.8);
  }
}

function packet_autocannon(
  ctx: CanvasRenderingContext2D,
  family: ShipWeaponFamily,
  _t: number,
  _u: number,
  _index: number
) {
  const c = palette[family];
  const { line: L, poly: B } = pen(ctx, c);
  B(
    [
      [0, 0],
      [-4, -1.3],
      [-15, -1.3],
      [-15, 1.3],
      [-4, 1.3],
    ],
    metal
  );
  for (let j = 0; j < 3; j++) L(-5 - j * 3, -1.4, -5 - j * 3, 1.4, 0.65, 0.9, c);
  L(-29, 0, -16, 0, 0.7, 0.8);
}

function packet(
  ctx: CanvasRenderingContext2D,
  family: ShipWeaponFamily,
  t: number,
  u: number,
  index: number
) {
  switch (family) {
    case 'pulse_laser':
      packet_pulse_laser(ctx, family, t, u, index);
      return;
    case 'front_repeater':
      packet_front_repeater(ctx, family, t, u, index);
      return;
    case 'flux_projector':
      packet_flux_projector(ctx, family, t, u, index);
      return;
    case 'plasma_battery':
      packet_plasma_battery(ctx, family, t, u, index);
      return;
    case 'guided_missile':
    case 'he_missile':
      packet_guided_missile(ctx, family, t, u, index);
      return;
    case 'autocannon':
      packet_autocannon(ctx, family, t, u, index);
      return;
    default:
      return;
  }
}

function drawFadenblitz(ctx: CanvasRenderingContext2D, end: number, age: number, fade: number) {
  const c = palette.ion_laser;
  const { line: L, path: P } = pen(ctx, c);
  // Fadenblitz: narrow core and fixed-size, flickering contact branches.
  L(0, 0, end, 0, 1.35, fade * 0.65, c);
  L(0, 0, end, 0, 0.55, fade, white);
  const phase = Math.floor(age * 27);
  for (let x = 7, j = 0; x < end - 2; x += 13, j++) {
    if (fadenNoise(j + phase * 37) < 0.49) continue;
    const envelope = clamp(Math.min(x, end - x) / 8);
    const y = (fadenNoise(j + phase * 91) > 0.5 ? 1 : -1) * 3.3 * envelope;
    P(
      [
        [x - 4, 0],
        [x - 1, y * 0.25],
        [x + 1, y],
        [Math.min(end, x + 4), y * 0.4],
        [Math.min(end, x + 5), 0],
      ],
      0.75,
      fade * 0.85,
      j % 3 === 0 ? white : c
    );
  }
}

/** Draw moving packets on the physical segment, with the original presentation hit delay. */
export function labBeam(
  ctx: CanvasRenderingContext2D,
  family: ShipWeaponFamily,
  from: WeaponFxPoint,
  to: WeaponFxPoint,
  age: number,
  lifetime: number,
  hitDelay: number,
  scale = 1
): void {
  if (age < 0 || age >= lifetime || !(scale > 0)) return;
  const detached = family === 'railgun' || family === 'ion_cannon';
  if (detached && age >= hitDelay) return;
  const dx = to.x - from.x,
    dy = to.y - from.y;
  const len = Math.hypot(dx, dy) / scale,
    angle = Math.atan2(dy, dx);
  if (!len) return;
  const u = clamp(age / lifetime),
    fade = 1 - smooth((u - 0.63) / 0.37);
  local(ctx, from, angle, scale, () => {
    const c = palette[family];
    const { path: P, line: L, dot: D } = pen(ctx, c);
    const reach = clamp(age / Math.max(0.001, hitDelay)),
      end = len * reach;
    if (family === 'ion_laser') {
      drawFadenblitz(ctx, end, age, fade);
    } else if (family === 'ion_cannon') {
      // Koronafalle
      // The corona is a detached, travelling discharge, not a sustained beam.
      const k = end;
      for (let j = 0; j < 14; j++) {
        const a = (j * TAU) / 14,
          an = a + 0.4,
          r = 4.5 + sin(j * 9 + age * 30) * 1.8;
        L(
          k + cos(a) * r,
          sin(a) * r,
          k + cos(an) * (r + 1.6),
          sin(an) * (r + 1.6),
          0.8,
          0.9 * fade,
          c
        );
      }
      D(k, 0, 1.4, white, fade);
    } else if (family === 'railgun') {
      // Stoßnadel
      // A compact kinetic needle moves forward and vanishes at contact.
      L(Math.max(0, end - 24), 0, end, 0, 1, fade, white);
      for (let j = 0; j < 3; j++) {
        const x = Math.max(0, end - j * 7);
        P(
          [
            [Math.max(0, x - 5), -4.5 + j],
            [x, 0],
            [Math.max(0, x - 5), 4.5 - j],
          ],
          0.75,
          (0.85 - j * 0.18) * fade,
          c
        );
      }
    } else {
      const offsets = family === 'front_repeater' ? [0, 0.025, 0.1, 0.145] : [0];
      offsets.forEach((offset, index) => {
        const travel =
          family === 'front_repeater' ? Math.min(hitDelay, lifetime - offset) : hitDelay;
        const p = (age - offset) / Math.max(0.001, travel);
        if (p < 0 || p > 1) return;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, -12, len, 24);
        ctx.clip();
        ctx.translate(len * p, 0);
        packet(ctx, family, age - offset, p, index);
        ctx.restore();
      });
    }
  });
}

/** Only the body and exhaust are drawn; simulated positions and directions remain authoritative. */
export function labProjectile(
  ctx: CanvasRenderingContext2D,
  family: ShipWeaponFamily,
  point: WeaponFxPoint,
  direction: WeaponFxPoint,
  elapsed: number,
  scale: number,
  progress: number
): void {
  if (!(scale > 0)) return;
  local(ctx, point, Math.atan2(direction.y, direction.x), scale, () =>
    packet(ctx, family, elapsed, Math.max(0, progress), 0)
  );
}

export function labAutocannonRound(
  ctx: CanvasRenderingContext2D,
  from: WeaponFxPoint,
  to: WeaponFxPoint,
  progress: number,
  index: number
): void {
  local(
    ctx,
    { x: from.x + (to.x - from.x) * progress, y: from.y + (to.y - from.y) * progress },
    Math.atan2(to.y - from.y, to.x - from.x),
    1,
    () => packet(ctx, 'autocannon', progress, progress, index)
  );
}
