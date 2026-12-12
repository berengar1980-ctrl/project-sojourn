import type { PlanetBiome, WorldPoint } from '../../core/world-types';
import { mapBackgroundSeed } from './map-visual-scale';
import { packStellarTiles, StellarRenderBudget, type StellarTile } from './stellar-render-budget';
import type { SpaceBackgroundView } from '../space/space-background-renderer';
import { StellarBackgroundCache } from './stellar-background-cache';
import { RasterCache } from '../space/raster-cache';
import { ShipLightingCache } from '../ships/ship-lighting-cache';
import { StellarWorkScheduler } from './stellar-work-scheduler';
import { StellarGpuTimer } from './stellar-gpu-timer';
import { StellarFrameLoop } from './stellar-frame-loop';
import { StellarStationCache, type StationCacheOptions } from './stellar-station-cache';
import { stellarBakeFragmentShader } from './stellar-material-shaders';
import { StellarSurfaceTextures, type StellarSurfaceRequest } from './stellar-surface-textures';
import { stellarShaderConstants } from './stellar-shader-constants';
import { stellarFragmentShader, stellarVertexShader } from './stellar-3d-shaders';

const bodyKinds: Readonly<Record<PlanetBiome, number>> = {
  temperate: 1,
  desert: 2,
  ice: 3,
  scorched: 4,
  barren: 5,
  'gas-giant': 6,
};
const MAX_RESOLUTION = 768;
const BODY_CACHE_BYTES = 32 * 1024 * 1024;
const ATLAS_EXTENT = 2048;

interface CachedBody {
  readonly canvas: HTMLCanvasElement;
  readonly stamp: string;
}

export interface BodyDrawOptions {
  readonly id: string;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly biome: PlanetBiome | 'star';
  readonly center: WorldPoint;
  readonly radius: number;
  readonly light: WorldPoint;
  readonly yaw: number;
  readonly tilt: number;
  readonly time: number;
  readonly colorCore?: string;
  readonly colorCorona?: string;
}

interface RenderJob {
  readonly options: BodyDrawOptions;
  readonly extent: number;
  readonly size: number;
  readonly stamp: string;
  readonly lightX: number;
  readonly lightY: number;
  readonly sampleTime: number;
}

function surfaceRequest(body: BodyDrawOptions): StellarSurfaceRequest | null {
  if (body.biome === 'star') return null;
  return {
    id: body.id,
    kind: bodyKinds[body.biome],
    seed: mapBackgroundSeed(body.id) / 4294967296,
  };
}

function rgb(color: string | undefined, fallback: readonly [number, number, number]) {
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return fallback;
  const value = Number.parseInt(color.slice(1), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255] as const;
}

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Unable to allocate stellar shader.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(message ?? 'Stellar shader compilation failed.');
  }
  return shader;
}

function createProgram(
  gl: WebGLRenderingContext,
  fragmentSource = stellarFragmentShader
): WebGLProgram {
  const vertex = compile(gl, gl.VERTEX_SHADER, stellarVertexShader);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  if (!program) throw new Error('Unable to allocate stellar program.');
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.bindAttribLocation(program, 0, 'aPosition');
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(message ?? 'Stellar program linking failed.');
  }
  return program;
}

