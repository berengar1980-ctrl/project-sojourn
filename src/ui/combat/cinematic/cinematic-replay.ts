interface ReplayFrame {
  readonly at: number;
  readonly image: HTMLCanvasElement;
}

const FRAME_INTERVAL = 1 / 12;
const HISTORY_SECONDS = 1.5;
const REPLAY_RATE = 0.5;

/** Optional bounded visual replay. The live renderer and simulation never stop. */
export class CinematicReplay {
  private history: ReplayFrame[] = [];
  private playback: ReplayFrame[] = [];
  private lastCapture = -Infinity;
  private highlight = 0;
  private triggerAt: number | null = null;
  private startedAt = 0;

  reset(highlight = 0): void {
    this.history = [];
    this.playback = [];
    this.lastCapture = -Infinity;
    this.highlight = highlight;
    this.triggerAt = null;
  }

  private capture(canvas: HTMLCanvasElement, now: number): void {
    if (now - this.lastCapture < FRAME_INTERVAL || !canvas.width || !canvas.height) return;
    this.lastCapture = now;
    const image = canvas.ownerDocument.createElement('canvas');
    const scale = Math.min(1, 960 / Math.max(canvas.width, canvas.height));
    image.width = Math.max(1, Math.round(canvas.width * scale));
    image.height = Math.max(1, Math.round(canvas.height * scale));
    const context = image.getContext('2d');
    if (!context) return;
    context.drawImage(canvas, 0, 0, image.width, image.height);
    this.history.push({ at: now, image });
    this.history = this.history.filter((frame) => now - frame.at <= HISTORY_SECONDS).slice(-20);
  }

  draw(
    canvas: HTMLCanvasElement,
    context: CanvasRenderingContext2D,
    width: number,
    height: number,
    now: number,
    highlight: number
  ): void {
    this.capture(canvas, now);
    if (highlight !== this.highlight) {
      this.highlight = highlight;
      if (this.playback.length === 0) this.triggerAt = now + 0.65;
    }
    if (this.triggerAt !== null && now >= this.triggerAt) {
      this.triggerAt = null;
      if (this.history.length >= 5) {
        this.playback = [...this.history];
        this.startedAt = now;
      }
    }
    const first = this.playback[0];
    const last = this.playback.at(-1);
    if (!first || !last) return;
    const cursor = first.at + (now - this.startedAt) * REPLAY_RATE;
    if (cursor > last.at) {
      this.playback = [];
      return;
    }
    const frame = [...this.playback].reverse().find((candidate) => candidate.at <= cursor) ?? first;
    context.save();
    context.drawImage(frame.image, 0, 0, width, height);
    context.fillStyle = '#dbeef3';
    context.font = '12px monospace';
    context.textAlign = 'center';
    context.fillText('REPLAY 0.5× · LIVE-KAMPF LÄUFT', width / 2, height * 0.89);
    context.restore();
  }
}
