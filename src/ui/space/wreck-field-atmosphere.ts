import { dustNoiseHash, getWispSprites } from './wisp-textures';

type Point = { readonly x: number; readonly y: number };
type Project = (point: Point) => Point;

export const WRECK_FRAGMENT_CELL_LIMIT = 72;
const FRAGMENTS_PER_CELL = 3;
const HAZE_SIZE = 384;
const TILE = 12;
const VARIANTS = 6;
let hazeTexture: HTMLCanvasElement | undefined;
let fragmentAtlas: HTMLCanvasElement | undefined;

/** Recognize pre-existing scrap, never a wreck created by the current fight. */
export function isWreckAtmosphereArena(
  bodies: readonly {
    readonly kind: 'resource' | 'debris';
    readonly debrisVariant?: unknown;
    readonly sectionVariant?: unknown;
    readonly containerVariant?: unknown;
    readonly combatWreckVariant?: unknown;
    readonly destroyedShipId?: string;
  }[]
): boolean {
  const hasNaturalRock = bodies.some(
    (body) =>
      body.kind === 'resource' &&
      !body.debrisVariant &&
      !body.sectionVariant &&
      !body.containerVariant &&
      !body.combatWreckVariant
  );
  return (
    !hasNaturalRock &&
    bodies.some(
      (body) =>
        !body.destroyedShipId &&
        !body.combatWreckVariant &&
        Boolean(body.debrisVariant || body.sectionVariant || body.containerVariant)
    )
  );
}

/** Bounded, world-aligned visual grid. No particle objects are stored or simulated. */
export function wreckFragmentGrid(
  worldWidth: number,
  worldHeight: number,
  origin: Point,
  scale: number,
  width: number,
  height: number
): {
  cell: number;
  stride: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
} | null {
  if (
    !Number.isFinite(scale) ||
    !Number.isFinite(worldWidth) ||
    !Number.isFinite(worldHeight) ||
    scale <= 0 ||
    worldWidth <= 0 ||
    worldHeight <= 0 ||
    width <= 0 ||
    height <= 0
  )
    return null;
  const cell = Math.max(24, Math.min(58, Math.min(worldWidth, worldHeight) / 80));
  const padding = 32 + cell * scale;
  const left = Math.max(0, Math.floor((-padding - origin.x) / scale / cell));
  const top = Math.max(0, Math.floor((-padding - origin.y) / scale / cell));
  const right = Math.min(
    Math.ceil(worldWidth / cell) - 1,
    Math.ceil((width + padding - origin.x) / scale / cell)
  );
  const bottom = Math.min(
    Math.ceil(worldHeight / cell) - 1,
    Math.ceil((height + padding - origin.y) / scale / cell)
  );
  if (right < left || bottom < top) return null;
  let stride = 1;
  while (
    Math.ceil((right - left + 1) / stride) * Math.ceil((bottom - top + 1) / stride) >
    WRECK_FRAGMENT_CELL_LIMIT
  )
    stride *= 2;
  return { cell, stride, left, right, top, bottom };
}

function getHaze(): HTMLCanvasElement | undefined {
  if (hazeTexture || typeof document === 'undefined') return hazeTexture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = HAZE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  ctx.fillStyle = 'rgba(86, 89, 94, 0.17)';
  ctx.fillRect(0, 0, HAZE_SIZE, HAZE_SIZE);
  const wisps = getWispSprites('wreck');
  for (let i = 0; i < 16; i++) {
    const sprite = wisps[i % wisps.length];
    if (!sprite) continue;
    const x = ((i % 4) + 0.25 + dustNoiseHash(i, 1, 72) * 0.5) * 96;
    const y = (Math.floor(i / 4) + 0.25 + dustNoiseHash(i, 2, 72) * 0.5) * 96;
    ctx.globalAlpha = 0.19;
    ctx.drawImage(sprite, x - 100, y - 100, 200, 200);
  }
  hazeTexture = canvas;
  return canvas;
}

