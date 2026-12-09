import { RasterCache } from '../space/raster-cache';

const LIGHT_STEPS = 180;

/** Approximate only the light direction (2 degree buckets), never ship geometry. */
export function shipLightBucket(x: number, y: number): number {
  if (x === 0 && y === 0) return -1;
  const step = Math.round((Math.atan2(y, x) / (Math.PI * 2)) * LIGHT_STEPS);
  return ((step % LIGHT_STEPS) + LIGHT_STEPS) % LIGHT_STEPS;
}

export function shipBucketDirection(bucket: number): { x: number; y: number } {
  if (bucket < 0) return { x: 0, y: 0 };
  const angle = (bucket * Math.PI * 2) / LIGHT_STEPS;
  return { x: Math.cos(angle), y: Math.sin(angle) };
}

/** Owned by the 3D star map; player and NPCs share lit rasters across identical assets. */
export class ShipLightingCache {
  private readonly cache = new RasterCache(16 * 1024 * 1024, 512);

  get bytes(): number {
    return this.cache.bytes;
  }

  get(key: string): HTMLCanvasElement | undefined {
    return this.cache.get(key)?.canvas;
  }

  store(key: string, source: HTMLCanvasElement): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    const context = canvas.getContext('2d');
    if (!context) return source;
    context.drawImage(source, 0, 0);
    return this.cache.set(key, { canvas }) ? canvas : source;
  }

  clear(): void {
    this.cache.clear();
  }
}
