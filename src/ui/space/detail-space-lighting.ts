import type { HullReflection } from '../ships/ship-hull-reflection';

/** Shared, visual-only lighting for the local field and native combat canvases. */
interface Point {
  readonly x: number;
  readonly y: number;
}

interface Hull {
  readonly center: Point;
  readonly width: number;
  readonly height: number;
  readonly angle: number;
}

export interface DetailLight {
  readonly origin: Point;
  readonly owner: Point;
  readonly angle: number;
  readonly range: number;
  readonly halfAngle: number;
}

const storageKey = 'sojourn.detail-lighting.v1';
let ambient = 0.18;
let headlights = true;
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}') as {
    ambient?: number;
    headlights?: boolean;
  };
  if (typeof saved.ambient === 'number' && Number.isFinite(saved.ambient))
    ambient = Math.max(0.08, Math.min(1, saved.ambient));
  if (typeof saved.headlights === 'boolean') headlights = saved.headlights;
} catch {
  // Storage may be unavailable in private browsing or tests.
}

export function detailLightingPreferences(): { ambient: number; headlights: boolean } {
  return { ambient, headlights };
}

export function setDetailLightingPreferences(value: number, enabled: boolean): void {
  if (Number.isFinite(value)) ambient = Math.max(0.08, Math.min(1, value));
  headlights = enabled;
  try {
    localStorage.setItem(storageKey, JSON.stringify({ ambient, headlights }));
  } catch {
    // The session preference still works without persistent storage.
  }
}

const frames = new WeakMap<CanvasRenderingContext2D, readonly DetailLight[]>();

/** Lamp placement follows the rendered hull scale and heading, not screen pixels. */
export function shipDetailLights(hull: Hull, asset: string): DetailLight[] {
  const key = asset.toLowerCase();
  const work = /miner|mining|salvag/.test(key);
  const patrol = /patrol|police/.test(key);
  const spread = work ? 0.5 : patrol ? 0.22 : 0.32;
  const reach = hull.width * (patrol ? 5 : work ? 3.5 : 2.8);
  const offsets = work ? [-0.28, 0, 0.28] : [-0.23, 0.23];
  const cosine = Math.cos(hull.angle);
  const sine = Math.sin(hull.angle);
  return offsets.map((offset) => {
    const x = hull.width * 0.36;
    const y = hull.height * offset;
    return {
      owner: hull.center,
      origin: {
        x: hull.center.x + x * cosine - y * sine,
        y: hull.center.y + x * sine + y * cosine,
      },
      angle: hull.angle + offset * (work ? 1.65 : 0.55),
      range: reach,
      halfAngle: spread,
    };
  });
}

export function beginDetailLighting(
  context: CanvasRenderingContext2D,
  lights: readonly DetailLight[]
): void {
  frames.set(context, headlights ? lights.slice(0, 32) : []);
}

export function endDetailLighting(context: CanvasRenderingContext2D): void {
  frames.delete(context);
}

/** Soft angular and distance falloff; the radius accounts for large nearby bodies. */
export function detailLightContribution(light: DetailLight, point: Point, radius = 0): number {
  const dx = point.x - light.origin.x;
  const dy = point.y - light.origin.y;
  const distance = Math.hypot(dx, dy);
  if (!(light.range > 0) || distance - radius >= light.range) return 0;
  const forward = dx * Math.cos(light.angle) + dy * Math.sin(light.angle);
  if (forward < -radius) return 0;
  const angle = Math.atan2(
    Math.abs(-dx * Math.sin(light.angle) + dy * Math.cos(light.angle)),
    Math.max(0.001, forward)
  );
  const allowance = Math.atan2(radius, Math.max(1, distance));
  const edge = Math.max(0, angle - allowance);
  const angular = 1 - Math.min(1, edge / light.halfAngle);
  const falloff = 1 - Math.min(1, Math.max(0, distance - radius) / light.range);
  return angular * angular * Math.sqrt(falloff);
}

export function detailBodyBrightness(
  context: CanvasRenderingContext2D,
  point: Point,
  radius = 0,
  hull = false
): number {
  const lights = frames.get(context);
  if (!lights) return 1;
  let amount = 0;
  for (const light of lights) {
    // A ship's own forward-facing lamps must not illuminate its own entire hull.
    if (hull && Math.hypot(point.x - light.owner.x, point.y - light.owner.y) < 0.01) continue;
    amount = Math.max(amount, detailLightContribution(light, point, radius));
  }
  return Math.min(1, ambient + (1 - ambient) * amount);
}

export function applyDetailBodyLighting(
  context: CanvasRenderingContext2D,
  point: Point,
  radius = 0,
  hull = false
): void {
  if (!frames.has(context)) return;
  const brightness = detailBodyBrightness(context, point, radius, hull);
  context.filter = brightness >= 0.995 ? 'none' : `brightness(${brightness.toFixed(3)})`;
}

/** Only the background is dimmed here; interaction overlays are painted afterwards. */
export function drawDetailDarkness(
  context: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const lights = frames.get(context);
  if (!lights) return;
  context.save();
  context.fillStyle = `rgba(0, 0, 0, ${(1 - ambient) * 0.72})`;
  context.fillRect(0, 0, width, height);
  // Very faint scattering near the lamps, not opaque cones in a vacuum.
  for (const light of lights) {
    if (light.range < 2) continue;
    const reach = light.range * 0.65;
    context.save();
    context.translate(light.origin.x, light.origin.y);
    context.rotate(light.angle);
    const gradient = context.createRadialGradient(0, 0, 0, 0, 0, reach);
    gradient.addColorStop(0, 'rgba(190, 219, 255, .09)');
    gradient.addColorStop(0.3, 'rgba(175, 208, 245, .025)');
    gradient.addColorStop(1, 'rgba(175, 208, 245, 0)');
    context.fillStyle = gradient;
    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, reach, -light.halfAngle, light.halfAngle);
    context.closePath();
    context.fill();
    context.restore();
  }
  context.restore();
}

export function drawDetailHullLamps(context: CanvasRenderingContext2D, hull: Hull): void {
  const lights = frames.get(context);
  if (!lights || hull.width < 5) return;
  context.save();
  for (const light of lights) {
    if (Math.hypot(hull.center.x - light.owner.x, hull.center.y - light.owner.y) >= 0.01) continue;
    const radius = Math.max(0.65, Math.min(2.5, hull.width * 0.012));
    context.fillStyle = '#dcefff';
    context.shadowColor = '#a1d6ff';
    context.shadowBlur = radius * 2.5;
    context.beginPath();
    context.arc(light.origin.x, light.origin.y, radius, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

/** A small, steady reflection at each lamp, transformed into the sprite's asset plane. */
export function detailHeadlightReflections(
  context: CanvasRenderingContext2D,
  hull: Hull,
  offset: Point
): readonly HullReflection[] {
  const lights = frames.get(context);
  if (!lights || hull.width <= 0 || hull.height <= 0) return [];
  const cosine = Math.cos(hull.angle);
  const sine = Math.sin(hull.angle);
  return lights.flatMap((light, index) => {
    if (Math.hypot(hull.center.x - light.owner.x, hull.center.y - light.owner.y) >= 0.01)
      return [];
    const dx = light.origin.x - hull.center.x;
    const dy = light.origin.y - hull.center.y;
    return [
      {
        id: `headlight-${index}`,
        x: (dx * cosine + dy * sine - offset.x) / hull.width,
        y: (-dx * sine + dy * cosine - offset.y) / hull.height,
        reach: 0.16,
        strength: 0.72,
      },
    ];
  });
}
