import type {
  StarMapLocationView,
  StarMapViewModel,
} from '../../features/star-map/star-map-view-model';
import type { WorldPoint } from '../../core/world-types';
import type { MapCamera } from './map-camera';
import type { BodyDrawOptions, Stellar3dRenderer } from './stellar-3d-renderer';
import type { ProceduralStationRenderer } from '../space/procedural-station-renderer';
import type { SpaceViewOrientation } from '../space/space-view-projection';
import type { StationCacheOptions } from './stellar-station-cache';
import { mapLocationVisualRadius, mapSymbolScale } from './map-visual-scale';
import { drawWormholeProjection } from './wormhole-projection';

export function stellarStarOptions(
  model: StarMapViewModel,
  camera: MapCamera,
  width: number,
  height: number,
  time: number
): BodyDrawOptions {
  const breathe = 1 + Math.sin(time * 1.25) * 0.045;
  return {
    id: model.star.id,
    viewportWidth: width,
    viewportHeight: height,
    biome: 'star',
    colorCore: model.star.colorCore,
    colorCorona: model.star.colorCorona,
    center: camera.worldToScreen(model.star.position, width, height),
    radius:
      54 *
      mapSymbolScale(camera.getRelativeZoom()) *
      breathe *
      camera.perspectiveScale(model.star.position),
    light: { x: 0, y: 0 },
    ...camera.getOrientation(),
    time,
  };
}

export function stellarPlanetOptions(
  model: StarMapViewModel,
  camera: MapCamera,
  location: StarMapLocationView,
  center: WorldPoint,
  radius: number,
  width: number,
  height: number,
  time: number
): BodyDrawOptions {
  return {
    id: location.id,
    viewportWidth: width,
    viewportHeight: height,
    biome: location.planetBiome ?? 'temperate',
    center,
    radius,
    light: {
      x: model.star.position.x - location.position.x,
      y: model.star.position.y - location.position.y,
    },
    ...camera.getOrientation(),
    time,
  };
}

export function stellarSceneBodies(
  model: StarMapViewModel,
  camera: MapCamera,
  width: number,
  height: number,
  time: number
): BodyDrawOptions[] {
  const bodies = [stellarStarOptions(model, camera, width, height, time)];
  for (const location of model.locations) {
    if (location.kind !== 'planet' && location.kind !== 'moon') continue;
    const center = camera.worldToScreen(location.position, width, height);
    const radius =
      mapLocationVisualRadius(location, camera.getRelativeZoom()) *
      camera.perspectiveScale(location.position);
    bodies.push(stellarPlanetOptions(model, camera, location, center, radius, width, height, time));
  }
  return bodies;
}

export function stellarLocationVisible(
  point: WorldPoint,
  radius: number,
  name: string,
  width: number,
  height: number
): boolean {
  // Include rings, markers, and long labels, not just the body's silhouette.
  const margin = Math.max(radius * 2.5 + 48, name.length * 8 + 48);
  return (
    point.x + margin >= 0 &&
    point.y + margin >= 0 &&
    point.x - margin <= width &&
    point.y - margin <= height
  );
}

export function drawStarMapStation(
  context: CanvasRenderingContext2D,
  stations: ProceduralStationRenderer,
  stellar: Stellar3dRenderer | null,
  options: Omit<StationCacheOptions, 'orientation'>,
  orientation: SpaceViewOrientation | undefined
): void {
  if (options.type === 'wormhole-generator') {
    drawWormholeProjection(
      context,
      options.point,
      options.radius,
      performance.now() / 1000,
      orientation
    );
  }
  if (orientation && stellar?.drawStation(context, { ...options, orientation })) return;
  stations.draw({
    ...options,
    detailLevel: 'map',
    ...(orientation ? { orientation } : {}),
  });
}
