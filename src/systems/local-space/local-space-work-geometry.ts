import type { WorldPoint } from '../../core/world-types';
import { distance } from '../../core/field-geometry';

export const FIELD_WORK_STANDOFF = 105;
export const FIELD_WORK_CLEARANCE = 65;

/** Shared work-site geometry for mining, salvage, and future field interactions. */
export function workSurfaceDistance(radius: number, standoff: number): number {
  return Math.max(0, radius) + Math.max(0, standoff);
}

export function workPointFromDirection(
  center: WorldPoint,
  radius: number,
  standoff: number,
  direction: WorldPoint
): WorldPoint {
  const length = Math.hypot(direction.x, direction.y) || 1;
  const range = workSurfaceDistance(radius, standoff);
  return {
    x: center.x + (direction.x / length) * range,
    y: center.y + (direction.y / length) * range,
  };
}

export function withinWorkRange(
  point: WorldPoint,
  center: WorldPoint,
  radius: number,
  standoff: number,
  tolerance = 0
): boolean {
  return distance(point, center) <= workSurfaceDistance(radius, standoff) + Math.max(0, tolerance);
}
