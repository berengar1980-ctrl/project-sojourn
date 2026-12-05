import type { HullScar } from '../../core/hull-scars';
import type { ShipHardpoints } from '../../core/ship-types';
import type { ShipScreenGeometry } from '../ships/ship-hardpoint-projector';

type Point = { x: number; y: number };
interface SpriteMask {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8ClampedArray;
  readonly canvas: HTMLCanvasElement;
  readonly context: CanvasRenderingContext2D;
}
const masks = new WeakMap<HTMLImageElement, SpriteMask>();
const anchors = new WeakMap<HTMLImageElement, Map<string, Point>>();

function spriteMask(image: HTMLImageElement): SpriteMask | undefined {
  const cached = masks.get(image);
  if (cached) return cached;
  if (!image.complete || !image.naturalWidth || !image.naturalHeight) return undefined;
  const canvas = document.createElement('canvas');
  const scale = 160 / Math.max(image.naturalWidth, image.naturalHeight);
  canvas.width = Math.max(1, Math.round(scale * image.naturalWidth));
  canvas.height = Math.max(1, Math.round(scale * image.naturalHeight));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return undefined;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const result = { canvas, context, pixels, width: canvas.width, height: canvas.height };
  masks.set(image, result);
  return result;
}

function pivot(hardpoints?: ShipHardpoints): Point {
  if (!hardpoints) return { x: 0.5, y: 0.5 };
  return {
    x: hardpoints.pivot.x / hardpoints.sourceWidth,
    y: hardpoints.pivot.y / hardpoints.sourceHeight,
  };
}

/** Snap an approximate physics contact to the closest actual opaque sprite pixel. */
export function scarUV(
  scar: HullScar,
  length: number,
  aspect: number,
  image?: HTMLImageElement | null,
  hardpoints?: ShipHardpoints
): Point {
  const p = pivot(hardpoints);
  const x = p.x + scar.local.x / Math.max(1, length);
  const y = p.y + (scar.local.y * aspect) / Math.max(1, length);
  const mask = image && spriteMask(image);
  if (!image || !mask) {
    const clampedX = Math.max(0.08, Math.min(0.92, x));
    const clampedY = Math.max(0.08, Math.min(0.92, y));
    return { x: clampedX, y: clampedY };
  }
  let cache = anchors.get(image);
  if (!cache) {
    cache = new Map();
    anchors.set(image, cache);
  }
  const key = Math.round(x * 160) + ':' + Math.round(y * 160);
  const cached = cache.get(key);
  if (cached) return cached;
  let best = Infinity;
  let result = { x: p.x, y: p.y };
  for (let py = 0; py < mask.height; py += 1) {
    for (let px = 0; px < mask.width; px += 1) {
      if (mask.pixels[(py * mask.width + px) * 4 + 3]! < 120) continue;
      const d = (px - x * mask.width) ** 2 + (py - y * mask.height) ** 2;
      if (d >= best) continue;
      best = d;
      result = { x: (px + 0.5) / mask.width, y: (py + 0.5) / mask.height };
    }
  }
  if (cache.size > 2048) cache.clear();
  cache.set(key, result);
  return result;
}

export function scarLocalScreen(
  uv: Point,
  geometry: ShipScreenGeometry,
  hardpoints?: ShipHardpoints
): Point {
  const p = pivot(hardpoints);
  return { x: (uv.x - p.x) * geometry.width, y: (uv.y - p.y) * geometry.height };
}

/** Render a transparent overlay clipped by the original sprite alpha. */
export function drawHullMask(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | null,
  geometry: ShipScreenGeometry,
  hardpoints: ShipHardpoints | undefined,
  scars: readonly HullScar[],
  length: number
): void {
  if (!image || !scars.length) return;
  const mask = spriteMask(image);
  if (!mask) return;
  const layer = mask.context;
  layer.clearRect(0, 0, mask.width, mask.height);
  for (const scar of scars) {
    const uv = scarUV(scar, length, geometry.width / geometry.height, image, hardpoints);
    const x = uv.x * mask.width;
    const y = uv.y * mask.height;
    const radius = Math.max(2, mask.width * (0.016 + scar.severity * 0.065));
    const gradient = layer.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, 'rgba(5, 5, 7, .98)');
    gradient.addColorStop(0.45, 'rgba(15, 11, 9, .92)');
    gradient.addColorStop(0.75, 'rgba(42, 27, 21, .58)');
    gradient.addColorStop(1, 'rgba(30, 20, 16, 0)');
    layer.fillStyle = gradient;
    layer.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    if (scar.severity > 0.25) {
      layer.strokeStyle = '#181313';
      layer.lineWidth = Math.max(0.7, radius * 0.13);
      for (let i = 0; i < 3; i += 1) {
        const a = scar.id * 2.4 + i * 2.1;
        layer.beginPath();
        layer.moveTo(x, y);
        layer.lineTo(x + Math.cos(a) * radius * 0.9, y + Math.sin(a) * radius * 0.9);
        layer.stroke();
      }
    }
  }
  layer.globalCompositeOperation = 'destination-in';
  layer.drawImage(image, 0, 0, mask.width, mask.height);
  layer.globalCompositeOperation = 'source-over';
  const p = pivot(hardpoints);
  ctx.save();
  ctx.translate(geometry.center.x, geometry.center.y);
  ctx.rotate(geometry.angle);
  const offsetX = -p.x * geometry.width;
  const offsetY = -p.y * geometry.height;
  ctx.drawImage(mask.canvas, offsetX, offsetY, geometry.width, geometry.height);
  ctx.restore();
}
