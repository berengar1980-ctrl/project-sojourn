import type { ShipHardpoints } from './ship-types';

/** Canonical conversion from source-canvas pixels to world metres. */
export function shipAssetMetersPerPixel(
  source: Pick<ShipHardpoints, 'sourceWidth' | 'visibleWidthPx'>,
  nominalLengthMeters: number
): number {
  const width = source.visibleWidthPx;
  return nominalLengthMeters / (width !== undefined && Number.isFinite(width) && width > 0 && width <= source.sourceWidth
    ? width
    : source.sourceWidth);
}

/** Draw the complete canvas, including transparent padding, at the world scale. */
export function shipAssetCanvasLengthMeters(
  source: Pick<ShipHardpoints, 'sourceWidth' | 'visibleWidthPx'> | undefined,
  nominalLengthMeters: number
): number {
  return source ? source.sourceWidth * shipAssetMetersPerPixel(source, nominalLengthMeters) : nominalLengthMeters;
}
