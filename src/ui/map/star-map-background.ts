import type { StarMapViewModel } from '../../features/star-map/star-map-view-model';
import type { SpaceBackgroundRenderer } from '../space/space-background-renderer';
import type { MapCamera } from './map-camera';
import type { NavMapRenderer } from './nav-map-renderer';
import type { Stellar3dRenderer } from './stellar-3d-renderer';
import type { StarMapDisplayMode } from './star-map-display-mode';
import { mapBackgroundSeed } from './map-visual-scale';

export function drawStarMapBackground(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  model: StarMapViewModel,
  mode: StarMapDisplayMode,
  nav: NavMapRenderer,
  background: SpaceBackgroundRenderer,
  stellar: Stellar3dRenderer | null,
  width: number,
  height: number,
  timeSeconds: number
): void {
  if (mode === 'nav') {
    const origin = camera.worldToScreen(model.star.position, width, height);
    nav.drawBackground(width, height, timeSeconds, origin, camera.getRelativeZoom());
    return;
  }
  const view = {
    width,
    height,
    cameraCenter: camera.getCenter(),
    ...(mode === 'stellar-3d' ? { orientation: camera.getOrientation() } : {}),
    cameraZoom: camera.getZoom(),
    timeSeconds,
  };
  if (!stellar?.drawBackground(context, view, mapBackgroundSeed(model.worldId))) {
    background.draw(view);
  }
}
