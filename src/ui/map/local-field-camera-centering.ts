import type { WorldPoint } from '../../core/world-types';
import type { MapCamera } from './map-camera';

/** Fit a local operation field, then place the player's ship at viewport center. */
export function centerLocalFieldCamera(
  camera: MapCamera,
  ship: WorldPoint,
  width: number,
  height: number
): void {
  camera.fit(width, height);
  const point = camera.worldToScreen(ship, width, height);
  camera.pan(width / 2 - point.x, height / 2 - point.y);
}
