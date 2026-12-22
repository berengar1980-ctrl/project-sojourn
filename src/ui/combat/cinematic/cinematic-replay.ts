interface ReplayFrame {
  readonly at: number;
  readonly image: HTMLCanvasElement;
}

const FRAME_INTERVAL = 1 / 24;
const HISTORY_SECONDS = 1.5;

const MAX_FRAMES = Math.ceil(HISTORY_SECONDS / FRAME_INTERVAL) + 2;

/** Optional bounded visual replay. The live renderer and simulation never stop. */
export class CinematicReplay {
  private history: ReplayFrame[] = [];
  private playback: ReplayFrame[] = [];
  private pool: HTMLCanvasElement[] = [];
  private lastCapture = -Infinity;
  private highlight = 0;
  private triggerAt: number | null = null;
  private startedAt = 0;
  private rate = 0.5;
  private pendingRate = 0.5;

  get playing(): boolean {
    return this.playback.length > 0;
  }

  reset(highlight = 0): void {
    this.history = [];
    this.playback = [];
    this.pool = [];
    this.lastCapture = -Infinity;
    this.highlight = highlight;
    this.triggerAt = null;
  }

  private capture(canvas: HTMLCanvasElement, now: number): void {
    if (now - this.lastCapture < FRAME_INTERVAL || !canvas.width || !canvas.height) return;
    this.lastCapture = now;
    const kept: ReplayFrame[] = [];
    for (const frame of this.history) {
      if (now - frame.at <= HISTORY_SECONDS && kept.length < MAX_FRAMES) kept.push(frame);
      else if (!this.playback.includes(frame)) this.release(frame.image);
    }
    this.history = kept;
    const image = this.pool.pop() ?? canvas.ownerDocument.createElement('canvas');
    const scale = Math.min(1, 960 / Math.max(canvas.width, canvas.height));
    const width = Math.max(1, Math.round(canvas.width * scale));
    const height = Math.max(1, Math.round(canvas.height * scale));
    if (image.width !== width) image.width = width;
    if (image.height !== height) image.height = height;
    const context = image.getContext('2d');
    if (!context) return;
    context.drawImage(canvas, 0, 0, image.width, image.height);
    this.history.push({ at: now, image });
    while (this.history.length > MAX_FRAMES) {
      const oldest = this.history.shift();
      if (oldest && !this.playback.includes(oldest)) this.release(oldest.image);
    }
  }

  private release(image: HTMLCanvasElement): void {
    if (this.pool.length < MAX_FRAMES) this.pool.push(image);
  }

  private finishPlayback(): void {
    for (const frame of this.playback) {
      if (!this.history.includes(frame)) this.release(frame.image);
    }
    this.playback = [];
  }

  draw(
    canvas: HTMLCanvasElement,
    context: CanvasRenderingContext2D,
    width: number,
    height: number,
    now: number,
    highlight: number,
    rate = 0.5
  ): void {
    this.capture(canvas, now);
    if (highlight !== this.highlight) {
      this.highlight = highlight;
      if (this.playback.length === 0 && (this.triggerAt === null || rate < this.pendingRate)) {
        this.pendingRate = rate;
        this.triggerAt = now + 0.65;
      }
    }
    if (this.triggerAt !== null && now >= this.triggerAt) {
      this.triggerAt = null;
      if (this.history.length >= 5) {
        this.playback = [...this.history];
        this.startedAt = now;
        this.rate = this.pendingRate;
      }
    }
    const first = this.playback[0];
    const last = this.playback.at(-1);
    if (!first || !last) return;
    const cursor = first.at + (now - this.startedAt) * this.rate;
    if (cursor > last.at) {
      this.finishPlayback();
      return;
    }
    let frame = first;
    for (const candidate of this.playback) {
      if (candidate.at > cursor) break;
      frame = candidate;
    }
    context.save();
    context.drawImage(frame.image, 0, 0, width, height);
    context.fillStyle = '#dbeef3';
    context.font = '12px monospace';
    context.textAlign = 'center';
    context.fillText('REPLAY ' + this.rate + '× · LIVE-KAMPF LÄUFT', width / 2, height * 0.89);
    context.restore();
  }
}
