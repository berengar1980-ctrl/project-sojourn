export type StellarQuality = 'auto' | 'full';

export interface StellarTile {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

/** Shelf packing preserves input order and starts a fresh page when full. */
export function packStellarTiles(sizes: readonly number[], extent: number): StellarTile[][] {
  const pages: StellarTile[][] = [];
  let page: StellarTile[] = [];
  let x = 0;
  let y = 0;
  let row = 0;
  for (const size of sizes) {
    if (size <= 0 || size > extent) throw new Error('Invalid stellar atlas tile');
    if (x + size > extent) {
      x = 0;
      y += row;
      row = 0;
    }
    if (y + size > extent) {
      pages.push(page);
      page = [];
      x = 0;
      y = 0;
      row = 0;
    }
    page.push({ x, y, size });
    x += size;
    row = Math.max(row, size);
  }
  if (page.length) pages.push(page);
  return pages;
}

export class StellarRenderBudget {
  private level = 0;
  private slow = 0;
  private fast = 0;
  private average = 0;
  private interval = 0;
  private previous = 0;
  quality: StellarQuality = 'auto';

  get resolutionScale(): number {
    if (this.quality === 'full') return 1.5;
    return [1.5, 1, 0.75][this.level] ?? 1.5;
  }

  get animationMultiplier(): number {
    return this.quality === 'full' ? 1 : this.level + 1;
  }

  get stationLayers(): number {
    if (this.quality === 'full') return 12;
    return [12, 8, 4][this.level] ?? 12;
  }

  get frameMs(): number {
    return this.average;
  }

  get framesPerSecond(): number {
    return this.interval > 0 ? 1000 / this.interval : 0;
  }

  record(start: number, duration: number, gpuMs: number | null = null): void {
    this.average = this.average ? this.average * 0.9 + duration * 0.1 : duration;
    if (this.previous && start > this.previous) {
      const elapsed = start - this.previous;
      this.interval = this.interval ? this.interval * 0.9 + elapsed * 0.1 : elapsed;
    }
    this.previous = start;
    if (this.quality !== 'auto') return;
    const pressure = Math.max(this.average, gpuMs ?? 0);
    this.slow = pressure > 16.7 ? this.slow + 1 : 0;
    this.fast = pressure < 8 ? this.fast + 1 : 0;
    if (this.slow >= 12 && this.level < 2) {
      this.level += 1;
      this.slow = 0;
    } else if (this.fast >= 120 && this.level > 0) {
      this.level -= 1;
      this.fast = 0;
    }
  }
}