/** Independent WebGL body painter. Shared map code owns placement, interaction and overlays. */
export class Stellar3dRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGLRenderingContext;
  private readonly program: WebGLProgram;
  private readonly vertices: WebGLBuffer;
  private readonly textures: StellarSurfaceTextures;
  private bakeTurn = true;
  private waitingTextures = 0;
  private readonly uniforms = new Map<string, WebGLUniformLocation | null>();
  private readonly bodyCache = new RasterCache<CachedBody>(BODY_CACHE_BYTES, 96);
  readonly shipLighting = new ShipLightingCache();
  private readonly scheduler = new StellarWorkScheduler();
  private timedPixels = 0;
  private lastGpuSample = 0;
  private deferred = 0;
  readonly budget = new StellarRenderBudget();
  private readonly frameLoop = new StellarFrameLoop(this.budget);
  private readonly stations = new StellarStationCache();
  private readonly background = new StellarBackgroundCache();
  private readonly gpuTimer: StellarGpuTimer;
  private readonly staging = document.createElement('canvas');
  private readonly prepared = new Map<string, RenderJob>();
  private atlasExtent = ATLAS_EXTENT;
  private rendered = 0;
  private copies = 0;
  private visible = 0;
  private locations = 0;
  private ships = 0;

  static create(): Stellar3dRenderer | null {
    try {
      return new Stellar3dRenderer();
    } catch (error) {
      console.warn('Stellar renderer unavailable:', error);
      return null;
    }
  }

  private constructor() {
    this.canvas = document.createElement('canvas');
    const gl = this.canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error('WebGL unavailable.');
    this.gl = gl;
    this.gpuTimer = new StellarGpuTimer(gl);
    const limits = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
    const maximumWidth = limits[0] ?? ATLAS_EXTENT;
    const maximumHeight = limits[1] ?? ATLAS_EXTENT;
    this.atlasExtent = Math.min(ATLAS_EXTENT, maximumWidth, maximumHeight);
    this.canvas.width = this.atlasExtent;
    this.canvas.height = this.atlasExtent;
    this.program = createProgram(gl);
    this.textures = new StellarSurfaceTextures(gl, createProgram(gl, stellarBakeFragmentShader));
    const vertices = gl.createBuffer();
    if (!vertices) throw new Error('Unable to allocate stellar vertices.');
    this.vertices = vertices;
    gl.useProgram(this.program);
    gl.uniform1i(this.uniform('uSurface'), 0);
    gl.uniform1i(this.uniform('uClouds'), 1);
    this.textures.bindNeutral();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(this.program, 'aPosition');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.SCISSOR_TEST);
  }

  get available(): boolean {
    return !this.gl.isContextLost();
  }

  get statistics() {
    return {
      visible: this.visible,
      rendered: this.rendered,
      copies: this.copies,
      locations: this.locations,
      ships: this.ships,
      gpuMs: this.gpuTimer.milliseconds,
      deferred: this.deferred,
      surfaceBytes: this.textures.bytes,
      surfaceCount: this.textures.readyCount,
      waitingTextures: this.waitingTextures,
      cacheBytes: this.bodyCache.bytes + this.stations.bytes + this.shipLighting.bytes,
    };
  }

  start(canvas: HTMLCanvasElement, render: () => void): void {
    this.frameLoop.start(canvas, render, () => this.statistics);
  }

  markLocation(): void {
    this.locations += 1;
  }

  countVisibleShips(
    contacts: readonly { x: number; y: number; radius: number }[],
    width: number,
    height: number
  ): void {
    this.ships = contacts.filter(
      ({ x, y, radius }) =>
        x + radius >= 0 && y + radius >= 0 && x - radius <= width && y - radius <= height
    ).length;
  }

  drawBackground(
    target: CanvasRenderingContext2D,
    view: SpaceBackgroundView,
    seed: number
  ): boolean {
    return this.background.draw(target, view, seed, this.budget.animationMultiplier);
  }

  drawStation(target: CanvasRenderingContext2D, options: StationCacheOptions): boolean {
    return this.stations.draw(target, options, this.budget.stationLayers);
  }

  prepare(bodies: readonly BodyDrawOptions[]): void {
    this.prepared.clear();
    this.rendered = 0;
    this.copies = 0;
    this.visible = 0;
    this.locations = 0;
    if (!this.available) return;
    this.gpuTimer.poll();
    this.observeGpuSample();
    const jobs: RenderJob[] = [];
    const requests: { request: StellarSurfaceRequest; size: number }[] = [];
    this.waitingTextures = 0;
    for (const body of bodies) {
      const job = this.createJob(body);
      if (!job) continue;
      this.visible += 1;
      this.prepared.set(body.id, job);
      const request = surfaceRequest(body);
      if (request && !this.textures.has(request)) {
        if (this.textures.canBake(request)) {
          this.waitingTextures += 1;
          requests.push({ request, size: job.size });
        }
        continue;
      }
      if (this.bodyCache.get(body.id)?.stamp !== job.stamp) jobs.push(job);
    }
    const pending = requests.sort((a, b) => b.size - a.size).map(({ request }) => request);
    this.scheduleJobs(jobs, pending);
  }

  private observeGpuSample(): void {
    if (this.gpuTimer.sample === this.lastGpuSample) return;
    this.lastGpuSample = this.gpuTimer.sample;
    const milliseconds = this.gpuTimer.milliseconds;
    if (milliseconds === null) return;
    if (this.timedPixels > 0) this.scheduler.observe(this.timedPixels, milliseconds);
    else this.textures.observe(milliseconds);
  }

  private scheduleJobs(
    jobs: readonly RenderJob[],
    pending: readonly StellarSurfaceRequest[]
  ): void {
    if (
      !this.gpuTimer.busy &&
      this.textures.needsWork(pending) &&
      (this.bakeTurn || jobs.length === 0)
    ) {
      this.bakeTurn = false;
      this.deferred = jobs.length;
      this.bakeSurface(pending);
      return;
    }
    if (!this.gpuTimer.busy) this.bakeTurn = true;
    const work = jobs.map((job) => ({
      id: job.options.id,
      pixels: job.size * job.size,
      cold: !this.bodyCache.get(job.options.id),
      job,
    }));
    const selected = this.scheduler.select(work, this.gpuTimer.busy);
    this.deferred = jobs.length - selected.length;
    const timed = selected.length > 0 && this.gpuTimer.begin();
    const start = performance.now();
    const pixels = selected.reduce((sum, item) => sum + item.pixels, 0);
    if (timed) this.timedPixels = pixels;
    try {
      this.renderJobs(selected.map((item) => item.job));
    } finally {
      if (timed) this.gpuTimer.end();
      else if (pixels > 0) this.scheduler.observe(pixels, performance.now() - start);
    }
  }

  private bakeSurface(pending: readonly StellarSurfaceRequest[]): void {
    const timed = this.gpuTimer.begin();
    if (timed) this.timedPixels = 0;
    try {
      this.textures.step(pending);
    } finally {
      this.gl.useProgram(this.program);
      if (timed) this.gpuTimer.end();
    }
  }

  draw(target: CanvasRenderingContext2D, options: BodyDrawOptions): boolean {
    if (!this.available) return false;
    const job = this.prepared.get(options.id) ?? this.createJob(options);
    if (!job) return true;
    const image = this.bodyCache.get(options.id)?.canvas;
    if (!image) return false;
    const half = options.radius * job.extent;
    target.drawImage(image, options.center.x - half, options.center.y - half, half * 2, half * 2);
    return true;
  }

  private createJob(options: BodyDrawOptions): RenderJob | null {
    const { center, radius, biome, id, light, yaw, tilt, time } = options;
    const extent = biome === 'star' ? 2.5 : 1.15;
    const half = radius * extent;
    if (
      center.x + half < 0 ||
      center.y + half < 0 ||
      center.x - half > options.viewportWidth ||
      center.y - half > options.viewportHeight
    ) {
      return null;
    }
    const size = Math.min(
      MAX_RESOLUTION,
      this.atlasExtent,
      Math.max(24, Math.ceil((half * 2 * this.budget.resolutionScale) / 8) * 8)
    );
    const length = Math.hypot(light.x, light.y) || 1;
    const lightX = light.x / length;
    const lightY = light.y / length;
    const planetStep = Math.ceil(half * 3) < 64 ? 0.5 : 0.125;
    const baseStep = biome === 'star' ? 0.05 : planetStep;
    const animationStep = baseStep * this.budget.animationMultiplier;
    const phase = (mapBackgroundSeed(id) % 1000) / 1000;
    const tick = Math.floor(time / animationStep + phase);
    const sampleTime = (tick - phase) * animationStep;
    const stamp = [
      biome,
      size,
      yaw,
      tilt,
      lightX,
      lightY,
      sampleTime,
      options.colorCore,
      options.colorCorona,
    ].join(':');
    return { options, extent, size, stamp, lightX, lightY, sampleTime };
  }

  private renderJobs(jobs: readonly RenderJob[]): void {
    let index = 0;
    for (const page of packStellarTiles(
      jobs.map((job) => job.size),
      this.atlasExtent
    )) {
      const width = Math.max(...page.map((tile) => tile.x + tile.size));
      const height = Math.max(...page.map((tile) => tile.y + tile.size));
      if (this.staging.width < width) this.staging.width = width;
      if (this.staging.height < height) this.staging.height = height;
      const staging = this.staging.getContext('2d');
      if (!staging) return;
      const batch = jobs.slice(index, index + page.length);
      index += page.length;
      for (const [offset, tile] of page.entries()) {
        const job = batch[offset]!;
        this.renderBody(job, tile);
        this.rendered += 1;
      }
      // One WebGL-to-Canvas transfer per atlas page, not one per planet.
      staging.clearRect(0, 0, width, height);
      const sourceY = this.atlasExtent - height;
      staging.drawImage(this.canvas, 0, sourceY, width, height, 0, 0, width, height);
      this.copies += 1;
      for (const [offset, tile] of page.entries()) {
        this.cacheTile(batch[offset]!, tile, height);
      }
    }
  }

  private cacheTile(job: RenderJob, tile: StellarTile, pageHeight: number): void {
    const id = job.options.id;
    const canvas = this.bodyCache.get(id)?.canvas ?? document.createElement('canvas');
    this.bodyCache.delete(id);
    if (canvas.width !== tile.size) canvas.width = tile.size;
    if (canvas.height !== tile.size) canvas.height = tile.size;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, tile.size, tile.size);
    context.drawImage(
      this.staging,
      tile.x,
      pageHeight - tile.y - tile.size,
      tile.size,
      tile.size,
      0,
      0,
      tile.size,
      tile.size
    );
    this.bodyCache.set(id, { canvas, stamp: job.stamp });
  }

  private renderBody(job: RenderJob, tile: StellarTile): void {
    const { options, extent, lightX, lightY, sampleTime } = job;
    const { id, biome, yaw, tilt } = options;
    const { x, y, size } = tile;
    const gl = this.gl;
    const uniform = (name: string) => this.uniform(name);
    const request = surfaceRequest(options);
    if (request) this.textures.bind(request);
    else this.textures.bindNeutral();
    gl.viewport(x, y, size, size);
    gl.scissor(x, y, size, size);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform3f(uniform('uLight'), lightX, lightY, 0);
    const seed = mapBackgroundSeed(id) / 4294967296;
    const constants = stellarShaderConstants(yaw, tilt, sampleTime, seed, lightX, lightY);
    gl.uniform4f(uniform('uCameraTrig'), ...constants.camera);
    gl.uniform4f(uniform('uSpinTrig'), ...constants.spin);
    gl.uniform3f(uniform('uHalfVector'), ...constants.halfVector);
    gl.uniform1f(uniform('uTime'), sampleTime);
    gl.uniform1f(uniform('uKind'), biome === 'star' ? 0 : bodyKinds[biome]);
    gl.uniform1f(uniform('uExtent'), extent);
    gl.uniform3f(uniform('uColorCore'), ...rgb(options.colorCore, [1, 0.96, 0.78]));
    gl.uniform3f(uniform('uColorCorona'), ...rgb(options.colorCorona, [0.94, 0.65, 0.29]));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private uniform(name: string): WebGLUniformLocation | null {
    if (!this.uniforms.has(name)) {
      this.uniforms.set(name, this.gl.getUniformLocation(this.program, name));
    }
    return this.uniforms.get(name) ?? null;
  }

  destroy(): void {
    this.frameLoop.destroy();
    this.gpuTimer.destroy();
    this.stations.destroy();
    this.background.destroy();
    this.textures.destroy();
    this.bodyCache.clear();
    this.shipLighting.clear();
    this.prepared.clear();
    this.gl.deleteBuffer(this.vertices);
    this.gl.deleteProgram(this.program);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    this.canvas.width = 0;
    this.canvas.height = 0;
    this.staging.width = 0;
    this.staging.height = 0;
  }
}
