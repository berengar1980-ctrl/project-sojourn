import type { BoardingDeckBounds, BoardingDeckWall, BoardingHex } from './boarding-types';

export const BOARDING_MODEL_CLEARANCE = 0.43;
export const BOARDING_WALL_HALF_WIDTH = 0.32;
export const BOARDING_HEX_SPACING = 2;

interface DeckPoint {
  readonly x: number;
  readonly z: number;
}

export function boardingDeckPoint(hex: BoardingHex): DeckPoint {
  return { x: 2 * hex.q + hex.r, z: Math.sqrt(3) * hex.r };
}

export function insideBoardingDeck(
  bounds: BoardingDeckBounds,
  point: DeckPoint,
  margin = 0
): boolean {
  return (
    point.x > bounds.minX + margin &&
    point.x < bounds.maxX - margin &&
    point.z > bounds.minZ + margin &&
    point.z < bounds.maxZ - margin
  );
}

/** Segment versus conservatively expanded wall rectangle; works for a stationary point too. */
export function boardingDeckWallHit(
  from: DeckPoint,
  to: DeckPoint,
  wall: BoardingDeckWall,
  clearance = 0
): boolean {
  let enter = 0;
  let exit = 1;
  const axes = [
    [from.x, to.x, wall.x1, wall.x2],
    [from.z, to.z, wall.z1, wall.z2],
  ] as const;
  for (const [a, b, first, last] of axes) {
    const padding = clearance + (first === last ? BOARDING_WALL_HALF_WIDTH : 0);
    const min = Math.min(first, last) - padding;
    const max = Math.max(first, last) + padding;
    const delta = b - a;
    if (Math.abs(delta) < 1e-8) {
      if (a < min || a > max) return false;
      continue;
    }
    const t1 = (min - a) / delta;
    const t2 = (max - a) / delta;
    enter = Math.max(enter, Math.min(t1, t2));
    exit = Math.min(exit, Math.max(t1, t2));
    if (enter > exit) return false;
  }
  return true;
}
