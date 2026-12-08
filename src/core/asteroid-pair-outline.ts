import type { WorldPoint } from './world-types';
import { asteroidRandom, createAsteroidOutline, hashAsteroidSeed } from './asteroid-silhouette';

const MAX_OUTLINES = 2048;
const outlines = new Map<string, readonly WorldPoint[]>();

function cross(a: WorldPoint, b: WorldPoint, c: WorldPoint): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function hullHalf(points: readonly WorldPoint[]): WorldPoint[] {
  const half: WorldPoint[] = [];
  for (const point of points) {
    while (
      half.length >= 2 &&
      cross(half[half.length - 2]!, half[half.length - 1]!, point) <= 0
    ) {
      half.pop();
    }
    half.push(point);
  }
  half.pop();
  return half;
}

/** Conservative convex envelope of the same quadratic control points used by the renderer. */
export function asteroidPairOutline(
  id: string,
  kind: 'resource' | 'debris'
): readonly WorldPoint[] {
  const key = id + ':' + kind;
  const cached = outlines.get(key);
  if (cached) return cached;
  const points = createAsteroidOutline(kind, asteroidRandom(hashAsteroidSeed(key))).sort(
    (a, b) => a.x - b.x || a.y - b.y
  );
  const hull = [...hullHalf(points), ...hullHalf(points.reverse())];
  if (outlines.size >= MAX_OUTLINES) outlines.delete(outlines.keys().next().value!);
  outlines.set(key, hull);
  return hull;
}

// The maximum control-point radius is 0.79 + 0.2 + 0.035.
export const ASTEROID_VISUAL_BOUND = 1.03;
