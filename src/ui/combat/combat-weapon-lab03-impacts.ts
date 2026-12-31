/** Local weapon-lab contact animations; shared by every combat view. */
import type { ShipWeaponFamily } from '../../core/ship-types';
import { isLab04Family } from './combat-weapon-lab04-primitives';
import { LAB04_IMPACT_SECONDS, drawLab04Impact } from './combat-weapon-lab04-impacts';
import {
  type WeaponFxPoint,
  TAU,
  white,
  hot,
  field,
  metal,
  palette,
  clamp,
  points,
  pen,
  local,
} from './combat-weapon-lab03-primitives';

const { sin, cos, PI } = Math;

export const LAB_IMPACT_SECONDS: Readonly<Record<ShipWeaponFamily, number>> = {
  ...LAB04_IMPACT_SECONDS,
  guided_missile: 0.55,
  ion_cannon: 0.52,
  autocannon: 0.33,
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
  const flash = (rad = 2) => {
    if (u < 0.23) D(0, 0, rad * (1 - u * 2), white, 1 - u * 3);
  };
  return { P, L, D, B, cap, surface, shard, flash, u, a, z, k, c, shield };
}
type ImpactFrame = ReturnType<typeof impactFrame>;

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
  shield: boolean,
  shipHeightPx = 48,
  angle = 0
): void {
  if (isLab04Family(family)) {
    drawLab04Impact(ctx, family, point, age, shield, shipHeightPx, angle);
    return;
  }
  const duration = LAB_IMPACT_SECONDS[family];
  if (age < 0 || age >= duration) return;
  local(ctx, point, 0, 1, () => {
    const frame = impactFrame(ctx, family, age / duration, shield);
    // The impact layer is captured at contact, including the shield-breaking shot.
    // Never draw hull fractures, hot debris or explosive hull effects on that layer.
    if (shield) {
      frame.surface(3 + frame.u * 12, 2 + frame.z * 3, frame.a * 0.8);
      frame.flash(2);
      return;
    }
    switch (family) {
      case 'guided_missile':
        impact_guided_missile(frame);
        return;
      case 'ion_cannon':
        impact_ion_cannon(frame);
        return;
      case 'autocannon':
        impact_autocannon(frame);
        return;
      case 'he_missile':
        impact_he_missile(frame);
        return;
    }
  });
}
