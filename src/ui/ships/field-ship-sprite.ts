import { spriteDrawOffset, type ShipScreenGeometry } from './ship-hardpoint-projector';
import type { ShipLightingRenderer } from './ship-lighting-renderer';
import type { MapCamera } from '../map/map-camera';

export const FIELD_SHIP_FALLBACK_COLOR = '#a4b2ba';

export interface FieldShipGeometrySource {
  readonly position: { readonly x: number; readonly y: number };
  readonly nominalLengthMeters: number;
  readonly spriteAspectRatio: number;
  readonly headingRadians: number;
}

export function projectFieldShipGeometry(
  camera: Pick<MapCamera, 'worldToScreen' | 'scale'>,
  ship: FieldShipGeometrySource,
  image: HTMLImageElement | null,
  width: number,
  height: number
): ShipScreenGeometry {
  const center = camera.worldToScreen(ship.position, width, height);
  const shipWidth = camera.scale(ship.nominalLengthMeters);
  const aspectRatio =
    image?.complete && image.naturalHeight > 0
      ? image.naturalWidth / image.naturalHeight
      : ship.spriteAspectRatio;
  return {
    center,
    width: shipWidth,
    height: shipWidth / aspectRatio,
    angle: ship.headingRadians,
  };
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
}
