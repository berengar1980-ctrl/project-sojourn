import type { CombatPoint, MutableCombatant } from './strategic-combat-types';
import { normalize } from './strategic-combat-geometry';

export interface TacticalManeuver {
  readonly direction: CombatPoint;
  readonly destination?: CombatPoint;
  readonly speedFactor: number;
  readonly reason: string;
}

/** Lead an escaping target instead of following its current position. */
export function pursuitManeuver(
  ship: MutableCombatant,
  enemy: MutableCombatant
): TacticalManeuver | null {
  if (ship.tactic === 'flee' || enemy.tactic !== 'flee' || ship.subsystems.engine <= 0) return null;
  // Turrets can track independently. Keep their direct pursuit instead
  // of steering the hull around a projected turn outside gun range.
  const directional = ship.setup.weapons?.some(
    (part) => part.weapon?.mount === 'forward' || part.weapon?.mount === 'broadside'
  );
  const dx = enemy.position.x - ship.position.x;
  const dy = enemy.position.y - ship.position.y;
  const lead = Math.min(3, Math.hypot(dx, dy) / Math.max(65, ship.setup.combatSpeed ?? 120));
  const destination = directional
    ? predictedCombatPosition(enemy, combatInterceptSeconds(ship, enemy, 3))
    : {
        x: enemy.position.x + enemy.velocity.x * lead,
        y: enemy.position.y + enemy.velocity.y * lead,
      };
  return {
    direction: directional
      ? normalize(destination.x - ship.position.x, destination.y - ship.position.y)
      : normalize(dx + enemy.velocity.x * lead, dy + enemy.velocity.y * lead),
    destination,
    speedFactor: 1,
    reason: 'ABFANGKURS',
  };
}

/** Force the pursuer to close along the ship's trail before laying mines. */
export function mineBaitManeuver(
  ship: MutableCombatant,
  enemy: MutableCombatant
): TacticalManeuver | null {
  if (ship.tactic !== 'minefield' || ship.mineStock.length === 0 || ship.subsystems.engine <= 0)
    return null;
  const separation = Math.hypot(
    ship.position.x - enemy.position.x,
    ship.position.y - enemy.position.y
  );
  if (separation > 760 || separation < 170) return null;
  const away = normalize(ship.position.x - enemy.position.x, ship.position.y - enemy.position.y);
  const forward = ship.velocity.x * away.x + ship.velocity.y * away.y;
  return {
    direction: away,
    speedFactor: forward > 80 ? 0.68 : 0.88,
    reason: 'MINENKORRIDOR',
  };
}

/**
 * Estimate a near-future interception window from target velocity and the
 * attacker's maximum normal speed. The conservative horizon avoids distant
 * aimpoints when an evasive ship changes direction rapidly.
 */
export function combatInterceptSeconds(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  horizon: number
): number {
  const dx = enemy.position.x - ship.position.x;
  const dy = enemy.position.y - ship.position.y;
  const vx = enemy.velocity.x;
  const vy = enemy.velocity.y;
  const speed = Math.max(65, ship.setup.combatSpeed ?? 120);
  const a = vx * vx + vy * vy - speed * speed;
  const b = 2 * (dx * vx + dy * vy);
  const c = dx * dx + dy * dy;
  const discriminant = b * b - 4 * a * c;
  let seconds = Math.hypot(dx, dy) / speed;
  if (discriminant >= 0 && Math.abs(a) > 0.0001) {
    const root = Math.sqrt(discriminant);
    const first = (-b - root) / (2 * a);
    const second = (-b + root) / (2 * a);
    const valid = [first, second].filter((value) => value > 0);
    if (valid.length) seconds = Math.min(...valid);
  }
  return Math.max(0.2, Math.min(horizon, seconds));
}

/**
 * Extrapolate the *motion*, not the ship's rotating side offset. For a
 * circling target the angular velocity bends the projected trajectory.
 */
export function predictedCombatPosition(enemy: MutableCombatant, seconds: number): CombatPoint {
  const angular = enemy.turnRateRadiansPerSecond ?? 0;
  const { x: vx, y: vy } = enemy.velocity;
  if (Math.abs(angular) < 0.1) {
    return { x: enemy.position.x + vx * seconds, y: enemy.position.y + vy * seconds };
  }
  const angle = angular * seconds;
  const forward = Math.sin(angle) / angular;
  const sideways = (1 - Math.cos(angle)) / angular;
  return {
    x: enemy.position.x + forward * vx - sideways * vy,
    y: enemy.position.y + sideways * vx + forward * vy,
  };
}