function getFragments(): HTMLCanvasElement | undefined {
  if (fragmentAtlas || typeof document === 'undefined') return fragmentAtlas;
  const canvas = document.createElement('canvas');
  canvas.width = TILE * VARIANTS;
  canvas.height = TILE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  for (let i = 0; i < VARIANTS; i++) {
    ctx.save();
    ctx.translate(i * TILE + TILE / 2, TILE / 2);
    ctx.rotate(i * 1.17);
    if (i < 4) {
      ctx.fillStyle = '#51565d';
      ctx.beginPath();
      ctx.moveTo(-5, -2);
      ctx.lineTo(1, -3.5);
      ctx.lineTo(5, i % 2 ? 2 : 0);
      ctx.lineTo(-1, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#999fa3';
      ctx.fillRect(-3.5, -2, 5, 1);
      ctx.fillStyle = '#292d34';
      ctx.fillRect(-1, 1, 3, 1);
    } else {
      // Tiny frozen coolant droplets, not large floating pools of liquid.
      ctx.fillStyle = '#6e858e';
      ctx.beginPath();
      ctx.ellipse(-1, 0, 3, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c2d4d8';
      ctx.fillRect(-2, -1.5, 2, 1.5);
      ctx.fillStyle = '#82969e';
      ctx.fillRect(3, 2, 2, 2);
    }
    ctx.restore();
  }
  fragmentAtlas = canvas;
  return canvas;
}

/** Screen-covering parallax veil, independent of the playable field boundary. */
function drawWreckHaze(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fieldCenter: Point
): void {
  // Overscan the diagonal so that even a rolled cinematic camera has no hard edge.
  const span = Math.hypot(width, height) * 1.25;
  const x = (width - span) / 2 + Math.tanh((fieldCenter.x - width / 2) / width) * span * 0.05;
  const y = (height - span) / 2 + Math.tanh((fieldCenter.y - height / 2) / height) * span * 0.05;
  const haze = getHaze();
  if (haze) {
    ctx.drawImage(haze, x, y, span, span);
  } else {
    ctx.fillStyle = 'rgba(86, 89, 94, 0.17)';
    ctx.fillRect(x, y, span, span);
  }
}

/** One cached haze texture and a hard-capped number of small decorative sprites. */
export function drawWreckFieldAtmosphere(
  ctx: CanvasRenderingContext2D,
  view: {
    width: number;
    height: number;
    worldWidth: number;
    worldHeight: number;
    project: Project;
    scale: number;
    seed: number;
    time: number;
  },
  displace: Project
): void {
  const { width, height, worldWidth, worldHeight, project, scale, seed, time } = view;
  const origin = project({ x: 0, y: 0 });
  if (width <= 0 || height <= 0) return;
  const baseAlpha = ctx.globalAlpha;
  ctx.save();
  drawWreckHaze(ctx, width, height, project({ x: worldWidth / 2, y: worldHeight / 2 }));
  const grid = wreckFragmentGrid(worldWidth, worldHeight, origin, scale, width, height);
  const atlas = grid ? getFragments() : undefined;
  if (!grid || !atlas) {
    ctx.restore();
    return;
  }
  const { cell, stride, left, right, top, bottom } = grid;
  for (let row = Math.ceil(top / stride) * stride; row <= bottom; row += stride) {
    for (let col = Math.ceil(left / stride) * stride; col <= right; col += stride) {
      for (let i = 0; i < FRAGMENTS_PER_CELL; i++) {
        const key = seed + i * 197;
        const phase = dustNoiseHash(col, row, key + 7) * Math.PI * 2;
        const x =
          (col + 0.12 + dustNoiseHash(col, row, key + 1) * 0.76) * cell +
          Math.sin(time * 0.16 + phase) * cell * 0.07;
        const y =
          (row + 0.12 + dustNoiseHash(col, row, key + 2) * 0.76) * cell +
          Math.cos(time * 0.11 + phase) * cell * 0.07;
        if (x < 0 || y < 0 || x > worldWidth || y > worldHeight) continue;
        const px = origin.x + x * scale;
        const py = origin.y + y * scale;
        if (px < -24 || py < -24 || px > width + 24 || py > height + 24) continue;
        const point = displace({ x: px, y: py });
        const variant = Math.floor(dustNoiseHash(col, row, key + 3) * VARIANTS);
        const size = Math.max(1.2, Math.min(7, (2 + dustNoiseHash(col, row, key + 4) * 5) * scale));
        ctx.globalAlpha = baseAlpha * (0.32 + dustNoiseHash(col, row, key + 5) * 0.38);
        ctx.drawImage(
          atlas,
          variant * TILE,
          0,
          TILE,
          TILE,
          point.x - size / 2,
          point.y - size / 2,
          size,
          size
        );
      }
    }
  }
  ctx.restore();
}

export function wreckEffectSeed(id: string | undefined, seed = 0): number {
  let hash = seed | 0;
  if (id) for (let i = 0; i < id.length; i++) hash = (Math.imul(hash, 31) + id.charCodeAt(i)) | 0;
  return hash >>> 0;
}

/** Four cached wisps form a narrow source and a slowly expanding free-space plume. */
function drawWreckGas(
  ctx: CanvasRenderingContext2D,
  radius: number,
  time: number,
  seed: number,
  baseAlpha: number
): void {
  const kind = Math.floor(seed / 7) % 2 === 0 ? 'wreck-gas-blue' : 'wreck-gas-green';
  const sprites = getWispSprites(kind);
  const jet = sprites[seed % 6];
  if (!jet) return;
  // A persistent narrow mouth keeps the escaping flow attached to the torn hull.
  ctx.globalAlpha = baseAlpha * (0.53 + Math.sin(time * 1.15 + (seed % 29)) * 0.12);
  ctx.drawImage(jet, radius * 0.56, -radius * 0.095, radius * 0.75, radius * 0.19);
  for (let i = 0; i < 3; i++) {
    const sprite = sprites[(seed + i + 1) % 6];
    if (!sprite) continue;
    const phase = (((time * 0.4 + i / 3 + (seed % 100) / 100) % 1) + 1) % 1;
    const x = radius * (0.85 + phase * 1.7);
    const length = radius * (0.28 + phase * 0.48);
    const spread = radius * (0.075 + phase * 0.28);
    const bend = Math.sin(time * 0.85 + phase * 5 + (seed % 19)) * radius * 0.14 * phase;
    ctx.globalAlpha = baseAlpha * (0.3 + Math.sin(phase * Math.PI) * 0.7) * (1 - phase) * 0.9;
    ctx.drawImage(sprite, x - length, bend - spread, length * 2, spread * 2);
  }
}

/** Time-analytic leaks and weak residual lights, only on larger visible wrecks. */
export function drawWreckResidualEffects(
  ctx: CanvasRenderingContext2D,
  radius: number,
  rotation: number,
  time: number,
  seed: number
): void {
  if (radius < 15 || seed % 7 > 1) return;
  const baseAlpha = ctx.globalAlpha;
  const angle = rotation + dustNoiseHash(seed, 1, 73) * Math.PI * 2;
  ctx.save();
  ctx.rotate(angle);
  if (seed % 7 === 0) {
    drawWreckGas(ctx, radius, time, seed, baseAlpha);
  } else {
    // Irregular low-frequency emergency beacon. No shadowBlur or per-frame gradient.
    const pulse = Math.sin(time * 2.4 + (seed % 31)) + Math.sin(time * 4.1 + (seed % 17));
    const size = Math.max(1, Math.min(3, radius * 0.035));
    ctx.globalAlpha = baseAlpha * (pulse > 0.65 ? 0.9 : 0.18);
    ctx.fillStyle = '#ad4540';
    ctx.fillRect(radius * 0.47, -size / 2, size, size);
    if (pulse > 1.2) {
      ctx.fillStyle = '#e4a181';
      ctx.fillRect(radius * 0.47, 0, size * 0.5, size * 0.5);
      if (pulse > 1.8) ctx.fillRect(radius * 0.52, -size, size * 0.45, size * 0.45);
    }
  }
  ctx.restore();
}
