import type { WorldPoint } from './world-types';

export interface TetherAxis {
  readonly distance: number;
  readonly normal: WorldPoint;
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
  relativeVelocity: WorldPoint,
  axis: Pick<TetherAxis, 'normal'>
): number {
  return relativeVelocity.x * axis.normal.x + relativeVelocity.y * axis.normal.y;
}
