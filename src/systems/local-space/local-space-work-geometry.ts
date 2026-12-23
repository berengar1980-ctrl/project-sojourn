import type { PhysicalShipState } from '../../core/physical-ship-state';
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

export const MINING_STANDOFF = 120;

export function stoppedAtPoint(ship: PhysicalShipState, point: WorldPoint): boolean {
  return distance(ship.position, point) <= 0.5 && relativeWorkSpeed(ship) <= 0.1;
}

export function relativeWorkSpeed(ship: PhysicalShipState, drift?: WorldPoint): number {
  return Math.hypot(ship.velocity.x - (drift?.x ?? 0), ship.velocity.y - (drift?.y ?? 0));
}

/** Lead only the destination. Obstacles retain their real positions and velocities. */
export function leadWorkPoint(
  ship: PhysicalShipState,
  point: WorldPoint,
  velocity: WorldPoint,
  speed: number,
  field: { width: number; height: number }
): WorldPoint {
  const seconds = Math.min(2, distance(ship.position, point) / Math.max(1, speed));
  return {
    x: Math.max(0, Math.min(field.width, point.x + seconds * velocity.x)),
    y: Math.max(0, Math.min(field.height, point.y + seconds * velocity.y)),
  };
}
