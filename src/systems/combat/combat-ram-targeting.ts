import { isSecurityDrone } from '../../core/security-drone';
import type { CombatPoint, MutableCombatant } from './strategic-combat-types';

const ORBIT_TURN_RATE = 0.3;
const ORBIT_MIN_SPEED = 30;
const RAM_IMPACT_RETRY_SECONDS = 8;
const RAM_RETRY_COOLDOWN_SECONDS = 3;
const RAM_RETRY_DISTANCE = 160;
const RAM_RESTAGE_DISTANCE = 360;
const RAM_SINGLE_ATTACK_RESTAGE_DISTANCE = 240;
const RAM_MOVING_TARGET_RESTAGE_DISTANCE = 300;
const RAM_CLOSE_RETRY_SECONDS = 2;
const RAM_MOVING_TARGET_CLOSE_RETRY_SECONDS = 1.5;

/**
 * Estimate a near-future interception window from target velocity and the
 * attacker's maximum normal speed. The conservative horizon avoids distant
 * aimpoints when an evasive ship changes direction rapidly.
 */
function ramInterceptSeconds(ship: MutableCombatant, enemy: MutableCombatant): number {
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
  return Math.max(0.2, Math.min(2, seconds));
}

/**
 * Extrapolate the *motion*, not the ship's rotating side offset. For a
 * circling target the angular velocity bends the projected trajectory.
 */
