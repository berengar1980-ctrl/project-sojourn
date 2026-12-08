/** Local weapon-lab contact animations; shared by every combat view. */
import type { ShipWeaponFamily } from '../../core/ship-types';
import {
  type WeaponFxPoint,
  TAU,
  white,
  hot,
  field,
  metal,
  dark,
  palette,
  clamp,
  points,
  pen,
  local,
} from './combat-weapon-lab03-primitives';

const { sin, cos, PI } = Math;

export const LAB_IMPACT_SECONDS: Readonly<Record<ShipWeaponFamily, number>> = {
  pulse_laser: 0.46,
  front_repeater: 0.29,
  flux_projector: 0.62,
  plasma_battery: 0.72,
  guided_missile: 0.55,
  ion_laser: 0.55,
  ion_cannon: 0.52,
  autocannon: 0.33,
  railgun: 0.42,
  he_missile: 0.72,
};

/** Local contact geometry from the selected lab variants. Positive x points into the target. */
function impactFrame(
  ctx: CanvasRenderingContext2D,
  family: ShipWeaponFamily,
  u: number,
  shield: boolean
) {
  const a = (1 - u) ** 1.35,
    z = sin(PI * u),
    k = 1 - u,
    c = palette[family];
  const { path: P, line: L, dot: D, poly: B } = pen(ctx, c);
  const cap = (dx: number, h: number, dep: number, op = a, col = c) =>
    P(
      points(18, (p) => [dx - dep * sin(PI * p), (p * 2 - 1) * h]),
      0.85,
      op,
      col
    );
  const surface = (h: number, dep: number, op = a, col = field) => cap(1, h, dep, op, col);
  const shard = (dx: number, dy: number, ang: number, len: number, op = a, col = metal) => {
    const ax = cos(ang),
      ay = sin(ang);
    B(
      [
        [dx + ax * len, dy + ay * len],
        [dx - ay * 1.1, dy + ax * 1.1],
        [dx - ax * len * 0.6, dy - ay * len * 0.6],
        [dx + ay * 0.65, dy - ax * 0.65],
      ],
      col,
      op
    );
  };
  const fracture = (h: number, op = a, col = hot) =>
    P(
      [
        [0, -h],
        [1, -h * 0.6],
        [-1, -h * 0.25],
        [0.5, 0],
        [-1.3, h * 0.4],
        [0.4, h * 0.7],
        [0, h],
      ],
      0.8,
      op,
      col
    );
  const flash = (rad = 2) => {
    if (u < 0.23) D(0, 0, rad * (1 - u * 2), white, 1 - u * 3);
  };
  return { P, L, D, B, cap, surface, shard, fracture, flash, u, a, z, k, c, shield };
}
type ImpactFrame = ReturnType<typeof impactFrame>;

function impact_pulse_laser({ P, D, surface, fracture, u, a, z, c, shield }: ImpactFrame) {
  for (const q of [-1, 1]) {
    const h = 3 + u * 10;
    P(
      [
        [0, q * 1.5],
        [-3 * z, q * h],
        [shield ? 1 : -6 * u, q * (h + 2)],
      ],
      1,
      a,
      q === 1 ? c : white
    );
    D(-3 * z, q * h, 0.8, white, a);
  }
  if (shield) surface(6 + u * 9, 2, a * 0.45);
  else fracture(5, a);
}

function impact_front_repeater({ L, D, u, a, shield }: ImpactFrame) {
  for (let index = 0; index < 4; index++) {
    const yy = (index - 1.5) * 3.2,
      len = [2, 8, 2, 5][index]!;
    const p = clamp((u - index * 0.09) / 0.73),
      op = (1 - p) * a;
    if (u < index * 0.09) continue;
    L(-len * p, yy, 1, yy, 0.85, op, white);
    D(-len * p, yy, 0.9, shield ? field : hot, op);
    if (!shield) D(0, yy, 0.85, dark, op);
  }
}

function impact_flux_projector({ P, D, u, a, z, c, shield }: ImpactFrame) {
  for (const q of [-1, 1])
    P(
      points(36, (b) => {
        const theta = b * TAU;
        return [-3 * z - 5 * z * cos(theta), q * (3 + u * 7) * sin(theta) * cos(theta + u * 2)];
      }),
      0.9,
      a,
      q === 1 ? c : white
    );
  if (!shield) for (const q of [-1, 1]) D(-5 * u, q * 5 * z, 0.9, hot, a);
}

function impact_plasma_battery({ P, D, B, surface, u, a, z, shield }: ImpactFrame) {
  const h = 3 + 5 * z;
  B(
    [
      [0, -h],
      [-5 * z, -h * 0.7],
      [-8 * z, 0],
      [-4 * z, h * 0.8],
      [0, h],
    ],
    shield ? '#f4959d' : '#ac4f38',
    a * 0.8
  );
  for (const q of [-1, 1])
    P(
      [
        [0, q * 2],
        [-3 * z, q * h],
        [-6 * u, q * (h + 6 * u)],
      ],
      1.1,
      a,
      hot
    );
  if (shield) surface(h + 5, 3, a * 0.65);
  else D(0, 0, 2.3, hot, a);
}

