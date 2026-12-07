import type { StellarRenderBudget } from './stellar-render-budget';

interface FrameStatistics {
  readonly visible: number;
  readonly rendered: number;
  readonly copies: number;
  readonly locations: number;
  readonly ships: number;
  readonly gpuMs: number | null;
  readonly deferred: number;
  readonly cacheBytes: number;
  readonly surfaceBytes: number;
  readonly surfaceCount: number;
  readonly waitingTextures: number;
}

export class StellarFrameLoop {
  private frame = 0;
  private lastFrame = 0;
  private lastHud = 0;
  private panel: HTMLElement | null = null;
  private readout: HTMLElement | null = null;
  private running = false;

  constructor(private readonly budget: StellarRenderBudget) {}

  start(canvas: HTMLCanvasElement, render: () => void, stats: () => FrameStatistics): void {
    if (this.running) return;
    this.running = true;
    this.attachPanel(canvas);
    const tick = (now: number): void => {
      if (!this.running) return;
      const minimumInterval = [15, 31, 48][this.budget.animationMultiplier - 1] ?? 15;
      if (!this.lastFrame || now - this.lastFrame >= minimumInterval) {
        this.lastFrame = now;
        const start = performance.now();
        render();
        this.budget.record(start, performance.now() - start, stats().gpuMs);
        if (now - this.lastHud >= 500) {
          this.lastHud = now;
          this.updateHud(stats());
        }
      }
      if (this.running) this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  private attachPanel(canvas: HTMLCanvasElement): void {
    const parent = canvas.parentElement;
    if (!parent) return;
    const panel = document.createElement('div');
    panel.className = 'stellar-performance-panel';
    panel.style.cssText =
      'position:absolute;left:12px;bottom:42px;z-index:4;padding:6px;background:#07121ddd;' +
      'border:1px solid #455b69;color:#dfe8f3;font:11px system-ui;max-width:90%';
    const quality = document.createElement('button');
    quality.type = 'button';
    quality.textContent = '3D QUALITÄT // AUTO';
    quality.addEventListener('click', () => {
      this.budget.quality = this.budget.quality === 'auto' ? 'full' : 'auto';
      quality.textContent =
        this.budget.quality === 'auto' ? '3D QUALITÄT // AUTO' : '3D QUALITÄT // MAX';
    });
    const debug = document.createElement('button');
    debug.type = 'button';
    debug.textContent = 'PERF';
    const readout = document.createElement('div');
    readout.hidden = new URLSearchParams(window.location.search).get('perf') !== '1';
    readout.style.whiteSpace = 'pre-line';
    debug.addEventListener('click', () => {
      readout.hidden = !readout.hidden;
    });
    panel.append(quality, debug, readout);
    parent.append(panel);
    this.panel = panel;
    this.readout = readout;
  }

  private updateHud(stats: FrameStatistics): void {
    if (!this.readout || this.readout.hidden) return;
    const gpu = stats.gpuMs === null ? 'n/a' : stats.gpuMs.toFixed(1) + ' ms';
    this.readout.textContent =
      `${this.budget.framesPerSecond.toFixed(0)} FPS · CPU ${this.budget.frameMs.toFixed(1)} ms\n` +
      `GPU letzte Charge: ${gpu} · Auflösung ${this.budget.resolutionScale.toFixed(2)}×\n` +
      `Kartenorte ${stats.locations} · NPCs sichtbar ${stats.ships}\n` +
      `Himmelskörper ${stats.visible} · neu ${stats.rendered}\n` +
      `Atlas-Transfers ${stats.copies} · wartend ${stats.deferred}\n` +
      `Rastercache ${(stats.cacheBytes / 1048576).toFixed(1)} / 60 MiB\n` +
      `GPU-Texturen ${stats.surfaceCount} · wartend ${stats.waitingTextures}\n` +
      `Texturcache ${(stats.surfaceBytes / 1048576).toFixed(1)} / 80 MiB`;
  }

  destroy(): void {
    this.running = false;
    cancelAnimationFrame(this.frame);
    this.panel?.remove();
    this.panel = null;
    this.readout = null;
  }
}
