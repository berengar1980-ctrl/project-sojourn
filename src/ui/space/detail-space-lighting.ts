import type { ShipHardpoints } from '../../core/ship-types';
import { beamLightFalloff, paintSoftBeam } from './soft-light-beam';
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
  readonly intensity?: number;
  readonly color?: string;
  readonly softness?: number;
  readonly spill?: number;
  readonly lampWidth?: number;
}

const storageKey = 'sojourn.detail-lighting.v1';
// Classic rendering is the safe default until the new lighting is opted into.
let lightingEnabled = false;
let ambient = 0.18;
let headlights = true;
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}') as {
    enabled?: boolean;
    ambient?: number;
    headlights?: boolean;
  };
  if (typeof saved.enabled === 'boolean') lightingEnabled = saved.enabled;
  if (typeof saved.ambient === 'number' && Number.isFinite(saved.ambient))
    ambient = Math.max(0.08, Math.min(1, saved.ambient));
  if (typeof saved.headlights === 'boolean') headlights = saved.headlights;
} catch {
  // Storage may be unavailable in private browsing or tests.
}

export function detailLightingPreferences(): {
  enabled: boolean;
  ambient: number;
  headlights: boolean;
} {
  return { enabled: lightingEnabled, ambient, headlights };
}

export function setDetailLightingPreferences(
  value: number,
  lampsEnabled: boolean,
  featureEnabled = lightingEnabled
): void {
  if (Number.isFinite(value)) ambient = Math.max(0.08, Math.min(1, value));
  headlights = lampsEnabled;
  lightingEnabled = featureEnabled;
  try {
    localStorage.setItem(storageKey, JSON.stringify(detailLightingPreferences()));
  } catch {
    // The session preference still works without persistent storage.
  }
}

const frames = new WeakMap<CanvasRenderingContext2D, readonly DetailLight[]>();