function impact_guided_missile({ L, D, B, surface, u, a, z, shield }: ImpactFrame) {
  if (u < 0.3) L(0, -3 * z, 0, 3 * z, 1.1, a, white);
  else {
    const p = (u - 0.3) / 0.7;
    B(
      [
        [0, 0],
        [-5 - 9 * p, -2 * p],
        [-4 - 5 * p, 0],
        [-5 - 9 * p, 2 * p],
      ],
      shield ? field : hot,
      a
    );
    if (shield) surface(3 + 9 * p, 3, a * 0.7);
    else D(0, 0, 1.7, hot, a);
  }
}

function impact_ion_laser({ P, D, u, a, c, shield }: ImpactFrame) {
  for (let j = 0; j < 7; j++) {
    const s = j % 2 ? 1 : -1;
    const y = s * (2 + u * (8 + j));
    P(
      [
        [0, 0],
        [-2 - u * 4, y * 0.5],
        [shield ? -4 : -1, y],
        [-3 - u * 7, y + s * 2],
      ],
      0.75,
      a * (0.8 - j * 0.055),
      j % 2 ? c : white
    );
  }
  D(0, 0, 1.8 * (1 - u) + 0.5, white, a);
}

function impact_ion_cannon({ P, D, surface, u, a, k, c, shield }: ImpactFrame) {
  const h = 2 + 8 * (1 - u);
  P(
    points(19, (p, j) => {
      const theta = p * TAU,
        r = h * (j % 2 ? 1 : 0.65);
      return [r * 0.65 * cos(theta), r * sin(theta)];
    }),
    1,
    a,
    c
  );
  D(0, 0, 1.6 * k + 0.4, white, a);
  if (shield) surface(h + 4, 3, a * 0.55);
}

function impact_autocannon({ L, shard, flash, u, a, shield }: ImpactFrame) {
  for (let j = 0; j < 5; j++) {
    const ang = PI + (j - 2) * 0.22,
      dist = 2 + u * (8 + j * 4),
      dx = cos(ang) * dist,
      dy = sin(ang) * dist;
    if (shield) L(dx + 3, dy * 0.8, dx, dy, 0.75, a, field);
    else shard(dx, dy, ang, 1.7, a, j % 2 ? hot : metal);
  }
  flash();
}

function impact_railgun({ L, cap, shard, flash, u, a, z, shield }: ImpactFrame) {
  const h = 3 + 9 * u;
  cap(-13 * u, h, 3 * z, a, white);
  L(-2, 0, -17 * u, 0, 0.8, a, shield ? field : hot);
  if (!shield) for (const q of [-1, 1]) shard(-10 * u, q * 4 * u, PI + q * 0.2, 3, a);
  flash(2.2);
}

function impact_he_missile({ cap, shard, flash, u, shield }: ImpactFrame) {
  for (let j = 0; j < 2; j++) {
    if (u < j * 0.24) continue;
    const p = clamp((u - j * 0.24) / (0.76 - j * 0.1)),
      h = 2 + (j ? 13 : 7) * sin(PI * p * 0.7);
    cap(-p * (j ? 7 : 3), h, 3 + p * 3, 1 - p, j === 0 ? white : shield ? field : hot);
    if (!shield && j === 1)
      for (const q of [-1, 1]) shard(-9 * p, q * h * 0.6, PI + q * 0.4, 2.8, 1 - p);
  }
  flash(3.2);
}

export function labImpact(
  ctx: CanvasRenderingContext2D,
  family: ShipWeaponFamily,
  point: WeaponFxPoint,
  age: number,
  shield: boolean
): void {
  const duration = LAB_IMPACT_SECONDS[family];
  if (age < 0 || age >= duration) return;
  local(ctx, point, 0, 1, () => {
    const frame = impactFrame(ctx, family, age / duration, shield);
    // The impact layer is captured at contact, including the shield-breaking shot.
    // Never draw hull fractures, hot debris or explosive hull effects on that layer.
    if (shield) {
      if (family === 'flux_projector') {
        impact_flux_projector({ ...frame, c: field });
        return;
      }
      frame.surface(3 + frame.u * 12, 2 + frame.z * 3, frame.a * 0.8);
      frame.flash(2);
      return;
    }
    switch (family) {
      case 'pulse_laser':
        impact_pulse_laser(frame);
        return;
      case 'front_repeater':
        impact_front_repeater(frame);
        return;
      case 'flux_projector':
        impact_flux_projector(frame);
        return;
      case 'plasma_battery':
        impact_plasma_battery(frame);
        return;
      case 'guided_missile':
        impact_guided_missile(frame);
        return;
      case 'ion_laser':
        impact_ion_laser(frame);
        return;
      case 'ion_cannon':
        impact_ion_cannon(frame);
        return;
      case 'autocannon':
        impact_autocannon(frame);
        return;
      case 'railgun':
        impact_railgun(frame);
        return;
      case 'he_missile':
        impact_he_missile(frame);
        return;
    }
  });
}
