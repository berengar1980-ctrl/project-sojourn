/** Selected visual-only effects from Waffenlabor 03. All dimensions are local world units.
 * No projectile positions, damage, firing cadence, or gameplay timers are modified. */
import type { ShipWeaponFamily } from '../../core/ship-types';
interface WeaponFxPoint {
  readonly x: number;
  readonly y: number;
}

type Pair = readonly [number, number];
const { sin, cos, PI, abs } = Math;
const TAU = 2 * PI;
const white = '#f5fbff';
const hot = '#ffcb91';
const field = '#8ed7ff';
const metal = '#b2b4a9';
const dark = '#081016';
const palette: Record<ShipWeaponFamily, string> = {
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
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
const points = (count: number, fn: (p: number, i: number) => Pair): Pair[] =>
  Array.from({ length: count }, (_, i) => fn(i / (count - 1), i));

function pen(ctx: CanvasRenderingContext2D, color: string) {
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

function local(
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
  u: number,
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
  const flame = he ? (u > 0.76 ? 25 : 6) : u < 0.68 ? 0 : 19;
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
      // Interferometer
      for (const sign of [-1, 1])
        P(
          points(65, (p) => [p * end, sign * sin(p * TAU * 5 + age * 24) * 3 * sin(PI * p)]),
          0.75,
          0.9 * fade,
          sign === 1 ? c : white
        );
      for (let j = 1; j < 10; j++) D(((j / 10 + u * 0.36) % 1) * end, 0, 0.9, white, 0.85 * fade);
    } else if (family === 'ion_cannon') {
      // Koronafalle
      L(0, 0, end, 0, 0.55, 0.42 * fade);
      const k = end * clamp(u * 1.7);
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
      L(0, 0, end, 0, 1, fade, white);
      const k = end * (1 - u * 0.68);
      for (let j = 0; j < 3; j++) {
        const x = k - j * end * 0.04;
        P(
          [
            [x - end * 0.02, -4.5 + j],
            [x, 0],
            [x - end * 0.02, 4.5 - j],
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
    packet(ctx, family, elapsed, clamp(progress), 0)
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

function impact_ion_laser({ P, D, fracture, u, a, c, shield }: ImpactFrame) {
  for (const q of [-1, 1]) {
    const h = 2 + 12 * u;
    P(
      points(23, (p) => [sin(p * TAU * 2 - u * 15) * 2.1, q * h * p]),
      0.8,
      a,
      c
    );
    D(0, q * h, 1.2, white, a);
  }
  if (!shield) fracture(4, a * 0.7, white);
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
