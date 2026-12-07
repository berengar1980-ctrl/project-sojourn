export interface StellarWork {
  readonly id: string;
  readonly pixels: number;
  readonly cold: boolean;
}

const TARGET_GPU_MS = 6;
const MAX_JOBS = 12;

/** Estimate cost from completed batches; never issue a blocking GPU wait. */
export class StellarWorkScheduler {
  private readonly waiting = new Map<string, number>();
  private frame = 0;
  private pixelsPerMs = 60000;

  observe(pixels: number, milliseconds: number): void {
    if (pixels <= 0 || !Number.isFinite(milliseconds) || milliseconds <= 0) return;
    const rate = Math.min(250000, Math.max(1000, pixels / milliseconds));
    this.pixelsPerMs = this.pixelsPerMs * 0.75 + rate * 0.25;
  }

  select<T extends StellarWork>(work: readonly T[], busy = false): T[] {
    this.frame += 1;
    const active = new Set(work.map((item) => item.id));
    for (const id of this.waiting.keys()) {
      if (!active.has(id)) this.waiting.delete(id);
    }
    for (const item of work) {
      if (!this.waiting.has(item.id)) this.waiting.set(item.id, this.frame);
    }
    if (busy) return [];
    const ordered = [...work].sort((a, b) => {
      const age = this.waiting.get(a.id)! - this.waiting.get(b.id)!;
      return age || Number(b.cold) - Number(a.cold);
    });
    const limit = this.pixelsPerMs * TARGET_GPU_MS;
    const selected: T[] = [];
    let pixels = 0;
    for (const item of ordered) {
      if (selected.length >= MAX_JOBS) break;
      // Permit one oversized job so a close-up can never starve.
      if (selected.length > 0 && pixels + item.pixels > limit) continue;
      selected.push(item);
      pixels += item.pixels;
      this.waiting.delete(item.id);
    }
    return selected;
  }

  get estimatedMs(): number {
    return TARGET_GPU_MS;
  }
}
