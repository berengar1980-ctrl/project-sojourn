import type { WorldPoint } from '../../core/world-types';
import {
  projectSpaceOffset,
  transformSpacePlane,
  type SpaceViewOrientation,
} from './space-view-projection';

export function drawProjectedStationSprite(
  context: CanvasRenderingContext2D,
  sprite: HTMLCanvasElement,
  point: WorldPoint,
  radius: number,
  extent: number,
  orientation: SpaceViewOrientation,
  maxLayers = 12
): void {
  const thickness = radius * 0.18;
  const drawLayer = (height: number): void => {
    const offset = projectSpaceOffset(0, 0, height, orientation);
    context.save();
    transformSpacePlane(context, { x: point.x + offset.x, y: point.y + offset.y }, orientation);
    context.drawImage(sprite, -extent / 2, -extent / 2, extent, extent);
    context.restore();
  };
  context.save();
  context.filter = 'brightness(0.48)';
  const thicknessOnScreen = thickness * Math.sin(orientation.tilt);
  const layers = Math.max(1, Math.min(maxLayers, Math.ceil(thicknessOnScreen)));
  for (let layer = 0; layer < layers; layer += 1) {
    drawLayer(thickness * (layer / layers - 0.5));
  }
  context.filter = 'none';
  drawLayer(thickness * 0.5);
  context.restore();
}
