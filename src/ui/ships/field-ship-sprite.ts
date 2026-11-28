import { spriteDrawOffset, type ShipScreenGeometry } from './ship-hardpoint-projector';
import type { ShipLightingRenderer } from './ship-lighting-renderer';
export function drawFieldShipSprite(
  ctx: CanvasRenderingContext2D,
  lighting: ShipLightingRenderer,
  image: HTMLImageElement | null,
  hardpoints: Parameters<typeof spriteDrawOffset>[0] | undefined,
  geometry: ShipScreenGeometry,
  fallback: string,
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
