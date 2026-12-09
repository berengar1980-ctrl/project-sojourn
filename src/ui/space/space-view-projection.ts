import type { WorldPoint } from '../../core/world-types';

export interface SpaceViewOrientation {
  readonly yaw: number;
  readonly tilt: number;
}

export interface ProjectedSpacePoint extends WorldPoint {
  readonly depth: number;
}

/** Orthographic projection shared by spatial markers and the star-map camera. */
export function projectSpaceOffset(
  x: number,
  y: number,
  z: number,
  orientation: SpaceViewOrientation
): ProjectedSpacePoint {
  const c = Math.cos(orientation.yaw);
  const s = Math.sin(orientation.yaw);
  const rotatedY = x * s + y * c;
  const tiltCos = Math.cos(orientation.tilt);
  const tiltSin = Math.sin(orientation.tilt);
  return {
    x: x * c - y * s,
    y: rotatedY * tiltCos - z * tiltSin,
    depth: rotatedY * tiltSin + z * tiltCos,
  };
}

/** Invert a projected point on the world plane (camera tilt is limited to 60 degrees). */
export function unprojectSpacePlane(
  x: number,
  y: number,
  orientation: SpaceViewOrientation
): WorldPoint {
  const c = Math.cos(orientation.yaw);
  const s = Math.sin(orientation.yaw);
  const planarY = y / Math.cos(orientation.tilt);
  return { x: x * c + planarY * s, y: -x * s + planarY * c };
}

/** Apply the ground plane's linear transform about an already projected centre. */
export function transformSpacePlane(
  context: CanvasRenderingContext2D,
  point: WorldPoint,
  orientation: SpaceViewOrientation
): void {
  const x = projectSpaceOffset(1, 0, 0, orientation);
  const y = projectSpaceOffset(0, 1, 0, orientation);
  context.transform(x.x, x.y, y.x, y.y, point.x, point.y);
}
