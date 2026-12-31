/** Approved Waffenlabor 04 shots: draw from the authoritative native endpoints. */
import { WEAPON_VISUALS } from '../../core/weapon-visual-profiles';
import { clamp, local, type WeaponFxPoint } from './combat-weapon-lab03-primitives';
import {
  LAB04_COLORS,
  fxNoise,
  lab04Pen,
  type Lab04Family,
  type Lab04Pen,
} from './combat-weapon-lab04-primitives';

interface ShotFrame {
  readonly pen: Lab04Pen;
  readonly age: number;
  readonly flight: number;
  readonly distance: number;
  readonly z: number;
  readonly color: string;
}

function muzzleFlash({ pen, age, z, color }: ShotFrame) {
  const impulse = Math.max(0, 1 - age / 0.13);
  if (!impulse) return;
  pen.bloom(0, 0, 9 * z, color, impulse * 0.5);
  pen.line(-4 * z, 0, 7 * z, 0, '#faf6e9', 1.5 * z, impulse);
}

export const RAIL_WAKE_SECONDS = 0.245;

function rail({ pen, age, flight, distance, z, color }: ShotFrame) {
  if (age >= RAIL_WAKE_SECONDS) return;
  const a = Math.max(0, 1 - age / RAIL_WAKE_SECONDS) ** 1.6;
  const lead = distance * clamp(age / flight);
  if (lead <= 0) return;
  pen.line(0, 0, lead, 0, '#e8c39c', 4 * z, a * 0.15);
  pen.line(0, 0, lead, 0, '#e8c39c', Math.max(1, 1.3 * z), a * 0.68);
  if (age < flight + 0.06) {
    pen.line(
      Math.max(0, lead - 42 * z),
      0,
      lead,
      0,
      '#fff7e2',
      Math.max(1.4, 1.65 * z),
      Math.max(0.25, a)
    );
  }
  for (let i = 0; i < 4; i++) {
    const x = lead * ((i + 1) / 5);
    pen.line(
      x,
      -1.6 * z * (1 - a),
      Math.min(lead, x + 2 * z),
      1.6 * z * (1 - a),
      color,
      0.8 * z,
      a * 0.3
    );
  }
}

function pulse({ pen, age, flight, distance, z, color }: ShotFrame) {
  if (age >= flight + 0.14) return;
  const a = age <= flight ? 1 : clamp(1 - (age - flight) / 0.14);
  const head = distance * clamp(age / flight);
  pen.beam(Math.max(0, head - 32 * z), -2 * z, head, -2 * z, color, 1.7 * z, a);
  pen.beam(Math.max(0, head - 22.4 * z), 2 * z, head, 2 * z, color, 1.3 * z, a);
  pen.bloom(head, 0, 9 * z, color, a * 0.55);
  pen.dot(head, 0, 2 * z, '#fff4ee', a);
}

function repeater({ pen, age, flight, distance, z, color }: ShotFrame) {
  for (let i = 0; i < 4; i++) {
    const t = age - i * 0.047;
    if (t < 0 || t > flight + 0.075) continue;
    const x = distance * clamp(t / flight);
    const fade = clamp(1 - Math.max(0, t - flight) / 0.075);
    pen.beam(Math.max(0, x - 13 * z), 0, x, 0, color, 1.4 * z, fade);
    pen.line(Math.max(0, x - 7 * z), -2 * z, Math.max(0, x - z), 0, color, 0.9 * z, fade);
    pen.line(Math.max(0, x - 7 * z), 2 * z, Math.max(0, x - z), 0, color, 0.9 * z, fade);
  }
}

function flux({ pen, age, flight, distance, z, color }: ShotFrame) {
  if (age >= flight + 0.18) return;
  const a = clamp(1 - Math.max(0, age - flight) / 0.18);
  const head = distance * clamp(age / flight);
  for (let i = 0; i < 5; i++) {
    const t = age - i * 0.014;
    if (t < 0) continue;
    pen.ellipse(
      distance * clamp(t / flight),
      0,
      (2 + i * 0.5) * z,
      (6 + i * 1.8) * z,
      color,
      a * (1 - i * 0.12),
      1.2 * z
    );
  }
  pen.line(0, 0, head, 0, color, 0.8 * z, a * 0.3);
  pen.bloom(head, 0, 10 * z, color, a * 0.36);
}