function ramPredictedPosition(enemy: MutableCombatant, seconds: number): CombatPoint {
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

function shouldIntercept(enemy: MutableCombatant): boolean {
  return (
    isSecurityDrone(enemy.setup?.id) ||
    (Math.hypot(enemy.velocity.x, enemy.velocity.y) >= ORBIT_MIN_SPEED &&
      Math.abs(enemy.turnRateRadiansPerSecond ?? 0) >= ORBIT_TURN_RATE)
  );
}

function singleAttackRestageDistance(enemy: MutableCombatant): number {
  return Math.hypot(enemy.velocity.x, enemy.velocity.y) >= ORBIT_MIN_SPEED
    ? RAM_MOVING_TARGET_RESTAGE_DISTANCE
    : RAM_SINGLE_ATTACK_RESTAGE_DISTANCE;
}

function advanceRamApproach(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  range: number,
  sideX: number,
  sideY: number,
  deltaSeconds: number
): void {
  if (!ship.ramApproach) {
    const dx = ship.position.x - enemy.position.x;
    const dy = ship.position.y - enemy.position.y;
    const side = dx * sideX + dy * sideY < 0 ? -1 : 1;
    ship.ramApproach = { side, phase: 'flank', flankDirection: { x: sideX, y: sideY } };
  }
  const approach = ship.ramApproach;
  if (approach.phase === 'impact') {
    const towardX = (enemy.position.x - ship.position.x) / Math.max(1, range);
    const towardY = (enemy.position.y - ship.position.y) / Math.max(1, range);
    const closingSpeed =
      (ship.velocity.x - enemy.velocity.x) * towardX +
      (ship.velocity.y - enemy.velocity.y) * towardY;
    advanceRamImpact(
      approach,
      range,
      closingSpeed,
      sideX,
      sideY,
      deltaSeconds,
      !enemy.ramApproach && shouldIntercept(enemy)
    );
  }
  advanceRetryCooldown(approach, deltaSeconds);
  if (
    approach.retryCooldownSeconds === undefined &&
    range >= RAM_RETRY_DISTANCE + 40 &&
    shouldIntercept(enemy)
  ) {
    // Latch interception mode so the maneuver cannot flip between
    // broadside staging and interception during each direction change.
    approach.intercept = true;
  }
}

function advanceRamImpact(
  approach: NonNullable<MutableCombatant['ramApproach']>,
  range: number,
  closingSpeed: number,
  sideX: number,
  sideY: number,
  deltaSeconds: number,
  movingTarget: boolean
): void {
  approach.impactElapsedSeconds = (approach.impactElapsedSeconds ?? 0) + deltaSeconds;
  // Measure consecutive lack of closing progress, not the age of the charge.
  const stalledNearContact = range <= RAM_RETRY_DISTANCE && closingSpeed < 25;
  approach.stalledSeconds = closingSpeed >= 25 ? 0 : (approach.stalledSeconds ?? 0) + deltaSeconds;
  const closeRetry = movingTarget ? RAM_MOVING_TARGET_CLOSE_RETRY_SECONDS : RAM_CLOSE_RETRY_SECONDS;
  if (approach.stalledSeconds < (stalledNearContact ? closeRetry : RAM_IMPACT_RETRY_SECONDS)) {
    return;
  }
  // A blocked or missed charge must release its direct-intercept lock and
  // re-stage from the opposite side instead of chasing forever.
  approach.phase = 'flank';
  approach.side = approach.side === 1 ? -1 : 1;
  approach.flankDirection = { x: sideX, y: sideY };
  approach.intercept = false;
  approach.impactElapsedSeconds = 0;
  approach.stalledSeconds = 0;
  approach.retryCooldownSeconds = RAM_RETRY_COOLDOWN_SECONDS;
  approach.failedAttempts = (approach.failedAttempts ?? 0) + 1;
}

function advanceRetryCooldown(
  approach: NonNullable<MutableCombatant['ramApproach']>,
  deltaSeconds: number
): void {
  if (approach.retryCooldownSeconds === undefined) return;
  approach.retryCooldownSeconds = Math.max(0, approach.retryCooldownSeconds - deltaSeconds);
  if (approach.retryCooldownSeconds === 0) delete approach.retryCooldownSeconds;
}

function shouldRestageRam(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  range: number,
  bilateral: boolean
): boolean {
  const approach = ship.ramApproach!;
  if (approach.phase !== 'flank' || range >= RAM_RETRY_DISTANCE + 40) return false;
  if (bilateral || approach.retryCooldownSeconds !== undefined) return true;
  // Against a reinforced bow, do not retreat just because the other ship
  // is moving: it may be preparing its own charge. Use the actual flank
  // alignment until either ship explicitly enters a restaging cycle.
  if ((enemy.setup.armor?.front ?? 0) >= 0.075) return false;
  // Against an evasive target, preserve room to turn and accelerate.
  return Math.hypot(ship.velocity.x - enemy.velocity.x, ship.velocity.y - enemy.velocity.y) >= 10;
}

function ramRestageTarget(
  ship: MutableCombatant,
  relativeX: number,
  relativeY: number,
  range: number,
  distance: number
): CombatPoint {
  const direction =
    range > 1
      ? { x: relativeX / range, y: relativeY / range }
      : { x: -Math.cos(ship.headingRadians), y: -Math.sin(ship.headingRadians) };
  return {
    x: ship.position.x + direction.x * distance,
    y: ship.position.y + direction.y * distance,
  };
}

/**
 * One persistent approach choice. Slow targets permit a deliberate flank;
 * circling targets require a velocity-led interception, not pursuit of a
 * broadside waypoint that rotates away on every simulation frame.
 */
export function ramFlankTarget(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  deltaSeconds: number
): CombatPoint {
  if (!Number.isFinite(enemy.headingRadians)) return enemy.position;
  const sideX = -Math.sin(enemy.headingRadians);
  const sideY = Math.cos(enemy.headingRadians);
  const relativeX = ship.position.x - enemy.position.x;
  const relativeY = ship.position.y - enemy.position.y;
  const range = Math.hypot(relativeX, relativeY);
  advanceRamApproach(ship, enemy, range, sideX, sideY, deltaSeconds);
  const approach = ship.ramApproach!;

  const bilateral = enemy.ramApproach !== undefined;
  const restageDistance = bilateral ? RAM_RESTAGE_DISTANCE : singleAttackRestageDistance(enemy);
  const predicted = ramPredictedPosition(enemy, ramInterceptSeconds(ship, enemy));
  if (approach.intercept) {
    if (range < 470 && approach.phase !== 'impact') {
      approach.phase = 'impact';
      approach.impactElapsedSeconds = 0;
      approach.stalledSeconds = 0;
    }
    return predicted;
  }

  if (shouldRestageRam(ship, enemy, range, bilateral)) {
    return ramRestageTarget(ship, relativeX, relativeY, range, restageDistance);
  }
  const side = approach.side;
  const lateral = approach.flankDirection ?? { x: sideX, y: sideY };
  const forwardX = lateral.y;
  const forwardY = -lateral.x;
  const alongSide = relativeX * lateral.x + relativeY * lateral.y;
  const alongBow = relativeX * forwardX + relativeY * forwardY;
  const stagingDistance = Math.max(150, (enemy.setup?.shieldGeometry?.radiusY ?? 25) * 4);
  if (
    approach.phase === 'flank' &&
    approach.retryCooldownSeconds === undefined &&
    alongSide * side >= stagingDistance * 0.8 &&
    Math.abs(alongBow) < 100
  ) {
    approach.phase = 'impact';
    approach.impactElapsedSeconds = 0;
    approach.stalledSeconds = 0;
  }
  if (approach.phase === 'impact') return predicted;
  return {
    x: enemy.position.x + lateral.x * side * stagingDistance,
    y: enemy.position.y + lateral.y * side * stagingDistance,
  };
}
