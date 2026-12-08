import type { WorldPoint } from '../../core/world-types';
import type { MapCamera } from './map-camera';

interface DepthDraw {
  readonly depth: number;
  readonly paint: () => void;
}

/** One painter queue for the sun, all locations and ships. UI labels remain overlays. */
export class StellarDepthQueue {
  private readonly items: DepthDraw[] = [];
  private readonly overlays: (() => void)[] = [];

  constructor(private readonly camera: MapCamera) {}

  add(position: WorldPoint, paint: () => void): void {
    this.items.push({ depth: this.camera.depthAt(position), paint });
  }

  overlay(paint: () => void): void {
    this.overlays.push(paint);
  }

  flush(): void {
    // Smaller depth is farther away; stable ties retain the original painter order.
    this.items.sort((a, b) => a.depth - b.depth);
    for (const item of this.items) item.paint();
    for (const paint of this.overlays) paint();
    this.items.length = 0;
    this.overlays.length = 0;
  }
}

/** Immediate paint in 2D; ordered paint or overlay in 3D. */
export function enqueueStellarPaint(
  queue: StellarDepthQueue | undefined,
  position: WorldPoint | null,
  paint: () => void
): void {
  if (!queue) paint();
  else if (position) queue.add(position, paint);
  else queue.overlay(paint);
}
