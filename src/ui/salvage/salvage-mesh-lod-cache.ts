import { drawProjectedSalvageMesh, type Face } from './salvage-container-mesh';
import { canvasBrightness, shadeOwnedRaster } from '../space/canvas-brightness';
import { RasterCache } from '../space/raster-cache';

/**
 * Reuse actual 3D wreck meshes for distant LODs, not generic box silhouettes.
 * Rasterize a type and tilt only on first encounter. Objects keep their
 * individual scale and their continuous Z rotation as a cheap canvas transform.
 *
 * An LRU cap prevents unbounded atlas growth on long-running salvage sessions.
 */
const ANGLE_STEPS = 8;
const MAX_CACHED_VIEWS = 96;
const TWO_PI = Math.PI * 2;
const distantSprites = new Map<string, HTMLCanvasElement>();
const shadedSprites = new RasterCache<{ canvas: HTMLCanvasElement }>(8 * 1024 * 1024, 96);

interface Rotation3d {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

function bucket(angle: number): number {
  return ((Math.round((angle / TWO_PI) * ANGLE_STEPS) % ANGLE_STEPS) + ANGLE_STEPS) % ANGLE_STEPS;
}

function shadedSprite(
  source: HTMLCanvasElement,
  key: string,
  brightness: number
): HTMLCanvasElement | null {
  // Ambient and dynamic light share the same bounded cache. The existing
  // three-decimal light precision is retained; no angular LOD change.
  const shadedKey = key + ':' + brightness;
  const cached = shadedSprites.get(shadedKey);
  if (cached) return cached.canvas;
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.drawImage(source, 0, 0);
  shadeOwnedRaster(context, canvas.width, canvas.height, brightness);
  shadedSprites.set(shadedKey, { canvas });
  return canvas;
}

/**
 * @returns true if drawn from cache, false if the browser cannot make a canvas.
 * Never convert the geometry to a different generic silhouette.
 */
export function drawCachedSalvageMesh(
  context: CanvasRenderingContext2D,
  type: string,
  mesh: readonly Face[],
  radius: number,
  rotation: Rotation3d,
  texturePixels: number
): boolean {
  if (radius <= 0) return true;

  const xIndex = bucket(rotation.x);
  const yIndex = bucket(rotation.y);
  const key = type + ':' + texturePixels + ':' + xIndex + ':' + yIndex;
  let sprite = distantSprites.get(key);

  if (!sprite) {
    const canvas = document.createElement('canvas');
    canvas.width = texturePixels;
    canvas.height = texturePixels;
    const spriteContext = canvas.getContext('2d');
    if (!spriteContext) return false;

    spriteContext.translate(texturePixels / 2, texturePixels / 2);
    const captureRadius = texturePixels / 3.4;
    drawProjectedSalvageMesh(spriteContext, mesh, captureRadius, {
      x: (xIndex * TWO_PI) / ANGLE_STEPS,
      y: (yIndex * TWO_PI) / ANGLE_STEPS,
      z: 0,
    });
    sprite = canvas;
  } else {
    // Refresh on use, so frequently visible variants survive cache pressure.
    distantSprites.delete(key);
  }

  distantSprites.set(key, sprite);
  if (distantSprites.size > MAX_CACHED_VIEWS) {
    const eldest = distantSprites.keys().next().value;
    if (eldest !== undefined) {
      const evicted = distantSprites.get(eldest);
      distantSprites.delete(eldest);
      if (evicted) evicted.width = evicted.height = 0;
    }
  }

  // The 3D projector flips Y before drawing. Consequently +Z rotation in
  // model coordinates corresponds to -Z rotation on the 2D canvas.
  const size = radius * 3.4;
  const brightness = canvasBrightness(context.filter);
  const shaded =
    brightness === null || brightness >= 1 ? null : shadedSprite(sprite, key, brightness);
  context.save();
  if (shaded || brightness === 1) context.filter = 'none';
  context.rotate(-rotation.z);
  context.drawImage(shaded ?? sprite, -size / 2, -size / 2, size, size);
  context.restore();
  return true;
}
