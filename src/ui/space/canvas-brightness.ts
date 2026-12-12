/** Canvas brightness filters are expensive on the scene surface.
 * For an owned, already painted raster, black source-atop preserves alpha
 * and applies the same RGB multiplier without a filtered draw operation.
 */
export function canvasBrightness(filter: string): number | null {
  const match = /^brightness\(([\d.]+)(%?)\)$/.exec(filter);
  if (!match) return null;
  const value = Number(match[1]) / (match[2] ? 100 : 1);
  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : null;
}

export function shadeOwnedRaster(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  brightness: number
): void {
  if (brightness >= 1) return;
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.filter = 'none';
  context.globalAlpha = 1;
  context.globalCompositeOperation = 'source-atop';
  context.fillStyle = `rgba(0,0,0,${1 - brightness})`;
  context.fillRect(0, 0, width, height);
  context.restore();
}

export function shadedRgba(r: number, g: number, b: number, alpha: number, light: number): string {
  return `rgba(${Math.round(r * light)},${Math.round(g * light)},${Math.round(b * light)},${alpha})`;
}
