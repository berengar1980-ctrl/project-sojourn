import { labBeam, labImpact, labAutocannonRound } from './combat-weapon-lab03';
/** Purely visual combat effects. None of these routines applies or schedules damage. */
import {
  AUTOCANNON_ROUNDS,
  AUTOCANNON_ROUND_INTERVAL,
  ION_CANNON_ARC_SECONDS,
  RAIL_LANCE_SECONDS,
  VISION_REPEATER_SECONDS,
} from '../../core/combat-visual-timings';

export interface WeaponFxPoint {
  readonly x: number;
  readonly y: number;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function noise(seed: number): number {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function blend(a: number, b: number, progress: number): number {
  return a + (b - a) * progress;
}

/** The first and final vertices remain exactly on the hardpoint/impact. */
export function ionArcVertices(
  from: WeaponFxPoint,
  to: WeaponFxPoint,
  seed: number,
  phase: number
): readonly WeaponFxPoint[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const amplitude = Math.min(12, 3 + length * 0.018);
  const offsetX = -dy / length;
  const offsetY = dx / length;
  const vertices: WeaponFxPoint[] = [{ ...from }];
  for (let index = 1; index < 14; index += 1) {
    const t = index / 14;
    const displacement =
      (noise(seed * 13 + index * 7 + phase * 31) - 0.5) * amplitude * 2 * Math.sin(Math.PI * t);
    vertices.push({
      x: blend(from.x, to.x, t) + offsetX * displacement,
      y: blend(from.y, to.y, t) + offsetY * displacement,
    });
  }
  vertices.push({ ...to });
  return vertices;
}

export function drawIonCannonArc(context: CanvasRenderingContext2D, from: WeaponFxPoint, to: WeaponFxPoint, ageSeconds: number, _seed: number, scale = 1): void {
  labBeam(context,'ion_cannon',from,to,ageSeconds,ION_CANNON_ARC_SECONDS,.075,scale);
}

/** Every spark stays within a few screen pixels of the fading lance. */
export function railLanceParticle(
  from: WeaponFxPoint,
  to: WeaponFxPoint,
  seed: number,
  ageSeconds: number
): WeaponFxPoint {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const along = 0.04 + noise(seed * 11) * 0.92;
  const phase = ageSeconds * (4.3 + noise(seed * 3) * 2.2) + seed * 2.4;
  const radius = 0.8 + noise(seed * 17) * 2.6;
  const displacement = Math.sin(phase) * radius;
  return {
    x: blend(from.x, to.x, along) - (dy / length) * displacement,
    y: blend(from.y, to.y, along) + (dx / length) * displacement,
  };
}

export function drawRailgunLance(context: CanvasRenderingContext2D, from: WeaponFxPoint, to: WeaponFxPoint, ageSeconds: number, scale = 1): void {
  labBeam(context,'railgun',from,to,ageSeconds,RAIL_LANCE_SECONDS,.045,scale);
}

/** Four phased ultraviolet flechettes for one gameplay shot, not four damage events. */
export function drawVisionFrontRepeater(context: CanvasRenderingContext2D, from: WeaponFxPoint, to: WeaponFxPoint, ageSeconds: number, scale = 1): void {
  labBeam(context,'front_repeater',from,to,ageSeconds,VISION_REPEATER_SECONDS,.045,scale);
}

/** Prismatic fracture, not the autocannon's copper sparks and shell flashes. */
export function drawVisionRepeaterImpact(context: CanvasRenderingContext2D, point: WeaponFxPoint, ageSeconds: number, _seed: number, shield: boolean): void {
  labImpact(context,'front_repeater',point,ageSeconds,shield);
}

export interface AutocannonTracer {
  readonly index: number;
  readonly progress: number;
  readonly opacity: number;
}

/** Seven distinct, staggered rounds; no extra gameplay projectiles or hits. */
export function autocannonTracers(
  ageSeconds: number,
  flightSeconds: number
): readonly AutocannonTracer[] {
  const flight = Math.max(0.12, flightSeconds);
  const result: AutocannonTracer[] = [];
  for (let index = 0; index < AUTOCANNON_ROUNDS; index += 1) {
    const progress = (ageSeconds - index * AUTOCANNON_ROUND_INTERVAL) / flight;
    if (progress < 0 || progress >= 1) continue;
    result.push({
      index,
      progress,
      opacity: Math.min(1, progress * 15, (1 - progress) * 17),
    });
  }
  return result;
}

export function drawAutocannonBurst(context: CanvasRenderingContext2D, from: WeaponFxPoint, to: WeaponFxPoint, ageSeconds: number, flightSeconds: number): void {
  for(const tracer of autocannonTracers(ageSeconds,flightSeconds)) labAutocannonRound(context,from,to,tracer.progress,tracer.index);
}
