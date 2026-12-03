import type { LocalAsteroid } from '../../core/local-space-types';
import { integrateAsteroids } from './local-space-physics';
import { resolveAsteroidCollisions } from './local-space-collision';

/** One body integration and contact pass. The caller retains clock and ownership policy. */
export function advanceFieldBodies(
  bodies: readonly LocalAsteroid[],
  seconds: number,
  width: number,
  height: number
): void {
  integrateAsteroids(bodies, seconds, width, height);
  resolveAsteroidCollisions(bodies);
}
