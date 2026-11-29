import type { WorldPoint } from './world-types';

export interface TetherAxis {
  readonly distance: number;
  readonly normal: WorldPoint;
}

/** Velocity of `to` relative to `from`. */
export function relativeVelocity(from: WorldPoint, to: WorldPoint): WorldPoint {
  return { x: to.x - from.x, y: to.y - from.y };
}

/** Relative speed without allocating a velocity vector. */
export function relativeSpeed(from: WorldPoint, to: WorldPoint): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}

/** Direction and separation from a tether's first endpoint to its second. */
export function tetherAxis(from: WorldPoint, to: WorldPoint): TetherAxis {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.max(0.001, Math.hypot(dx, dy));
  return {
    distance,
    normal: { x: dx / distance, y: dy / distance },
  };
}

/** Project a relative velocity onto the tether's radial direction. */
export function projectTetherRadialVelocity(
  relativeMotion: WorldPoint,
  axis: Pick<TetherAxis, 'normal'>
): number {
  return relativeMotion.x * axis.normal.x + relativeMotion.y * axis.normal.y;
}
