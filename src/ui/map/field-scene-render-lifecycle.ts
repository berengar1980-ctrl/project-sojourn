/** Coalesce asynchronous image callbacks; no rendering after a scene is unmounted. */
export class FieldSceneRenderLifecycle {
  private frame: number | null = null;
  private disposed = false;

  constructor(private readonly draw: () => void) {}

  get destroyed(): boolean {
    return this.disposed;
  }

  requestRedraw = (): void => {
    if (this.disposed || this.frame !== null) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      if (!this.disposed) this.draw();
    });
  };

  destroy(): void {
    this.disposed = true;
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
  }
}
