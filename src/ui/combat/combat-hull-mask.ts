import type { HullScar } from '../../core/hull-scars';
import type { ShipHardpoints } from '../../core/ship-types';
import type { ShipScreenGeometry } from '../ships/ship-hardpoint-projector';
import {
  buildHullPixelMask,
  nearestHullPixel,
  selectWeaponHullPixel,
  type HullPixelMask,
} from './hull-hit-distribution';

type Point = { x: number; y: number };
interface SpriteMask {
  readonly width: number;
  readonly height: number;
  readonly hull: HullPixelMask;
  readonly canvas: HTMLCanvasElement;
  readonly context: CanvasRenderingContext2D;
  staticKey?: string | undefined;
}
const masks = new WeakMap<HTMLImageElement, SpriteMask>();
const anchors = new WeakMap<HTMLImageElement, Map<string, Point | null>>();

function spriteMask(image: HTMLImageElement): SpriteMask | undefined {
  const cached = masks.get(image);
  if (cached) return cached;
  if (!image.complete || !image.naturalWidth || !image.naturalHeight) return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return undefined;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const hull = buildHullPixelMask(canvas.width, canvas.height, pixels);
  const result = { canvas, context, hull, width: canvas.width, height: canvas.height };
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

function pixelForLocal(
  local: Point,
  length: number,
  aspect: number,
  p: Point,
  mask: SpriteMask
): Point {
  const x = p.x + local.x / Math.max(1, length);
  const y = p.y + (local.y * aspect) / Math.max(1, length);
  return { x: x * mask.width, y: y * mask.height };
}

function cachedScarUV(
  scar: HullScar,
  length: number,
  aspect: number,
  p: Point,
  mask: SpriteMask,
  image: HTMLImageElement
): Point | null {
  let cache = anchors.get(image);
  if (!cache) {
    cache = new Map();
    anchors.set(image, cache);
  }
  const key = JSON.stringify([scar.id, scar.local, scar.weaponSource, length, aspect, p]);
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const contact = pixelForLocal(scar.local, length, aspect, p, mask);
  const source = scar.weaponSource && pixelForLocal(scar.weaponSource, length, aspect, p, mask);
  const hit = source
    ? selectWeaponHullPixel(mask.hull, contact, source, p.y * mask.height, scar.id)
    : nearestHullPixel(mask.hull, contact);
  const result = hit ? { x: hit.x / mask.width, y: hit.y / mask.height } : null;
  if (cache.size > 2048) cache.clear();
  cache.set(key, result);
  return result;
}

/** Weapon marks stay in the incoming half and original third of the opaque sprite. */
export function scarUV(
  scar: HullScar,
  length: number,
  aspect: number,
  image?: HTMLImageElement | null,
  hardpoints?: ShipHardpoints
): Point | null {
  const p = pivot(hardpoints);
  const mask = image && spriteMask(image);
  if (image && mask) return cachedScarUV(scar, length, aspect, p, mask, image);
  // Never invent a weapon mark if its sprite/sector cannot be verified.
  if (image || scar.weaponSource) return null;
  const x = p.x + scar.local.x / Math.max(1, length);
  const y = p.y + (scar.local.y * aspect) / Math.max(1, length);
  const clampedX = Math.max(0.08, Math.min(0.92, x));
  const clampedY = Math.max(0.08, Math.min(0.92, y));
  return { x: clampedX, y: clampedY };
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
  length: number,
  now = 0
): void {
  if (!image || !scars.length) return;
  const mask = spriteMask(image);
  if (!mask) return;
  const aspect = geometry.width / geometry.height;
  const p = pivot(hardpoints);
  // Dynamic flames are interleaved with the scars. Keep that exact compositing
  // order; cache only wholly static overlays using the existing sprite canvas.
  const key = scars.some((scar) => scar.severity >= 0.65)
    ? undefined
    : JSON.stringify([length, aspect, p, scars]);
  if (key === undefined || mask.staticKey !== key) {
    repaintHullMask(mask, image, scars, length, aspect, hardpoints, now);
    mask.staticKey = key;
  }
  ctx.save();
  ctx.translate(geometry.center.x, geometry.center.y);
  ctx.rotate(geometry.angle);
  const offsetX = -p.x * geometry.width;
  const offsetY = -p.y * geometry.height;
  ctx.drawImage(mask.canvas, offsetX, offsetY, geometry.width, geometry.height);
  ctx.restore();
}

function repaintHullMask(
  mask: SpriteMask,
  image: HTMLImageElement,
  scars: readonly HullScar[],
  length: number,
  aspect: number,
  hardpoints: ShipHardpoints | undefined,
  now: number
): void {
  const layer = mask.context;
  layer.clearRect(0, 0, mask.width, mask.height);
  for (const scar of scars) {
    const uv = scarUV(scar, length, aspect, image, hardpoints);
    if (!uv) continue;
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
    if (scar.severity >= 0.65) drawHullFire(layer, x, y, radius, scar.id, now);
  }
  layer.globalCompositeOperation = 'destination-in';
  layer.drawImage(image, 0, 0, mask.width, mask.height);
  layer.globalCompositeOperation = 'source-over';
}

/** Flames are attached to the damaged sprite and clipped with the same alpha mask. */
function drawHullFire(
  layer: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  id: number,
  now: number
): void {
  const flicker = 0.7 + 0.3 * Math.sin(now * 14 + id * 2.4);
  const size = Math.max(1, radius * 0.42 * flicker);
  const flame = layer.createRadialGradient(x, y, 0, x, y, size);
  flame.addColorStop(0, '#fff0a5');
  flame.addColorStop(0.35, '#ffb840');
  flame.addColorStop(0.75, 'rgba(255, 91, 20, .8)');
  flame.addColorStop(1, 'rgba(255, 51, 0, 0)');
  layer.fillStyle = flame;
  layer.fillRect(x - size, y - size, size * 2, size * 2);
}
