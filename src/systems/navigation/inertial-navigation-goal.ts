import type { WorldPoint } from '../../core/world-types';
import type { ManeuverPlanningInput } from './inertial-maneuver-planner';
import { planFieldPatrolRoute } from './field-patrol-route';

function distance(a: WorldPoint, b: WorldPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function insideBounds(point: WorldPoint, input: ManeuverPlanningInput): boolean {
  const b = input.bounds;
  return (
    !b || (point.x >= b.left && point.x <= b.right && point.y >= b.top && point.y <= b.bottom)
  );
}

function clearPoint(point: WorldPoint, input: ManeuverPlanningInput, margin = 0): boolean {
  return (
    insideBounds(point, input) &&
    input.obstacles.every(
      (body) => distance(point, body.position) >= body.radius + input.clearance + margin
    )
  );
}

/** A temporary safe region near an occupied order; never replace the original order. */
export function waitingGoal(input: ManeuverPlanningInput): WorldPoint | undefined {
  const blocker = input.obstacles.find(
    (body) => distance(input.target, body.position) < body.radius + input.clearance + 2
  );
  if (!blocker) return undefined;
  const bearing = Math.atan2(
    input.ship.position.y - blocker.position.y,
    input.ship.position.x - blocker.position.x
  );
  const radius = blocker.radius + input.clearance + 25;
  const candidates = Array.from({ length: 16 }, (_, index) => {
    const angle = bearing + (index * Math.PI) / 8;
    return {
      x: blocker.position.x + Math.cos(angle) * radius,
      y: blocker.position.y + Math.sin(angle) * radius,
    };
  });
  return candidates
    .filter((point) => clearPoint(point, input, 8))
    .sort((a, b) => distance(a, input.ship.position) - distance(b, input.ship.position))[0];
}

/** Reuse the existing visibility search only after lack of progress.
 * The selected point is a loose intermediate goal, not a path to track.
 */
export function recoveryGoal(input: ManeuverPlanningInput): WorldPoint | undefined {
  const route = planFieldPatrolRoute(
    input.ship.position,
    input.target,
    input.obstacles,
    input.clearance + 2
  );
  return route.find(
    (point) =>
      distance(point, input.ship.position) > 25 &&
      distance(point, input.target) > 12 &&
      clearPoint(point, input, 2)
  );
}
