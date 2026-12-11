import { rotatePoint } from './field-geometry';
import type { WorldPoint } from './world-types';
import type { ShipHardpoints } from './ship-types';

/** Canonical conversion from source-canvas pixels to world metres. */
export function shipAssetMetersPerPixel(
  source: Pick<ShipHardpoints, 'sourceWidth' | 'visibleWidthPx'>,
  nominalLengthMeters: number
): number {
  const width = source.visibleWidthPx;
  const referenceWidth =
    width !== undefined && Number.isFinite(width) && width > 0 && width <= source.sourceWidth
      ? width
      : source.sourceWidth;
  return nominalLengthMeters / referenceWidth;
}

/** Draw the complete canvas, including transparent padding, at the world scale. */
export function shipAssetCanvasLengthMeters(
  source: Pick<ShipHardpoints, 'sourceWidth' | 'visibleWidthPx'> | undefined,
  nominalLengthMeters: number
): number {
  return source
    ? source.sourceWidth * shipAssetMetersPerPixel(source, nominalLengthMeters)
    : nominalLengthMeters;
}

/** A source pixel relative to the configured rotation origin. */
export function shipAssetLocalPoint(
  source: ShipHardpoints,
  point: WorldPoint,
  nominalLengthMeters: number
): WorldPoint {
  const scale = shipAssetMetersPerPixel(source, nominalLengthMeters);
  return {
    x: (point.x - source.pivot.x) * scale,
    y: (point.y - source.pivot.y) * scale,
  };
}

export function shipAssetWorldPoint(
  source: ShipHardpoints,
  point: WorldPoint,
  nominalLengthMeters: number,
  pose: { readonly position: WorldPoint; readonly headingRadians: number }
): WorldPoint {
  const local = shipAssetLocalPoint(source, point, nominalLengthMeters);
  const offset = rotatePoint(local, pose.headingRadians);
  return { x: pose.position.x + offset.x, y: pose.position.y + offset.y };
}