/** Lamp placement follows the rendered hull scale and heading, not screen pixels. */
export function shipDetailLights(
  hull: Hull,
  asset: string,
  hardpoints?: ShipHardpoints
): DetailLight[] {
  if (hardpoints?.headlights) return calibratedLights(hull, hardpoints);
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

function calibratedLights(hull: Hull, source: ShipHardpoints): DetailLight[] {
  const cosine = Math.cos(hull.angle);
  const sine = Math.sin(hull.angle);
  return (source.headlights ?? []).map((point) => {
    const x = ((point.x - source.pivot.x) / source.sourceWidth) * hull.width;
    const y = ((point.y - source.pivot.y) / source.sourceHeight) * hull.height;
    return {
      owner: hull.center,
      origin: {
        x: hull.center.x + x * cosine - y * sine,
        y: hull.center.y + x * sine + y * cosine,
      },
      angle: hull.angle + (point.angleDegrees * Math.PI) / 180,
      range: hull.width * Math.max(0, point.range),
      halfAngle: (Math.max(1, Math.min(160, point.arcDegrees)) * Math.PI) / 360,
      intensity: Math.max(0, Math.min(1, point.intensity)),
      color: point.color,
      softness: point.softness,
      spill: point.spill,
      lampWidth: (point.width / source.sourceWidth) * hull.width,
    };
  });
}

export function beginDetailLighting(
  context: CanvasRenderingContext2D,
  lights: readonly DetailLight[] | (() => readonly DetailLight[])
): void {
  if (!lightingEnabled) {
    frames.delete(context);
    return;
  }
  const sources = headlights ? (typeof lights === 'function' ? lights() : lights) : [];
  frames.set(context, sources.slice(0, 32));
}

/** A disabled feature is not merely bright: its entire extra rendering pass is bypassed. */
export function detailLightingActive(context: CanvasRenderingContext2D): boolean {
  return lightingEnabled && frames.has(context);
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
  const normalizedDistance = Math.max(0, distance - radius) / light.range;
  return beamLightFalloff(normalizedDistance, edge, light) * (light.intensity ?? 1);
}

export function detailBodyBrightness(
  context: CanvasRenderingContext2D,
  point: Point,
  radius = 0,
  hull = false
): number {
  const lights = lightingEnabled ? frames.get(context) : undefined;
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
  if (!detailLightingActive(context)) return;
  const brightness = detailBodyBrightness(context, point, radius, hull);
  context.filter = brightness >= 0.995 ? 'none' : `brightness(${brightness.toFixed(3)})`;
}

/** Only the background is dimmed here; interaction overlays are painted afterwards. */
export function drawDetailDarkness(
  context: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const lights = lightingEnabled ? frames.get(context) : undefined;
  if (!lights) return;
  context.save();
  context.fillStyle = `rgba(0, 0, 0, ${(1 - ambient) * 0.72})`;
  context.fillRect(0, 0, width, height);
  // Low-opacity scattering in dust, with longitudinal and lateral falloff.
  for (const light of lights) {
    const reach = Math.hypot(light.range, Math.tan(light.halfAngle) * light.range);
    if (
      light.origin.x + reach < 0 ||
      light.origin.x - reach > width ||
      light.origin.y + reach < 0 ||
      light.origin.y - reach > height
    ) {
      continue;
    }
    paintSoftBeam(
      context,
      light,
      light.origin.x,
      light.origin.y,
      light.angle,
      light.range,
      0.09 * (light.intensity ?? 1)
    );
  }
  context.restore();
}

export function drawDetailHullLamps(context: CanvasRenderingContext2D, hull: Hull): void {
  const lights = lightingEnabled ? frames.get(context) : undefined;
  if (!lights || hull.width < 5) return;
  context.save();
  for (const light of lights) {
    if (Math.hypot(hull.center.x - light.owner.x, hull.center.y - light.owner.y) >= 0.01) continue;
    const radius = Math.max(0.65, Math.min(4, light.lampWidth ?? hull.width * 0.012));
    context.globalAlpha = light.intensity ?? 1;
    context.fillStyle = light.color ?? '#dcefff';
    context.shadowColor = light.color ?? '#a1d6ff';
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
  const lights = lightingEnabled ? frames.get(context) : undefined;
  if (!lights || hull.width <= 0 || hull.height <= 0) return [];
  const cosine = Math.cos(hull.angle);
  const sine = Math.sin(hull.angle);
  return lights.flatMap((light, index) => {
    if (Math.hypot(hull.center.x - light.owner.x, hull.center.y - light.owner.y) >= 0.01) return [];
    const dx = light.origin.x - hull.center.x;
    const dy = light.origin.y - hull.center.y;
    return [
      {
        id: `headlight-${index}`,
        x: (dx * cosine + dy * sine - offset.x) / hull.width,
        y: (-dx * sine + dy * cosine - offset.y) / hull.height,
        reach: 0.16,
        strength: (light.spill ?? 0.72) * (light.intensity ?? 1),
      },
    ];
  });
}

/** Paint only the illuminated portion of a clipped surface, in scene coordinates. */
export function drawDetailSurfaceLight(
  context: CanvasRenderingContext2D,
  point: Point,
  radius: number
): void {
  const lights = lightingEnabled ? frames.get(context) : undefined;
  if (!lights) return;
  context.save();
  context.globalCompositeOperation = 'screen';
  for (const light of lights) {
    if (detailLightContribution(light, point, radius) <= 0) continue;
    paintSoftBeam(
      context,
      light,
      light.origin.x - point.x,
      light.origin.y - point.y,
      light.angle,
      light.range,
      (1 - ambient) * 0.55 * (light.intensity ?? 1)
    );
  }
  context.restore();
}

export function applyDetailAmbient(context: CanvasRenderingContext2D): void {
  if (!detailLightingActive(context)) return;
  context.filter = ambient >= 0.995 ? 'none' : `brightness(${ambient.toFixed(3)})`;
}
