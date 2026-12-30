/** Shared cached density textures for diffuse world particles. */
type WispKind = 'dust' | 'smoke' | 'wreck' | 'wreck-gas-blue' | 'wreck-gas-green';

const WISP_VARIANTS = 6;
const WISP_RESOLUTION = 96;
const wispSprites = new Map<WispKind, HTMLCanvasElement[]>();
const PALETTES = {
  dust: {
    red: 155,
    green: 133,
    blue: 111,
    redRange: 26,
    greenRange: 22,
    blueRange: 19,
    edge: 1.6,
    opacity: 0.82,
  },
  wreck: {
    red: 87,
    green: 91,
    blue: 96,
    redRange: 24,
    greenRange: 24,
    blueRange: 26,
    edge: 1.6,
    opacity: 0.72,
  },
  'wreck-gas-blue': {
    red: 72,
    green: 145,
    blue: 185,
    redRange: 44,
    greenRange: 43,
    blueRange: 38,
    edge: 1.45,
    opacity: 1.15,
  },
  'wreck-gas-green': {
    red: 79,
    green: 155,
    blue: 106,
    redRange: 47,
    greenRange: 43,
    blueRange: 39,
    edge: 1.45,
    opacity: 1.15,
  },
  smoke: {
    red: 58,
    green: 61,
    blue: 65,
    redRange: 104,
    greenRange: 98,
    blueRange: 93,
    edge: 1.35,
    opacity: 1.4,
  },
} as const;

// A separate spatial hash for smooth, seed-dependent density noise.
export function dustNoiseHash(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = dustNoiseHash(ix, iy, seed);
  const b = dustNoiseHash(ix + 1, iy, seed);
  const c = dustNoiseHash(ix, iy + 1, seed);
  const d = dustNoiseHash(ix + 1, iy + 1, seed);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

/** Cache small, irregular translucent density patches, never a complete cloud. */
export function getWispSprites(kind: WispKind): HTMLCanvasElement[] {
  if (typeof document === 'undefined') return [];
  const cached = wispSprites.get(kind);
  if (cached) return cached;
  const sprites: HTMLCanvasElement[] = [];
  const palette = PALETTES[kind];
  for (let variant = 0; variant < WISP_VARIANTS; variant++) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = WISP_RESOLUTION;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const image = ctx.createImageData(WISP_RESOLUTION, WISP_RESOLUTION);
      for (let y = 0; y < WISP_RESOLUTION; y++) {
        for (let x = 0; x < WISP_RESOLUTION; x++) {
          const nx = ((x + 0.5) / WISP_RESOLUTION) * 2 - 1;
          const ny = ((y + 0.5) / WISP_RESOLUTION) * 2 - 1;
          const edge = Math.max(0, 1 - nx * nx - ny * ny);
          const seed = variant + 1;
          const warp = smoothNoise(nx * 2 + 8, ny * 2 + 8, seed + 31) - 0.5;
          const noise =
            smoothNoise(nx * 3 + warp * 1.2 + 8, ny * 3 + 8, seed) * 0.58 +
            smoothNoise(nx * 7 + 4, ny * 7 + warp + 4, seed + 11) * 0.28 +
            smoothNoise(nx * 15 + 16, ny * 15 + 16, seed + 23) * 0.14;
          const density = Math.pow(Math.max(0, (noise - 0.18) / 0.82), 1.25);
          const index = (y * WISP_RESOLUTION + x) * 4;
          image.data[index] = palette.red + noise * palette.redRange;
          image.data[index + 1] = palette.green + noise * palette.greenRange;
          image.data[index + 2] = palette.blue + noise * palette.blueRange;
          image.data[index + 3] = 255 * Math.pow(edge, palette.edge) * density * palette.opacity;
        }
      }
      ctx.putImageData(image, 0, 0);
    }
    sprites.push(canvas);
  }
  wispSprites.set(kind, sprites);
  return sprites;
}

/** A rotated rectangle fits inside this circle. Check physical canvas bounds
 * using the full current transform (including cinematic roll and HiDPI). */
export function wispVisibility(
  ctx: CanvasRenderingContext2D
): (point: { readonly x: number; readonly y: number }, radius: number) => boolean {
  if (
    typeof ctx.getTransform !== 'function' ||
    ctx.globalCompositeOperation !== 'source-over' ||
    ctx.filter !== 'none' ||
    ctx.shadowBlur !== 0 ||
    ctx.shadowOffsetX !== 0 ||
    ctx.shadowOffsetY !== 0
  ) {
    return () => true;
  }
  const { a, b, c, d, e, f } = ctx.getTransform();
  const scaleX = Math.hypot(a, c);
  const scaleY = Math.hypot(b, d);
  const { width, height } = ctx.canvas;
  return (point, radius) => {
    const x = point.x * a + point.y * c + e;
    const y = point.x * b + point.y * d + f;
    const rx = radius * scaleX + 2;
    const ry = radius * scaleY + 2;
    return x + rx >= 0 && y + ry >= 0 && x - rx <= width && y - ry <= height;
  };
}
