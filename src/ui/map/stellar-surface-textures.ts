export const SURFACE_WIDTH = 1024;
export const SURFACE_HEIGHT = 512;
export const CLOUD_WIDTH = 512;
export const CLOUD_HEIGHT = 256;
export const SURFACE_CACHE_BYTES = 80 * 1024 * 1024;

export interface StellarSurfaceRequest {
  readonly id: string;
  readonly kind: number;
  readonly seed: number;
}

interface SurfaceEntry {
  readonly material: WebGLTexture;
  readonly clouds: WebGLTexture | null;
  readonly bytes: number;
}

interface PendingSurface {
  readonly key: string;
  readonly request: StellarSurfaceRequest;
  readonly entry: SurfaceEntry;
  row: number;
  cloud: boolean;
}

export function stellarSurfaceKey(request: StellarSurfaceRequest): string {
  return [request.id, request.kind, request.seed].join(':');
}

export function stellarSurfaceBytes(kind: number): number {
  const material = SURFACE_WIDTH * SURFACE_HEIGHT * 4;
  return material + (kind < 3.5 ? CLOUD_WIDTH * CLOUD_HEIGHT * 4 : 0);
}

/** Fixed-resolution spherical material maps, baked in bounded GPU slices. */
export class StellarSurfaceTextures {
  private readonly framebuffer: WebGLFramebuffer;
  private readonly neutral: WebGLTexture;
  private readonly entries = new Map<string, SurfaceEntry>();
  private readonly failed = new Set<string>();
  private pending: PendingSurface | null = null;
  private used = 0;
  private rows = 16;
  private lastRows = 16;
  private readonly seedUniform: WebGLUniformLocation | null;
  private readonly kindUniform: WebGLUniformLocation | null;
  private readonly cloudUniform: WebGLUniformLocation | null;

  constructor(
    private readonly gl: WebGLRenderingContext,
    private readonly program: WebGLProgram
  ) {
    const framebuffer = gl.createFramebuffer();
    if (!framebuffer) throw new Error('Unable to allocate stellar texture framebuffer.');
    this.framebuffer = framebuffer;
    const neutral = this.allocate(1, 1);
    if (!neutral) throw new Error('Unable to allocate stellar fallback texture.');
    this.neutral = neutral;
    this.seedUniform = gl.getUniformLocation(program, 'uSeed');
    this.kindUniform = gl.getUniformLocation(program, 'uKind');
    this.cloudUniform = gl.getUniformLocation(program, 'uBakeCloud');
  }

  get bytes(): number {
    return this.used + (this.pending?.entry.bytes ?? 0);
  }

  get readyCount(): number {
    return this.entries.size;
  }

  has(request: StellarSurfaceRequest): boolean {
    return this.entries.has(stellarSurfaceKey(request));
  }

  canBake(request: StellarSurfaceRequest): boolean {
    const key = stellarSurfaceKey(request);
    return !this.entries.has(key) && !this.failed.has(key);
  }

  needsWork(requests: readonly StellarSurfaceRequest[]): boolean {
    return this.pending !== null || requests.some((request) => this.canBake(request));
  }

  observe(milliseconds: number): void {
    if (!Number.isFinite(milliseconds) || milliseconds <= 0) return;
    const targetRows = Math.round((this.lastRows * 5) / milliseconds);
    this.rows = Math.max(4, Math.min(128, Math.round(this.rows * 0.6 + targetRows * 0.4)));
  }

  step(requests: readonly StellarSurfaceRequest[]): boolean {
    if (!this.pending) {
      const next = requests.find((request) => this.canBake(request));
      if (!next) return false;
      this.pending = this.createPending(next);
    }
    const task = this.pending;
    if (!task) return false;
    const gl = this.gl;
    const texture = task.cloud ? task.entry.clouds : task.entry.material;
    const width = task.cloud ? CLOUD_WIDTH : SURFACE_WIDTH;
    const height = task.cloud ? CLOUD_HEIGHT : SURFACE_HEIGHT;
    const rows = Math.min(this.rows, height - task.row);
    this.lastRows = rows;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    try {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        this.failPending(task);
        return false;
      }
      gl.useProgram(this.program);
      gl.viewport(0, 0, width, height);
      gl.scissor(0, task.row, width, rows);
      gl.uniform1f(this.seedUniform, task.request.seed);
      gl.uniform1f(this.kindUniform, task.request.kind);
      gl.uniform1f(this.cloudUniform, task.cloud ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      task.row += rows;
      if (task.row >= height) this.finishLayer(task);
      return true;
    } finally {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  }

  bind(request: StellarSurfaceRequest): boolean {
    const key = stellarSurfaceKey(request);
    const entry = this.entries.get(key);
    if (!entry) return false;
    this.entries.delete(key);
    this.entries.set(key, entry);
    this.bindPair(entry.material, entry.clouds ?? this.neutral);
    return true;
  }

  bindNeutral(): void {
    this.bindPair(this.neutral, this.neutral);
  }

  private bindPair(material: WebGLTexture, clouds: WebGLTexture): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, material);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, clouds);
    gl.activeTexture(gl.TEXTURE0);
  }

  private allocate(width: number, height: number): WebGLTexture | null {
    const gl = this.gl;
    const texture = gl.createTexture();
    if (!texture) return null;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  private createPending(request: StellarSurfaceRequest): PendingSurface | null {
    const key = stellarSurfaceKey(request);
    const bytes = stellarSurfaceBytes(request.kind);
    while (this.used + bytes > SURFACE_CACHE_BYTES) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      const entry = this.entries.get(oldest)!;
      this.release(entry);
      this.used -= entry.bytes;
      this.entries.delete(oldest);
    }
    const material = this.allocate(SURFACE_WIDTH, SURFACE_HEIGHT);
    const clouds = request.kind < 3.5 ? this.allocate(CLOUD_WIDTH, CLOUD_HEIGHT) : null;
    if (!material || (request.kind < 3.5 && !clouds)) {
      if (material) this.gl.deleteTexture(material);
      if (clouds) this.gl.deleteTexture(clouds);
      this.failed.add(key);
      return null;
    }
    return { key, request, entry: { material, clouds, bytes }, row: 0, cloud: false };
  }

  private finishLayer(task: PendingSurface): void {
    if (!task.cloud && task.entry.clouds) {
      task.cloud = true;
      task.row = 0;
      return;
    }
    this.entries.set(task.key, task.entry);
    this.used += task.entry.bytes;
    this.pending = null;
  }

  private failPending(task: PendingSurface): void {
    this.release(task.entry);
    this.failed.add(task.key);
    this.pending = null;
  }

  private release(entry: SurfaceEntry): void {
    this.gl.deleteTexture(entry.material);
    if (entry.clouds) this.gl.deleteTexture(entry.clouds);
  }

  destroy(): void {
    if (this.pending) this.release(this.pending.entry);
    for (const entry of this.entries.values()) this.release(entry);
    this.entries.clear();
    this.failed.clear();
    this.pending = null;
    this.used = 0;
    this.gl.deleteTexture(this.neutral);
    this.gl.deleteFramebuffer(this.framebuffer);
    this.gl.deleteProgram(this.program);
  }
}
