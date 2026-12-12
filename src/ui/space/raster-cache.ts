/** LRU budget for owned RGBA canvases. Bytes are an estimate, not GPU allocation telemetry. */
export class RasterCache<T extends { readonly canvas: HTMLCanvasElement }> {
  private readonly entries = new Map<string, { value: T; bytes: number }>();
  private used = 0;

  constructor(
    private readonly byteLimit: number,
    private readonly entryLimit: number
  ) {}

  get bytes(): number {
    return this.used;
  }

  get size(): number {
    return this.entries.size;
  }

  get(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T): boolean {
    const bytes = value.canvas.width * value.canvas.height * 4;
    this.delete(key);
    if (bytes > this.byteLimit) return false;
    while (this.used + bytes > this.byteLimit || this.size >= this.entryLimit) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.delete(oldest);
    }
    this.entries.set(key, { value, bytes });
    this.used += bytes;
    return true;
  }

  delete(key: string): void {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.used -= entry.bytes;
    this.entries.delete(key);
  }

  clear(): void {
    for (const { value } of this.entries.values()) {
      value.canvas.width = 0;
      value.canvas.height = 0;
    }
    this.entries.clear();
    this.used = 0;
  }
}
