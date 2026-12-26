type Point = { readonly x: number; readonly y: number };
type Project = (point: Point) => Point;

const TAU = Math.PI * 2;
const WISP_COUNT = 22;
const WISP_VARIANTS = 6;
const WISP_RESOLUTION = 96;
let wispSprites: HTMLCanvasElement[] | undefined;

function random(seed: number): number {
  return (Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0) / 4294967296;
}

// A separate spatial hash for smooth, seed-dependent density noise.
function dustNoiseHash(x: number, y: number, seed: number): number {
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
function getWispSprites(): HTMLCanvasElement[] {
  if (wispSprites) return wispSprites;
  wispSprites = [];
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
          image.data[index] = 155 + noise * 26;
          image.data[index + 1] = 133 + noise * 22;
          image.data[index + 2] = 111 + noise * 19;
          image.data[index + 3] = 255 * Math.pow(edge, 1.6) * density * 0.82;
        }
      }
      ctx.putImageData(image, 0, 0);
    }
    wispSprites.push(canvas);
  }
  return wispSprites;
}

export function drawDustCloud(
  ctx: CanvasRenderingContext2D,
  point: Point,
  radius: number,
  angle: number,
  opacity: number,
  time = performance.now() / 1000,
  seed = 0
): void {
  if (radius < 1 || opacity <= 0) return;
  const sprites = getWispSprites();
  const baseAlpha = ctx.globalAlpha * Math.min(1, opacity);
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.rotate(angle);
  for (let i = 0; i < WISP_COUNT; i++) {
    const key = seed + i * 137;
    const sample = (channel: number): number => dustNoiseHash(i, channel, key);
    const bearing = sample(1) * TAU;
    const distance = Math.sqrt(sample(2)) * 0.78;
    const phase = sample(3) * TAU;
    const speed = 0.11 + sample(4) * 0.24;
    const flow = time * speed + phase;
    // Each patch follows a different slowly changing eddy instead of the
    // whole cloud rotating intact. Unequal frequencies prevent synchronized looping.
    const x =
      Math.cos(bearing) * distance + Math.sin(flow) * 0.24 + Math.cos(flow * 0.57 + bearing) * 0.12;
    const y =
      Math.sin(bearing) * distance * 0.59 +
      Math.cos(flow * 0.83 + bearing) * 0.19 +
      Math.sin(flow * 0.49) * 0.09;
    const swell = 0.87 + Math.sin(flow * 0.71 + phase) * 0.19;
    const size = radius * (0.32 + sample(5) * 0.42) * swell;
    const thickness = size * (0.45 + sample(6) * 0.36);
    const density = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(flow * 0.63 + bearing));
    const sprite = sprites[Math.floor(sample(7) * sprites.length)];
    if (!sprite) continue;
    ctx.save();
    ctx.translate(x * radius, y * radius);
    ctx.rotate(bearing * 0.5 + Math.sin(flow * 0.8) * 0.65);
    ctx.globalAlpha = baseAlpha * density;
    ctx.drawImage(sprite, -size, -thickness, size * 2, thickness * 2);
    ctx.restore();
  }
  ctx.restore();
}

export function drawFieldDust(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  worldWidth: number,
  worldHeight: number,
  project: Project,
  scale: number,
  seed: number,
  time: number,
  density: number,
  foreground = false
): void {
  const count = Math.round(14 * density);
  for (let i = 0; i < count; i++) {
    const key = seed + i * 137;
    const x = random(key + 11) * worldWidth;
    const y = random(key + 27) * worldHeight;
    const point = project({
      x: x + Math.sin(time * 0.012 + i) * worldWidth * 0.015,
      y: y + Math.cos(time * 0.009 + i) * worldHeight * 0.015,
    });
    const radius = Math.min(worldWidth, worldHeight) * (0.055 + random(key + 43) * 0.07) * scale;
    // Account for wisps drifting outside the nominal cloud radius.
    const extent = radius * 2;
    if (
      point.x + extent < 0 ||
      point.y + extent < 0 ||
      point.x - extent > width ||
      point.y - extent > height
    )
      continue;
    // Near and far layers share the same world location, not the same density pattern.
    drawDustCloud(
      ctx,
      point,
      radius,
      random(key + 71) * Math.PI,
      foreground ? 0.48 : 0.7,
      time,
      key + (foreground ? 19781 : 0)
    );
  }
}

/** Irregular, separated gas filaments with fading ends. */
export function drawAsteroidGas(
  ctx: CanvasRenderingContext2D,
  id: string,
  point: Point,
  radius: number,
  rotation: number,
  time: number
): void {
  let seed = 0;
  for (let i = 0; i < id.length; i++) seed = (Math.imul(seed, 31) + id.charCodeAt(i)) | 0;
  if (random(seed) > 0.16 || radius < 5) return;
  const angle = rotation + random(seed + 13) * Math.PI * 2;
  ctx.save();
  ctx.translate(
    point.x + Math.cos(angle) * radius * 0.86,
    point.y + Math.sin(angle) * radius * 0.86
  );
  ctx.rotate(angle);
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const phase = (((time * (0.32 + i * 0.018) + random(seed + i * 37)) % 1) + 1) % 1;
    const start = radius * phase * 1.65;
    const length = radius * (0.25 + random(seed + i * 51) * 0.6);
    const bend = Math.sin(time * 0.8 + i * 2.3) * radius * 0.17 * phase;
    const spread = (i - 3) * radius * 0.035 * (1 + phase);
    const gradient = ctx.createLinearGradient(start, 0, start + length, 0);
    gradient.addColorStop(0, 'rgba(170,215,225,0)');
    gradient.addColorStop(0.35, 'rgba(170,215,225,0.25)');
    gradient.addColorStop(1, 'rgba(170,215,225,0)');
    ctx.globalAlpha = (1 - phase) * 0.85;
    ctx.strokeStyle = gradient;
    ctx.lineWidth = Math.max(0.6, radius * (0.025 + phase * 0.045));
    ctx.beginPath();
    ctx.moveTo(start, spread);
    ctx.bezierCurveTo(
      start + length * 0.3,
      spread + bend,
      start + length * 0.7,
      spread - bend,
      start + length,
      spread + bend * 0.5
    );
    ctx.stroke();
  }
  ctx.restore();
}
