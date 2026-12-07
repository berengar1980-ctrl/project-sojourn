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
const MAX_RESOLUTION = 384;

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

  static create(): Stellar3dRenderer | null {
    try {
      return new Stellar3dRenderer();
    } catch {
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
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );
    const position = gl.getAttribLocation(this.program, 'aPosition');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.clearColor(0, 0, 0, 0);
  }

  get available(): boolean {
    return !this.gl.isContextLost();
  }

  draw(target: CanvasRenderingContext2D, options: BodyDrawOptions): boolean {
    if (!this.available) return false;
    const { center, radius, biome, light, yaw, tilt, time, id } = options;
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
    const gl = this.gl;
    const uniform = (name: string) => this.uniform(name);
    const length = Math.hypot(light.x, light.y) || 1;
    gl.viewport(0, 0, size, size);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform3f(uniform('uLight'), light.x / length, light.y / length, 0);
    gl.uniform2f(uniform('uAngles'), yaw, tilt);
    gl.uniform1f(uniform('uTime'), time);
    gl.uniform1f(uniform('uSeed'), mapBackgroundSeed(id) / 4294967296);
    gl.uniform1f(uniform('uKind'), biome === 'star' ? 0 : bodyKinds[biome]);
    gl.uniform1f(uniform('uExtent'), extent);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    target.drawImage(
      this.canvas,
      0,
      MAX_RESOLUTION - size,
      size,
      size,
      center.x - half,
      center.y - half,
      half * 2,
      half * 2
    );
    return true;
  }

  private uniform(name: string): WebGLUniformLocation | null {
    if (!this.uniforms.has(name)) {
      this.uniforms.set(name, this.gl.getUniformLocation(this.program, name));
    }
    return this.uniforms.get(name) ?? null;
  }

  destroy(): void {
    this.gl.deleteBuffer(this.vertices);
    this.gl.deleteProgram(this.program);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
