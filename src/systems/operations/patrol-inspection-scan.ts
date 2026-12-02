import type { WorldPoint } from '../../core/world-types';

/** Continuous five-second close-range scan; leaving range resets the measurement. */
export class PatrolInspectionScan {
  private elapsed = 0;
  private started = false;

  constructor(readonly range: number) {}

  start(): void {
    this.started = true;
    this.elapsed = 0;
  }

  scanning(): boolean {
    return this.started;
  }

  progress(): number {
    return Math.min(1, this.elapsed / 5);
  }

  tick(seconds: number, player: WorldPoint, target: WorldPoint): boolean {
    if (!this.started || !Number.isFinite(seconds) || seconds <= 0) return false;
    if (Math.hypot(player.x - target.x, player.y - target.y) > this.range) {
      this.elapsed = 0;
      return false;
    }
    this.elapsed += Math.min(seconds, 0.1);
    if (this.elapsed + 1e-8 < 5) return false;
    this.elapsed = 5;
    this.started = false;
    return true;
  }
}
