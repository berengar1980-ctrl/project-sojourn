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
  pen,
  local,
} from './combat-weapon-lab03-primitives';
import { isLab04Family } from './combat-weapon-lab04-primitives';
import { drawLab04Beam, drawLab04Plasma } from './combat-weapon-lab04-shots';
export { LAB_IMPACT_SECONDS, labImpact } from './combat-weapon-lab03-impacts';

const { sin, cos, abs } = Math;
const smooth = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};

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
  if (isLab04Family(family) && family !== 'plasma_battery') {
    drawLab04Beam(ctx, family, from, to, age, scale);
    return;
  }
  // The unselected ion cannon retains its original detached corona.
  if (family !== 'ion_cannon' || age >= hitDelay) return;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) / scale;
  if (!len) return;
  const u = clamp(age / lifetime);
  const fade = 1 - smooth((u - 0.63) / 0.37);
  local(ctx, from, Math.atan2(dy, dx), scale, () => {
    const c = palette[family];
    const { line: L, dot: D } = pen(ctx, c);
    const k = len * clamp(age / Math.max(0.001, hitDelay));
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
  progress: number,
  travelledPixels?: number
): void {
  if (!(scale > 0)) return;
  if (family === 'plasma_battery') {
    drawLab04Plasma(ctx, point, direction, elapsed, scale, travelledPixels);
    return;
  }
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
