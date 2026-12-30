import {
  dustWakeAppearance,
  FieldDustWake,
  hullDustDeflection,
  type DustShip,
  type FieldDustCloud,
} from './field-dust-wake';

import { dustNoiseHash, getWispSprites, wispVisibility } from './wisp-textures';
import { drawWreckFieldAtmosphere } from './wreck-field-atmosphere';

export type FieldAtmosphere = 'dust' | 'wreck';

type Point = { readonly x: number; readonly y: number };
type Project = (point: Point) => Point;

const TAU = Math.PI * 2;
const WISP_COUNT = 22;
function random(seed: number): number {
  return (Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0) / 4294967296;
}

export function drawDustCloud(
  ctx: CanvasRenderingContext2D,
  point: Point,
  radius: number,
  angle: number,
  opacity: number,
  time = performance.now() / 1000,
  seed = 0,
  displacement: readonly DustDisplacement[] = []
): void {
  if (radius < 1 || opacity <= 0) return;
  const sprites = getWispSprites('dust');
  const baseAlpha = ctx.globalAlpha * Math.min(1, opacity);
  ctx.save();
  const visible = wispVisibility(ctx);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  for (let i = 0; i < WISP_COUNT; i++) {
    const key = seed + i * 137;
    const sample = (channel: number): number => dustNoiseHash(i, channel, key);
    const bearing = sample(1) * TAU;
    const distance = Math.sqrt(sample(2)) * 0.78;
    const phase = sample(3) * TAU;
    const speed = 0.025 + sample(4) * 0.055;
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
    const center = displaceDust(
      {
        x: point.x + (x * c - y * s) * radius,
        y: point.y + (x * s + y * c) * radius,
      },
      displacement
    );
    if (!visible(center, Math.hypot(size, thickness))) continue;
    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate(angle + bearing * 0.5 + Math.sin(flow * 0.8) * 0.65);
    ctx.globalAlpha = baseAlpha * density;
    ctx.drawImage(sprite, -size, -thickness, size * 2, thickness * 2);
    ctx.restore();
  }
  ctx.restore();
}

interface DustDisplacement {
  readonly center: Point;
  readonly reach: number;
  readonly length: number;
  readonly cosine: number;
  readonly sine: number;
}

function displaceDust(point: Point, ships: readonly DustDisplacement[]): Point {
  let x = point.x;
  let y = point.y;
  for (const ship of ships) {
    const dx = point.x - ship.center.x;
    const dy = point.y - ship.center.y;
    if (Math.abs(dx) >= ship.reach || Math.abs(dy) >= ship.reach || ship.length <= 0) continue;
    const forward = (dx * ship.cosine + dy * ship.sine) / ship.length;
    const lateral = (-dx * ship.sine + dy * ship.cosine) / ship.length;
    const offset = hullDustDeflection(forward, lateral) * ship.length;
    x -= ship.sine * offset;
    y += ship.cosine * offset;
  }
  return { x, y };
}

interface ProjectedCloud {
  readonly cloud: FieldDustCloud;
  readonly point: Point;
  readonly radius: number;
  readonly nearby: readonly DustDisplacement[];
}

interface ProjectedPuff {
  readonly point: Point;
  readonly radius: number;
  readonly opacity: number;
  readonly angle: number;
  readonly seed: number;
}

interface DustFrame {
  readonly key: string;
  readonly wake: FieldDustWake;
  readonly clouds: readonly ProjectedCloud[];
  readonly puffs: readonly ProjectedPuff[];
  readonly time: number;
}

const dustFrames = new WeakMap<CanvasRenderingContext2D, DustFrame>();

function fieldClouds(
  worldWidth: number,
  worldHeight: number,
  seed: number,
  time: number,
  density: number
): FieldDustCloud[] {
  return Array.from({ length: Math.round(14 * density) }, (_, i) => {
    const key = seed + i * 137;
    return {
      position: {
        x: random(key + 11) * worldWidth + Math.sin(time * 0.004 + i) * worldWidth * 0.015,
        y: random(key + 27) * worldHeight + Math.cos(time * 0.003 + i) * worldHeight * 0.015,
      },
      radius: Math.min(worldWidth, worldHeight) * (0.055 + random(key + 43) * 0.07),
      angle: random(key + 71) * Math.PI,
      seed: key,
    };
  });
}

interface DustProjection {
  readonly project: Project;
  readonly scale: number;
  readonly width: number;
  readonly height: number;
}

