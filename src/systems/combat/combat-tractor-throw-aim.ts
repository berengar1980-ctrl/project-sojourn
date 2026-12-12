import { ballisticInterceptPoint } from './combat-weapon-aim';
import { distance, normalize } from './strategic-combat-geometry';
import type { MutableCombatant, StrategicCombatRuntime } from './strategic-combat-types';

export const THROW_SPEED = 420;
export const THROW_CLEARANCE = 8;

export type ThrowPoint = { x: number; y: number };

function segmentDistance(start: ThrowPoint, end: ThrowPoint): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const fraction = Math.max(
    0,
    Math.min(1, -(start.x * dx + start.y * dy) / Math.max(0.000001, dx * dx + dy * dy))
  );
  return Math.hypot(start.x + dx * fraction, start.y + dy * fraction);
}

export function relativePathDistance(
  start: ThrowPoint,
  end: ThrowPoint,
  position: ThrowPoint,
  velocity: ThrowPoint,
  seconds: number
): number {
  return segmentDistance(
    { x: start.x - position.x, y: start.y - position.y },
    {
      x: end.x - position.x - velocity.x * seconds,
      y: end.y - position.y - velocity.y * seconds,
    }
  );
}

export function shipRadius(ship: MutableCombatant): number {
  return Math.max(
    ship.setup.shieldGeometry?.radiusX ?? 30,
    ship.setup.shieldGeometry?.radiusY ?? 20
  );
}

/** Only bend the forecast for a target actually moving along its rotating bow. */
function predictedThrowTarget(target: MutableCombatant, seconds: number): ThrowPoint {
  const { x, y } = target.velocity;
  const speed = Math.hypot(x, y);
  const turn = Math.max(-0.8, Math.min(0.8, target.turnRateRadiansPerSecond ?? 0));
  const alignment = Math.cos(Math.atan2(y, x) - (target.headingRadians ?? 0));
  if (speed < 30 || Math.abs(turn) < 0.15 || alignment < 0.85) {
    return { x: target.position.x + x * seconds, y: target.position.y + y * seconds };
  }
  const time = Math.min(seconds, 1.5);
  const angle = turn * time;
  const vx = x * Math.cos(angle) - y * Math.sin(angle);
  const vy = x * Math.sin(angle) + y * Math.cos(angle);
  return {
    x:
      target.position.x +
      (x * Math.sin(angle) + y * (Math.cos(angle) - 1)) / turn +
      vx * (seconds - time),
    y:
      target.position.y +
      (x * (1 - Math.cos(angle)) + y * Math.sin(angle)) / turn +
      vy * (seconds - time),
  };
}

function throwIntercept(position: ThrowPoint, target: MutableCombatant): ThrowPoint | null {
  const linear = ballisticInterceptPoint(position, target.position, target.velocity, THROW_SPEED);
  let seconds = distance(position, linear) / THROW_SPEED;
  for (let iteration = 0; iteration < 8; iteration += 1) {
    const point = predictedThrowTarget(target, seconds);
    const next = distance(position, point) / THROW_SPEED;
    if (Math.abs(next - seconds) < 0.003) return point;
    seconds = next;
    if (seconds > 8) return null;
  }
  const point = predictedThrowTarget(target, seconds);
  return Math.abs(distance(position, point) / THROW_SPEED - seconds) < 0.02 ? point : null;
}

/** Rank a payload by expected flight time and capture effort, not distance alone. */
export function throwSelectionCost(
  ship: MutableCombatant,
  target: MutableCombatant,
  position: ThrowPoint,
  radius: number
): number {
  const point = throwIntercept(position, target);
  if (!point) return Infinity;
  const flight = distance(position, point) / THROW_SPEED;
  const capture = Math.max(0, distance(ship.position, position) - 110) / 150;
  return flight * 2 + capture * 0.25 - Math.min(35, radius) * 0.008;
}

export function safeThrowAim(
  runtime: StrategicCombatRuntime,
  ship: MutableCombatant,
  target: MutableCombatant,
  position: ThrowPoint,
  radius: number,
  excludedId: string
): ThrowPoint | null {
  // Without motion telemetry there is no reliable own-ship clearance prediction.
  if (!ship.velocity || !target.velocity) return null;
  const point = throwIntercept(position, target);
  if (!point) return null;
  const seconds = distance(position, point) / THROW_SPEED;
  if (seconds <= 0 || seconds > 8) return null;
  if (
    relativePathDistance(position, point, ship.position, ship.velocity, seconds) <
    shipRadius(ship) + radius + THROW_CLEARANCE
  )
    return null;
  const blockers = [...(runtime.arena.obstacles ?? []), ...(runtime.arena.asteroids ?? [])];
  if (
    blockers.some(
      (body) =>
        body.id !== excludedId &&
        relativePathDistance(
          position,
          point,
          body.position,
          body.velocity ?? { x: 0, y: 0 },
          seconds
        ) <
          body.radius + radius
    )
  )
    return null;
  return normalize(point.x - position.x, point.y - position.y);
}
