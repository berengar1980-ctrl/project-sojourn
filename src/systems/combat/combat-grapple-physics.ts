import type { CombatGrapple, MutableCombatant } from './strategic-combat-types';
import { shipContact } from './combat-ship-contact-geometry';
import {
  projectTetherRadialVelocity,
  relativeSpeed,
  relativeVelocity,
  tetherAxis,
} from '../../core/tether-geometry';
import { evaluateTetherConstraint } from '../../core/tether-constraint';

const DOCKING_CLEARANCE = 4;

/** Docking requires physical hull proximity plus settled relative velocity.
 * Never trigger tactical boarding merely because a hook has attached.
 */
export function canDockGrappledShips(
  source: Pick<MutableCombatant, 'position' | 'velocity' | 'setup'>,
  target: Pick<MutableCombatant, 'position' | 'velocity' | 'setup'>
): boolean {
  const contact = shipContact(source, target);
  const separation = contact.distance;
  const couplingRange = contact.required + DOCKING_CLEARANCE;
  return separation <= couplingRange && relativeSpeed(source.velocity, target.velocity) <= 22;
}
const WINCH_REEL_METERS_PER_SECOND = 84;
const TRACTOR_REEL_BONUS = 76;

function grappleTractorAssisted(source: MutableCombatant, target: MutableCombatant): boolean {
  return (
    source.hullHp > 0 &&
    source.subsystems.tractor > 0 &&
    target.shieldHp <= 0 &&
    (source.setup.tractorRangeMeters ?? 0) > 0 &&
    Math.hypot(source.position.x - target.position.x, source.position.y - target.position.y) <=
      (source.setup.tractorRangeMeters ?? 0)
  );
}

export function grappleReelRate(source: MutableCombatant, target: MutableCombatant): number {
  const bonus = grappleTractorAssisted(source, target) ? TRACTOR_REEL_BONUS : 0;
  return WINCH_REEL_METERS_PER_SECOND + bonus;
}

/**
 * A taut rope only pulls; it does not rotate the velocity vectors to match a ship's bow.
 * Opposite impulses on both ships preserve shared momentum and permit trailing/swinging.
 */
export function advanceCombatGrappleTether(
  grapple: CombatGrapple,
  source: MutableCombatant,
  target: MutableCombatant,
  deltaSeconds: number
): CombatGrapple {
  if (!grapple.success || !grapple.resolved || deltaSeconds <= 0) return grapple;

  const tether = tetherAxis(source.position, target.position);
  const separation = tether.distance;
  const { x: normalX, y: normalY } = tether.normal;
  const tractorAssisted = grappleTractorAssisted(source, target);
  const reelRate = grappleReelRate(source, target);
  const contact = shipContact(source, target);
  const ropeLength = Math.max(
    contact.required + DOCKING_CLEARANCE,
    grapple.ropeLength - reelRate * deltaSeconds
  );

  const relativeMotion = relativeVelocity(source.velocity, target.velocity);
  const separatingSpeed = projectTetherRadialVelocity(relativeMotion, tether);
  const { extension: stretched, force: tension } = evaluateTetherConstraint(
    separation,
    ropeLength,
    separatingSpeed,
    { stiffness: 0.9, damping: 1.3, maximumForce: 130, velocityPolicy: 'separation-only' }
  );

  if (stretched > 0) {
    // A taut rope cannot be longer than the length reached by the winch.
    // Correct both positions equally: neither ship gets teleported onto
    // the other, and the pair's center of mass stays in the same place.
    const correction = stretched / 2;
    source.position.x += normalX * correction;
    source.position.y += normalY * correction;
    target.position.x -= normalX * correction;
    target.position.y -= normalY * correction;

    // Constraint impulse also removes separating radial velocity. Without
    // this, normal combat steering can continually pull the ships apart
    // faster than the spring force closes the gap.
    const constraintImpulse = Math.max(0, (separatingSpeed + reelRate) / 2);
    const impulse = Math.max(constraintImpulse, (tension * deltaSeconds) / 2);
    source.velocity.x += normalX * impulse;
    source.velocity.y += normalY * impulse;
    target.velocity.x -= normalX * impulse;
    target.velocity.y -= normalY * impulse;
  }
  // The rope preserves orbital motion at range; at genuine docking distance,
  // a small symmetric damping impulse settles relative motion without
  // teleportation or destroying the pair's shared center-of-mass velocity.
  if (separation < contact.required + 42) {
    const smoothing = Math.min(0.22, deltaSeconds * 2.8);
    const diffX = relativeMotion.x * smoothing * 0.5;
    const diffY = relativeMotion.y * smoothing * 0.5;
    source.velocity.x += diffX;
    source.velocity.y += diffY;
    target.velocity.x -= diffX;
    target.velocity.y -= diffY;
  }

  return {
    ...grapple,
    ropeLength,
    tension,
    tractorAssisted,
    origin: { ...source.position },
    target: { ...target.position },
  };
}
