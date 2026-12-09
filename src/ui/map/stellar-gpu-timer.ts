interface TimerExtension {
  readonly TIME_ELAPSED_EXT: number;
  readonly GPU_DISJOINT_EXT: number;
  readonly QUERY_RESULT_AVAILABLE_EXT: number;
  readonly QUERY_RESULT_EXT: number;
  createQueryEXT(): object | null;
  beginQueryEXT(target: number, query: object): void;
  endQueryEXT(target: number): void;
  getQueryObjectEXT(query: object, parameter: number): unknown;
  deleteQueryEXT(query: object): void;
}

/** Never wait for the GPU. Poll only queries that have already completed. */
export class StellarGpuTimer {
  private readonly extension: TimerExtension | null;
  private pending: object | null = null;
  milliseconds: number | null = null;
  private startedAt = 0;
  sample = 0;

  get busy(): boolean {
    return this.pending !== null;
  }

  constructor(private readonly gl: WebGLRenderingContext) {
    this.extension = gl.getExtension('EXT_disjoint_timer_query') as TimerExtension | null;
  }

  poll(): void {
    const ext = this.extension;
    const query = this.pending;
    if (!ext || !query) return;
    if (this.gl.getParameter(ext.GPU_DISJOINT_EXT) || performance.now() - this.startedAt > 250) {
      this.milliseconds = null;
      this.destroy();
    } else if (ext.getQueryObjectEXT(query, ext.QUERY_RESULT_AVAILABLE_EXT)) {
      const result = ext.getQueryObjectEXT(query, ext.QUERY_RESULT_EXT);
      this.milliseconds = typeof result === 'number' ? result / 1e6 : null;
      this.sample += 1;
      this.destroy();
    }
  }

  begin(): boolean {
    const ext = this.extension;
    if (!ext || this.pending) return false;
    this.pending = ext.createQueryEXT();
    if (!this.pending) return false;
    this.startedAt = performance.now();
    ext.beginQueryEXT(ext.TIME_ELAPSED_EXT, this.pending);
    return true;
  }

  end(): void {
    this.extension?.endQueryEXT(this.extension.TIME_ELAPSED_EXT);
  }

  destroy(): void {
    if (this.pending) this.extension?.deleteQueryEXT(this.pending);
    this.pending = null;
  }
}
