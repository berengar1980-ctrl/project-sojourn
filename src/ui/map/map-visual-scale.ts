import type { ShipHardpoints } from '../../core/ship-types';
import { shipAssetCanvasLengthMeters } from '../../core/ship-asset-scale';
import { STANDARD_MAP_MAX_ZOOM } from './map-camera';

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function closeZoomMultiplier(relativeZoom: number): number {
  return Math.max(1, relativeZoom / STANDARD_MAP_MAX_ZOOM);
}

export function mapSymbolScale(relativeZoom: number): number {
  const overview = Math.min(relativeZoom, STANDARD_MAP_MAX_ZOOM);
  return clamp(Math.pow(overview, 0.62), 0.72, 2.5) * closeZoomMultiplier(relativeZoom);
}

export function shipSymbolScale(relativeZoom: number): number {
  const overview = Math.min(relativeZoom, STANDARD_MAP_MAX_ZOOM);
  return clamp(Math.pow(overview, 0.45), 0.78, 1.95) * closeZoomMultiplier(relativeZoom);
}

/** Only a presentation depth; the original hull silhouette and scale are unchanged. */
export function mapShipHullDepth(height: number, tilt: number): number {
  return Math.min(12, height * 0.18 * Math.sin(Math.max(0, tilt)));
}

export function starMapShipWidth(nominalLengthMeters: number, relativeZoom: number): number {
  const baseWidth = clamp(nominalLengthMeters * 0.22, 18, 28);
  return baseWidth * shipSymbolScale(relativeZoom);
}

/** The map deliberately uses symbolic sizes; account for padding after symbol sizing. */
export function starMapShipCanvasWidth(
  ship: { readonly nominalLengthMeters: number; readonly hardpoints: ShipHardpoints },
  relativeZoom: number
): number {
  const length = ship.nominalLengthMeters;
  const canvasLength = shipAssetCanvasLengthMeters(ship.hardpoints, length);
  return (starMapShipWidth(length, relativeZoom) * canvasLength) / length;
}

/** Exactly the same radius for a rendered body and its ship holding ring. */
export function mapLocationVisualRadius(
  location: { readonly kind: string; readonly radius: number },
  relativeZoom: number
): number {
  const radius =
    location.kind === 'asteroid-field'
      ? 24
      : location.kind === 'station'
        ? Math.min(18, Math.max(10, location.radius * 0.72))
        : location.kind === 'wreck'
          ? 9
          : location.kind === 'moon'
            ? Math.min(12, Math.max(4, location.radius * 0.65))
            : Math.min(30, Math.max(8, location.radius * 0.55));
  return radius * mapSymbolScale(relativeZoom);
}

export function mapBackgroundSeed(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