function outsideFrame(point: Point, extent: number, view: DustProjection): boolean {
  return (
    point.x + extent < 0 ||
    point.y + extent < 0 ||
    point.x - extent > view.width ||
    point.y - extent > view.height
  );
}

function projectClouds(
  clouds: readonly FieldDustCloud[],
  ships: readonly DustDisplacement[],
  view: DustProjection
): ProjectedCloud[] {
  const result: ProjectedCloud[] = [];
  for (const cloud of clouds) {
    const point = view.project(cloud.position);
    const radius = cloud.radius * view.scale;
    const extent = radius * 2;
    if (outsideFrame(point, extent, view)) continue;
    const nearby = ships.filter(
      (ship) => Math.hypot(ship.center.x - point.x, ship.center.y - point.y) < extent + ship.reach
    );
    result.push({ cloud, point, radius, nearby });
  }
  return result;
}

function projectPuffs(
  wake: FieldDustWake,
  clouds: readonly FieldDustCloud[],
  time: number,
  view: DustProjection
): ProjectedPuff[] {
  const result: ProjectedPuff[] = [];
  for (const puff of wake.visiblePuffs()) {
    const age = Math.max(0, time - puff.born);
    const appearance = dustWakeAppearance(puff, age, clouds);
    const point = view.project(appearance.position);
    const radius = appearance.radius * view.scale;
    if (appearance.opacity <= 0 || radius < 1 || outsideFrame(point, radius * 2, view)) continue;
    result.push({
      point,
      radius,
      opacity: appearance.opacity,
      angle: puff.angle + Math.sin(puff.seed * 2.4) * 0.35,
      seed: puff.seed,
    });
  }
  return result;
}

function paintFieldDust(
  ctx: CanvasRenderingContext2D,
  frame: DustFrame,
  foreground: boolean
): void {
  for (const { cloud, point, radius, nearby } of frame.clouds) {
    drawDustCloud(
      ctx,
      point,
      radius,
      cloud.angle,
      foreground ? 0.92 : 0.7,
      frame.time,
      cloud.seed + (foreground ? 19781 : 0),
      nearby
    );
  }
  paintDustWake(ctx, frame, foreground);
}

function paintDustWake(ctx: CanvasRenderingContext2D, frame: DustFrame, foreground: boolean): void {
  const sprites = getWispSprites('dust');
  const baseAlpha = ctx.globalAlpha;
  for (const { point, radius, opacity, angle, seed } of frame.puffs) {
    const sprite = sprites[seed % sprites.length];
    if (!sprite) continue;
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.rotate(angle);
    ctx.globalAlpha = baseAlpha * opacity * (foreground ? 0.8 : 0.55);
    ctx.drawImage(sprite, -radius * 1.45, -radius * 0.7, radius * 2.9, radius * 1.4);
    ctx.restore();
  }
}

/** Start the shared field frame; both depth layers use exactly these world clouds. */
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
  ships: readonly DustShip[] = [],
  atmosphere: FieldAtmosphere = 'dust'
): void {
  const view = { project, scale, width, height };
  const displacement = ships.map((ship) => ({
    center: project(ship.position),
    reach: ship.nominalLengthMeters * scale * 1.25,
    length: ship.nominalLengthMeters * scale,
    cosine: Math.cos(ship.headingRadians),
    sine: Math.sin(ship.headingRadians),
  }));
  if (atmosphere === 'wreck') {
    // Never paint a stale dense foreground cloud after a scene/mode switch.
    dustFrames.delete(ctx);
    const nearby = displacement.filter((ship) => !outsideFrame(ship.center, ship.reach, view));
    drawWreckFieldAtmosphere(ctx, { ...view, worldWidth, worldHeight, seed, time }, (point) =>
      displaceDust(point, nearby)
    );
    return;
  }
  const key = seed + ':' + worldWidth + ':' + worldHeight + ':' + density;
  const previous = dustFrames.get(ctx);
  const wake = previous?.key === key ? previous.wake : new FieldDustWake();
  const clouds = fieldClouds(worldWidth, worldHeight, seed, time, density);
  wake.advance(time, ships, clouds);
  const frame: DustFrame = {
    key,
    wake,
    clouds: projectClouds(clouds, displacement, view),
    puffs: projectPuffs(wake, clouds, time, view),
    time,
  };
  dustFrames.set(ctx, frame);
  paintFieldDust(ctx, frame, false);
}

/** Draw after all ships, including career actors in embedded combat. */
export function drawFieldDustForeground(ctx: CanvasRenderingContext2D): void {
  const frame = dustFrames.get(ctx);
  if (frame) paintFieldDust(ctx, frame, true);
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