/** Only ships with both batteries can transfer a bow attack to a broadside. */
export function hasCrossingBattery(ship: MutableCombatant) {
  const weapons = ship.setup.weapons;
  return (
    weapons?.some((w) => w.weapon?.mount === 'forward') &&
    weapons.some((w) => w.weapon?.mount === 'broadside')
  );
}

export function approachPoint(ship: MutableCombatant, enemy: MutableCombatant) {
  if (hasCrossingBattery(ship))
    return predictedCombatPosition(enemy, combatInterceptSeconds(ship, enemy, 1.8));
  return {
    x: enemy.position.x + enemy.velocity.x * 0.6,
    y: enemy.position.y + enemy.velocity.y * 0.6,
  };
}

export function crossingLane(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  side: CombatPoint,
  range: number
) {
  const target = predictedCombatPosition(enemy, combatInterceptSeconds(ship, enemy, 1.4));
  const offset = Math.min(260, Math.max(120, range * 0.32));
  return normalize(
    target.x - ship.position.x + side.x * offset,
    target.y - ship.position.y + side.y * offset
  );
}

export function spentPass(ship: MutableCombatant, range: number) {
  const pass = ship.flightPass;
  if (!pass?.destination || pass.ageSeconds < 2 || !hasCrossingBattery(ship)) return false;
  const dx = pass.destination.x - ship.position.x,
    dy = pass.destination.y - ship.position.y;
  // Turn back once the committed waypoint has been reached or passed.
  return (
    dx * pass.direction.x + dy * pass.direction.y < 55 ||
    (pass.ageSeconds >= 6 && range > pass.closestRange + 180 && range > pass.startRange)
  );
}

export function stalledCloseEncounter(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  range: number,
  toward: CombatPoint
): boolean {
  const separating =
    (enemy.velocity.x - ship.velocity.x) * toward.x +
    (enemy.velocity.y - ship.velocity.y) * toward.y;
  return range < 155 && separating < 12 && enemy.tactic !== 'flee';
}

export function commitBroadside(ship: MutableCombatant, enemy: MutableCombatant) {
  return (
    ship.strategy?.focus === 'broadside' &&
    (hasCrossingBattery(ship) ||
      (enemy.strategy?.focus === 'broadside' &&
        ship.strategy.broadsideFacing !== enemy.strategy.broadsideFacing))
  );
}

/** Keep the side battery in play instead of continually retreating to railgun range. */
export function separationRange(ship: MutableCombatant, desired: number) {
  const normal = Math.max(155, desired * 0.62);
  if (ship.strategy?.focus !== 'forward' || !hasCrossingBattery(ship)) return normal;
  const sideRange = Math.max(
    ...ship.setup.weapons.map((part) =>
      part.weapon?.mount === 'broadside' ? part.weapon.rangeMeters : 0
    )
  );
  return Math.max(155, Math.min(normal, sideRange * 0.48));
}

export function stalledFlank(
  ship: MutableCombatant,
  range: number,
  desiredRange: number,
  firingLane: boolean,
  side: CombatPoint,
  toward: CombatPoint
) {
  if (
    ship.stalledPlanKind &&
    hasCrossingBattery(ship) &&
    range > 155 &&
    range < desiredRange &&
    firingLane
  ) {
    return {
      kind: 'intercept' as const,
      direction: normalize(side.x * 0.6 + toward.x, side.y * 0.6 + toward.y),
      speedFactor: 0.65,
    };
  }
  return null;
}

/** A minefield ship waits until its present track intersects the enemy's
 * predicted approach, so inventory creates a real route denial rather than
 * an arbitrary trail of mines.
 */
export function usefulMineCorridor(source: MutableCombatant, target: MutableCombatant): boolean {
  const dx = source.position.x - target.position.x;
  const dy = source.position.y - target.position.y;
  const distanceToShip = Math.hypot(dx, dy);
  if (distanceToShip > 720 || distanceToShip < 135) return false;
  // Mines stay at the deployment point: the target must approach that point,
  // not necessarily close the gap to the moving minelayer.
  const speed = Math.hypot(target.velocity.x, target.velocity.y);
  if (speed < 10) return distanceToShip < 400;
  const closing = target.velocity.x * dx + target.velocity.y * dy;
  if (closing <= 0) return false;
  const approach = Math.max(
    0,
    Math.min(3, (dx * target.velocity.x + dy * target.velocity.y) / (speed * speed))
  );
  const closestX = target.position.x + target.velocity.x * approach;
  const closestY = target.position.y + target.velocity.y * approach;
  return Math.hypot(closestX - source.position.x, closestY - source.position.y) < 240;
}
