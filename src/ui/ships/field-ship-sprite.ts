import {
  applyDetailBodyLighting,
  detailLightingActive,
  detailHeadlightReflections,
  drawDetailHullLamps,
} from '../space/detail-space-lighting';
import { thrusterHullReflections } from './ship-hull-reflection';
import { shipAssetCanvasLengthMeters } from '../../core/ship-asset-scale';
import type { ShipHardpoints } from '../../core/ship-types';
import { spriteDrawOffset, type ShipScreenGeometry } from './ship-hardpoint-projector';
import type { ShipLightingRenderer } from './ship-lighting-renderer';
import type { MapCamera, ScreenPoint } from '../map/map-camera';

export const FIELD_SHIP_FALLBACK_COLOR = '#a4b2ba';

export interface FieldShipGeometrySource {
  readonly position: { readonly x: number; readonly y: number };
  readonly nominalLengthMeters: number;
  readonly spriteAspectRatio: number;
  readonly hardpoints?: ShipHardpoints;
  readonly headingRadians: number;
}

/** Build the shared screen-space hull geometry after a scene projects its position and scale. */
export function createShipScreenGeometry(
  center: ScreenPoint,
  width: number,
  headingRadians: number,
  fallbackAspectRatio: number,
  image: HTMLImageElement | null,
  minimumAspectRatio = 0
): ShipScreenGeometry {
  const imageAspectRatio =
    image?.complete && image.naturalHeight > 0 ? image.naturalWidth / image.naturalHeight : null;
  const aspectRatio = Math.max(minimumAspectRatio, imageAspectRatio ?? fallbackAspectRatio);
  return {
    center,
    width,
    height: width / Math.max(Number.EPSILON, aspectRatio),
    angle: headingRadians,
  };
}

export function projectFieldShipGeometry(
  camera: Pick<MapCamera, 'worldToScreen' | 'scale'>,
  ship: FieldShipGeometrySource,
  image: HTMLImageElement | null,
  width: number,
  height: number
): ShipScreenGeometry {
  const center = camera.worldToScreen(ship.position, width, height);
  const shipWidth = camera.scale(
    shipAssetCanvasLengthMeters(ship.hardpoints, ship.nominalLengthMeters)
  );
  return createShipScreenGeometry(
    center,
    shipWidth,
    ship.headingRadians,
    ship.spriteAspectRatio,
    image
  );
}

/** Conservative viewport test for hulls, shields, lights and short work effects. */
export function fieldShipInView(
  camera: Pick<MapCamera, 'worldToScreen' | 'scale'>,
  ship: FieldShipGeometrySource,
  width: number,
  height: number
): boolean {
  const geometry = projectFieldShipGeometry(camera, ship, null, width, height);
  const padding = Math.max(256, Math.hypot(geometry.width, geometry.height) * 2);
  const { x, y } = geometry.center;
  return x >= -padding && y >= -padding && x <= width + padding && y <= height + padding;
}

export function drawFieldShipSprite(
  ctx: CanvasRenderingContext2D,
  lighting: ShipLightingRenderer,
  image: HTMLImageElement | null,
  hardpoints: Parameters<typeof spriteDrawOffset>[0] | undefined,
  geometry: ShipScreenGeometry,
  fallback: string = FIELD_SHIP_FALLBACK_COLOR,
  hullRatio = 1
) {
  ctx.save();
  applyDetailBodyLighting(
    ctx,
    geometry.center,
    Math.min(geometry.width, geometry.height) / 2,
    true
  );
  ctx.translate(geometry.center.x, geometry.center.y);
  ctx.rotate(geometry.angle);
  ctx.globalAlpha = hullRatio <= 0 ? 0.28 : 1;
  if (image?.complete && image.naturalWidth > 0 && hardpoints) {
    const offset = spriteDrawOffset(hardpoints, geometry);
    lighting.draw(ctx, {
      image,
      width: geometry.width,
      height: geometry.height,
      angle: geometry.angle,
      light: { x: -0.72, y: -0.56 },
      offsetX: offset.x,
      offsetY: offset.y,
      directionalStrength: 2.05,
      reflections:
        hullRatio > 0 && detailLightingActive(ctx)
          ? [
              ...thrusterHullReflections(geometry),
              ...detailHeadlightReflections(ctx, geometry, offset),
            ]
          : [],
    });
  } else if (image?.complete && image.naturalWidth > 0) {
    ctx.drawImage(
      image,
      -geometry.width / 2,
      -geometry.height / 2,
      geometry.width,
      geometry.height
    );
  } else {
    ctx.fillStyle = fallback;
    ctx.fillRect(-geometry.width / 2, -geometry.height / 2, geometry.width, geometry.height);
  }
  ctx.restore();
  if (hullRatio > 0) drawDetailHullLamps(ctx, geometry);
}
