import type { PlanetBiome, WorldPoint } from '../../core/world-types';
import { mapBackgroundSeed } from './map-visual-scale';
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
const MAX_CACHED_BODIES = 96;

interface CachedBody {
  readonly canvas: HTMLCanvasElement;
  readonly stamp: string;
}

interface BodyDrawOptions {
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

function createProgram(gl: WebGLRenderingContext): WebGLProgram {
  const vertex = compile(gl, gl.VERTEX_SHADER, stellarVertexShader);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, stellarFragmentShader);
  const program = gl.createProgram();
  if (!program) throw new Error('Unable to allocate stellar program.');
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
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
  private readonly uniforms = new Map<string, WebGLUniformLocation | null>();
  private readonly bodyCache = new Map<string, CachedBody>();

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
    this.canvas.width = MAX_RESOLUTION;
    this.canvas.height = MAX_RESOLUTION;
    const gl = this.canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error('WebGL unavailable.');
    this.gl = gl;
    this.program = createProgram(gl);
    const vertices = gl.createBuffer();
    if (!vertices) throw new Error('Unable to allocate stellar vertices.');
    this.vertices = vertices;
    gl.useProgram(this.program);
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

  draw(target: CanvasRenderingContext2D, options: BodyDrawOptions): boolean {
    if (!this.available) return false;
    const { center, radius, biome } = options;
    const extent = biome === 'star' ? 2.5 : 1.15;
    const half = radius * extent;
    if (
      center.x + half < 0 ||
      center.y + half < 0 ||
      center.x - half > options.viewportWidth ||
      center.y - half > options.viewportHeight
    ) {
      return true;
    }
    const size = Math.min(MAX_RESOLUTION, Math.max(24, Math.ceil(half * 2 * 1.5)));
    const image = this.bodyImage(options, extent, size);
    if (!image) return false;
    target.drawImage(image, center.x - half, center.y - half, half * 2, half * 2);
    return true;
  }

  private bodyImage(
    options: BodyDrawOptions,
    extent: number,
    size: number
  ): HTMLCanvasElement | null {
    const { id, biome, light, yaw, tilt, time } = options;
    const length = Math.hypot(light.x, light.y) || 1;
    const lightX = light.x / length;
    const lightY = light.y / length;
    const animationStep = biome === 'star' ? 0.05 : size < 64 ? 0.5 : 0.125;
    // Spread refreshes of small bodies across frames rather than updating the sector at once.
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
      tick,
      options.colorCore,
      options.colorCorona,
    ].join(':');
    const previous = this.bodyCache.get(id);
    if (previous?.stamp === stamp) return previous.canvas;
    const canvas = previous?.canvas ?? document.createElement('canvas');
    if (canvas.width !== size) canvas.width = size;
    if (canvas.height !== size) canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) return null;
    this.renderBody(options, extent, size, lightX, lightY, sampleTime);
    context.clearRect(0, 0, size, size);
    context.drawImage(this.canvas, 0, MAX_RESOLUTION - size, size, size, 0, 0, size, size);
    this.bodyCache.delete(id);
    this.bodyCache.set(id, { canvas, stamp });
    if (this.bodyCache.size > MAX_CACHED_BODIES) {
      const oldest = this.bodyCache.keys().next().value;
      if (oldest !== undefined) this.bodyCache.delete(oldest);
    }
    return canvas;
  }

  private renderBody(
    options: BodyDrawOptions,
    extent: number,
    size: number,
    lightX: number,
    lightY: number,
    time: number
  ): void {
    const { id, biome, yaw, tilt } = options;
    const gl = this.gl;
    const uniform = (name: string) => this.uniform(name);
    gl.viewport(0, 0, size, size);
    gl.scissor(0, 0, size, size);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform3f(uniform('uLight'), lightX, lightY, 0);
    gl.uniform2f(uniform('uAngles'), yaw, tilt);
    gl.uniform1f(uniform('uTime'), time);
    gl.uniform1f(uniform('uSeed'), mapBackgroundSeed(id) / 4294967296);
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
    this.bodyCache.clear();
    this.gl.deleteBuffer(this.vertices);
    this.gl.deleteProgram(this.program);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
