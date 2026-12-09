import type { WorldPoint } from '../../core/world-types';
import {
  projectSpaceOffset,
  unprojectSpacePlane,
  type SpaceViewOrientation,
} from '../space/space-view-projection';

const NEAR = 0.4;
const FAR = 3;

/** Bounded pinhole projection. The near/far extensions are continuous and invertible. */
export function stellarPerspectiveFactor(depth: number, distance: number): number {
  return 1 / Math.max(NEAR, Math.min(FAR, 1 - depth / distance));
}

export function projectStellarPlane(
  x: number,
  y: number,
  orientation: SpaceViewOrientation,
  distance: number
): WorldPoint {
  const offset = projectSpaceOffset(x, y, 0, orientation);
  const factor = stellarPerspectiveFactor(offset.depth, distance);
  return { x: offset.x * factor, y: offset.y * factor };
}

export function unprojectStellarPlane(
  x: number,
  y: number,
  orientation: SpaceViewOrientation,
  distance: number
): WorldPoint {
  const slope = Math.tan(orientation.tilt) / distance;
  const denominator = Math.max(1 / FAR, Math.min(1 / NEAR, 1 + y * slope));
  return unprojectSpacePlane(x / denominator, y / denominator, orientation);
}
