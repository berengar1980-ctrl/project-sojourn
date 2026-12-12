import {
  SpaceBackgroundRenderer,
  type SpaceBackgroundView,
} from '../space/space-background-renderer';

import { StellarStarfield } from './stellar-starfield';

/** Preserve cached nebulae and project a seeded 3D sky independently. */
export class StellarBackgroundCache {
  private readonly canvas = document.createElement('canvas');
  private renderer: SpaceBackgroundRenderer | null = null;
  private seed = -1;
  private starfield: StellarStarfield | null = null;
  private stamp = '';

  draw(
    target: CanvasRenderingContext2D,
    view: SpaceBackgroundView,
    seed: number,
    animationMultiplier: number
  ): boolean {
    const context = this.canvas.getContext('2d');
    if (!context) return false;
    const requestedDpr = Math.min(2, Math.max(1, target.getTransform().a));
    // Bound this single viewport raster separately from the LRU caches.
    const maxPixels = 4 * 1024 * 1024;
    const area = Math.max(1, view.width * view.height);
    const dpr = Math.min(requestedDpr, Math.sqrt(maxPixels / area));
    const width = Math.max(1, Math.ceil(view.width * dpr));
    const height = Math.max(1, Math.ceil(view.height * dpr));
    const step = animationMultiplier / 12;
    const time = Math.floor(view.timeSeconds / step) * step;
    const stamp = [
      seed,
      width,
      height,
      view.width,
      view.height,
      view.cameraCenter.x,
      view.cameraCenter.y,
      view.cameraZoom,
      view.orientation?.yaw,
      view.orientation?.tilt,
      time,
    ].join(':');
    if (!this.renderer || this.seed !== seed) {
      this.renderer?.destroy();
      this.renderer = new SpaceBackgroundRenderer(context, seed);
      this.seed = seed;
      this.starfield = new StellarStarfield(seed);
      this.stamp = '';
    }
    if (this.stamp !== stamp) {
      if (this.canvas.width !== width) this.canvas.width = width;
      if (this.canvas.height !== height) this.canvas.height = height;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.renderer.draw({ ...view, timeSeconds: time, spatialStars: true });
      this.starfield?.draw(context, view);
      this.stamp = stamp;
    }
    target.drawImage(this.canvas, 0, 0, view.width, view.height);
    return true;
  }

  destroy(): void {
    this.renderer?.destroy();
    this.renderer = null;
    this.starfield = null;
    this.canvas.width = 1;
    this.canvas.height = 1;
    this.stamp = '';
  }
}
