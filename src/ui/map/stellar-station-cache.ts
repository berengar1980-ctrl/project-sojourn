import { RasterCache } from '../space/raster-cache';
import type { StationType, WorldPoint } from '../../core/world-types';
import { ProceduralStationRenderer } from '../space/procedural-station-renderer';
import { drawProjectedStationSprite } from '../space/projected-station-sprite';
import type { SpaceViewOrientation } from '../space/space-view-projection';

export interface StationCacheOptions {
  readonly id: string;
  readonly type: StationType;
  readonly point: WorldPoint;
  readonly radius: number;
  readonly light: WorldPoint;
  readonly orientation: SpaceViewOrientation;
}

interface CachedStation {
  readonly stamp: string;
  readonly canvas: HTMLCanvasElement;
}

const STATION_CACHE_BYTES = 12 * 1024 * 1024;

/** Reuse the original station renderer; only 3D uses this sprite cache. */
export class StellarStationCache {
  private readonly cache = new RasterCache<CachedStation>(STATION_CACHE_BYTES, 32);
  private readonly scratch = document.createElement('canvas');
  private renderer: ProceduralStationRenderer | null = null;

  get bytes(): number {
    return this.cache.bytes;
  }

  draw(target: CanvasRenderingContext2D, options: StationCacheOptions, maxLayers = 12): boolean {
    const extent = options.radius * 2.35;
    const pixels = Math.max(8, Math.ceil(extent * 2));
    const length = Math.hypot(options.light.x, options.light.y) || 1;
    const stamp = [
      options.type,
      options.radius,
      options.light.x / length,
      options.light.y / length,
    ].join(':');
    let cached = this.cache.get(options.id);
    if (cached?.stamp !== stamp) {
      this.cache.delete(options.id);
      const canvas = this.createSprite(options, extent, pixels, cached?.canvas);
      if (!canvas) return false;
      cached = { stamp, canvas };
      this.cache.set(options.id, cached);
    }
    target.save();
    target.imageSmoothingEnabled = true;
    target.imageSmoothingQuality = 'high';
    drawProjectedStationSprite(
      target,
      cached.canvas,
      options.point,
      options.radius,
      extent,
      options.orientation,
      maxLayers
    );
    target.restore();
    return true;
  }

  private createSprite(
    options: StationCacheOptions,
    extent: number,
    pixels: number,
    existing?: HTMLCanvasElement
  ): HTMLCanvasElement | null {
    if (this.scratch.width !== pixels) this.scratch.width = pixels;
    if (this.scratch.height !== pixels) this.scratch.height = pixels;
    const context = this.scratch.getContext('2d');
    if (!context) return null;
    this.renderer ??= new ProceduralStationRenderer(context);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, pixels, pixels);
    context.setTransform(pixels / extent, 0, 0, pixels / extent, 0, 0);
    this.renderer.draw({
      id: options.id,
      type: options.type,
      point: { x: extent / 2, y: extent / 2 },
      radius: options.radius,
      detailLevel: 'map',
      light: options.light,
    });
    const canvas = existing ?? document.createElement('canvas');
    canvas.width = pixels;
    canvas.height = pixels;
    const copy = canvas.getContext('2d');
    if (!copy) return null;
    copy.drawImage(this.scratch, 0, 0);
    return canvas;
  }

  destroy(): void {
    this.cache.clear();
    this.scratch.width = 0;
    this.scratch.height = 0;
    this.renderer = null;
  }
}
