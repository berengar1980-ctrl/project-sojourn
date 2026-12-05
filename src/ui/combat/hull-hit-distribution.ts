import { createMulberryRandom } from '../../core/seeded-random';

export interface HullPixel {
  readonly x: number;
  readonly y: number;
}

export interface HullPixelMask {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8ClampedArray;
  readonly samples: readonly HullPixel[];
  readonly left: number;
  readonly right: number;
}

/** Sample real source pixels, never interpolated alpha from a resized sprite. */
export function buildHullPixelMask(
  width: number,
  height: number,
  pixels: Uint8ClampedArray
): HullPixelMask {
  const samples: HullPixel[] = [];
  const stride = Math.max(1, Math.ceil(Math.max(width, height) / 160));
  let left = width;
  let right = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!opaque(pixels, width, x, y)) continue;
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      if (x % stride === 0 && y % stride === 0) samples.push({ x: x + 0.5, y: y + 0.5 });
    }
  }
  return { width, height, pixels, samples, left, right };
}

function opaque(pixels: Uint8ClampedArray, width: number, x: number, y: number): boolean {
  return (pixels[(y * width + x) * 4 + 3] ?? 0) >= 120;
}

export function hullHitDepth(id: number): { band: number; depth: number } {
  const random = createMulberryRandom(id);
  const roll = random();
  const band = roll < 0.5 ? 0 : roll < 0.8 ? 1 : 2;
  return { band, depth: (band + random()) / 3 };
}

export function hullLongitudinalThird(mask: HullPixelMask, x: number): number {
  const span = Math.max(1, mask.right - mask.left);
  return Math.max(0, Math.min(2, Math.floor((3 * (x - mask.left)) / span)));
}

function pixelsInSector(
  mask: HullPixelMask,
  third: number,
  centerY: number,
  side: number
): HullPixel[] {
  const allowed = (point: HullPixel) =>
    hullLongitudinalThird(mask, point.x) === third && (point.y - centerY) * side > 0;
  const samples = mask.samples.filter(allowed);
  if (samples.length) return samples;
  // A thin or isolated hull section may fall between samples.
  for (let y = 0; y < mask.height; y += 1) {
    for (let x = 0; x < mask.width; x += 1) {
      const point = { x: x + 0.5, y: y + 0.5 };
      if (allowed(point) && opaque(mask.pixels, mask.width, x, y)) samples.push(point);
    }
  }
  return samples;
}

function sourceSide(source: HullPixel, contact: HullPixel, centerY: number, id: number): number {
  const incoming = source.y - centerY;
  if (Math.abs(incoming) > 0.000001) return Math.sign(incoming);
  return Math.sign(contact.y - centerY) || (id % 2 === 0 ? 1 : -1);
}

function incomingDirection(source: HullPixel, contact: HullPixel, side: number): HullPixel {
  const x = source.x - contact.x;
  const y = source.y - contact.y;
  const length = Math.hypot(x, y);
  return length > 0.000001 ? { x: x / length, y: y / length } : { x: 0, y: side };
}

function project(point: HullPixel, direction: HullPixel): number {
  return point.x * direction.x + point.y * direction.y;
}

function chooseDepthPixel(
  candidates: readonly HullPixel[],
  contact: HullPixel,
  direction: HullPixel,
  id: number
): HullPixel | null {
  if (!candidates.length) return null;
  let near = -Infinity;
  let far = Infinity;
  for (const point of candidates) {
    const depth = project(point, direction);
    near = Math.max(near, depth);
    far = Math.min(far, depth);
  }
  const span = Math.max(0.000001, near - far);
  const target = hullHitDepth(id);
  let best: HullPixel | null = null;
  let bestScore = Infinity;
  for (const point of candidates) {
    const depth = (near - project(point, direction)) / span;
    const band = Math.min(2, Math.floor(depth * 3));
    const across = Math.abs(
      (point.x - contact.x) * direction.y - (point.y - contact.y) * direction.x
    );
    // Prefer the chosen depth band, then the original incoming ray.
    const score = Math.abs(depth - target.depth) + across / span;
    const penalty = band === target.band ? 0 : 1_000_000;
    if (score + penalty >= bestScore) continue;
    best = point;
    bestScore = score + penalty;
  }
  return best;
}

/** Keep the hit in its original longitudinal third and incoming half of the hull. */
export function selectWeaponHullPixel(
  mask: HullPixelMask,
  contact: HullPixel,
  source: HullPixel,
  centerY: number,
  id: number
): HullPixel | null {
  const third = hullLongitudinalThird(mask, contact.x);
  const side = sourceSide(source, contact, centerY, id);
  const candidates = pixelsInSector(mask, third, centerY, side);
  return chooseDepthPixel(candidates, contact, incomingDirection(source, contact, side), id);
}

export function nearestHullPixel(mask: HullPixelMask, contact: HullPixel): HullPixel | null {
  let nearest: HullPixel | null = null;
  let best = Infinity;
  for (const point of mask.samples) {
    const distance = (point.x - contact.x) ** 2 + (point.y - contact.y) ** 2;
    if (distance >= best) continue;
    best = distance;
    nearest = point;
  }
  return nearest;
}
