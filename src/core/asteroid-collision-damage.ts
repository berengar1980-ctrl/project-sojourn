/**
 * Shared gameplay damage for a physical ship/body impact. The contact solver
 * supplies normal closing speed and the actual obstacle-to-ship mass ratio.
 * The cap keeps massive rocks dangerous without making tiny debris equally lethal.
 */
export function asteroidCollisionDamage(impactSpeed: number, massRatio: number): number {
  const speedDamage = Math.min(14, Math.max(0, impactSpeed - 7) * 0.22);
  return speedDamage * Math.min(1, Math.max(0, massRatio));
}