function ionLaser({ pen, age, flight, distance, z, color }: ShotFrame) {
  const a = clamp(1 - age / 0.82);
  const length = distance * clamp(age / flight);
  if (a <= 0) return;
  pen.beam(0, 0, length, 0, color, 1.2 * z, a * 0.8);
  for (let i = 0; i < 3; i++) {
    const points: [number, number][] = [];
    for (let j = 0; j <= 20; j++) {
      const u = j / 20;
      const wobble =
        (fxNoise(j * 17 + (i + 2) * 3 + Math.floor(age * 36) * 5) - 0.5) *
        7 *
        z *
        Math.sin(u * Math.PI);
      points.push([u * length, (i - 1) * 1.6 * z + wobble]);
    }
    pen.path(points, i === 1 ? '#dcffff' : color, Math.max(0.9, 1.1 * z), a * 0.75);
  }
  pen.bloom(length, 0, 7 * z, color, a * 0.4);
}

const BEAMS = {
  railgun: rail,
  pulse_laser: pulse,
  front_repeater: repeater,
  flux_projector: flux,
  ion_laser: ionLaser,
} as const;

export function drawLab04Beam(
  ctx: CanvasRenderingContext2D,
  family: Exclude<Lab04Family, 'plasma_battery'>,
  from: WeaponFxPoint,
  to: WeaponFxPoint,
  age: number,
  scale: number
): void {
  const profile = WEAPON_VISUALS[family];
  if (age < 0 || age >= (profile.beamSeconds ?? 0) || !(scale > 0)) return;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (!(distance > 0)) return;
  // Strictly screen-space: one transform, no zoom-dependent loss of the complete trail.
  local(ctx, from, Math.atan2(dy, dx), 1, () => {
    const frame: ShotFrame = {
      pen: lab04Pen(ctx, LAB04_COLORS[family]),
      age,
      flight: profile.impactDelaySeconds,
      distance,
      z: Math.max(0.72, scale),
      color: LAB04_COLORS[family],
    };
    muzzleFlash(frame);
    BEAMS[family](frame);
  });
}

/** Plasma travels exactly with the existing projectile snapshot, with a bounded visual wake. */
export function drawLab04Plasma(
  ctx: CanvasRenderingContext2D,
  point: WeaponFxPoint,
  direction: WeaponFxPoint,
  elapsed: number,
  scale: number,
  travelledPixels?: number
): void {
  if (!(scale > 0)) return;
  const z = Math.max(0.72, scale);
  const color = LAB04_COLORS.plasma_battery;
  const travelled = Math.max(0, travelledPixels ?? 46 * z);
  const tail = Math.min(46 * z, travelled);
  const age = travelledPixels === undefined ? elapsed : travelled / (520 * scale);
  local(ctx, point, Math.atan2(direction.y, direction.x), 1, () => {
    const pen = lab04Pen(ctx, color);
    // Launch flash uses the recorded physical origin, not a second projectile.
    if (age < 0.13) {
      const impulse = clamp(1 - age / 0.13);
      pen.bloom(-travelled, 0, 9 * z, color, impulse * 0.5);
      pen.line(-travelled - 4 * z, 0, -travelled + 7 * z, 0, '#faf6e9', 1.5 * z, impulse);
    }
    for (let i = 0; i < 13; i++) {
      const q = i / 13;
      const dy = Math.sin(age * 35 + i * 1.5) * z * (2 + q * 4);
      pen.bloom(-tail * q, dy, (4.8 - 3 * q) * z, i % 3 === 0 ? '#fff5b4' : color, 0.54 * (1 - q));
    }
    pen.bloom(0, 0, 11 * z, color, 0.7);
    pen.dot(0, 0, 4.2 * z, '#ffb979', 0.95);
    pen.dot(0, 0, 2.4 * z, '#fff8df');
  });
}
