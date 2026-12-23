import { InertialNavigationRuntime } from '../navigation/inertial-navigation-runtime';
import type { ShipFlightPerformance } from '../../core/ship-flight-physics';
import type { LocalShipState } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import type { FieldRouteObstacle } from '../../core/field-traffic-types';
import type { ShipFlightBounds } from '../../core/ship-flight-physics';
import { trafficStepClear } from '../navigation/field-traffic-obstacles';
import {
  beginTrafficLeg,
  needsTrafficEscape,
  trafficEscapeWaypoint,
} from '../navigation/field-traffic-priority';
import { distance, heading } from './local-space-motion';

export interface AutopilotTraffic {
  readonly obstacles: readonly FieldRouteObstacle[];
  readonly clearance: number;
  readonly solids?: () => readonly FieldRouteObstacle[];
  /** Original order remains available while its route is temporarily empty. */
  readonly destination?: WorldPoint;
  /** Field workers already coordinate their leg and escape before delegating flight. */
  readonly manageLeg?: boolean;
}

export function autopilotEscape(
  ship: LocalShipState,
  target: WorldPoint | undefined,
  traffic?: AutopilotTraffic,
  bounds?: ShipFlightBounds
): WorldPoint | null | undefined {
  if (!target || !traffic || traffic.manageLeg === false) return undefined;
  beginTrafficLeg(ship, target, 'player');
  if (!needsTrafficEscape(ship)) return undefined;
  return trafficEscapeWaypoint(
    ship,
    [...(traffic.solids?.() ?? []), ...traffic.obstacles],
    traffic.clearance,
    bounds
  );
}

export function intendedRouteStep(
  start: WorldPoint,
  waypoint: WorldPoint,
  cruiseSpeed: number,
  deltaSeconds: number,
  stop: boolean
): WorldPoint {
  const desiredHeading = heading(start, waypoint);
  const step = cruiseSpeed * deltaSeconds;
  const intendedDistance = stop ? Math.min(step, distance(start, waypoint)) : step;
  return {
    x: start.x + Math.cos(desiredHeading) * intendedDistance,
    y: start.y + Math.sin(desiredHeading) * intendedDistance,
  };
}

export function recoveryTraffic(
  traffic: AutopilotTraffic,
  escape: WorldPoint | null | undefined
): AutopilotTraffic {
  return escape && traffic.solids
    ? { ...traffic, obstacles: [...traffic.solids(), ...traffic.obstacles] }
    : traffic;
}

export function autopilotTrafficStepClear(
  ship: LocalShipState,
  start: WorldPoint,
  next: WorldPoint,
  intendedNext: WorldPoint,
  deltaSeconds: number,
  traffic: AutopilotTraffic
): boolean {
  return (
    trafficStepClear(start, next, deltaSeconds, traffic.obstacles, traffic.clearance, ship) &&
    trafficStepClear(start, intendedNext, deltaSeconds, traffic.obstacles, traffic.clearance, ship)
  );
}

const emergencyRoutes = new WeakMap<LocalShipState, InertialNavigationRuntime>();
export function emergencyRouteStep(
  owner: LocalShipState,
  ship: LocalShipState,
  target: WorldPoint,
  performance: ShipFlightPerformance | undefined,
  seconds: number,
  traffic?: AutopilotTraffic,
  bounds?: ShipFlightBounds
) {
  if (
    !performance?.authority ||
    performance.authority.engineAvailable ||
    !performance.authority.powerAvailable
  ) {
    emergencyRoutes.delete(owner);
    return;
  }
  let clock = emergencyRoutes.get(owner);
  if (!clock) {
    clock = new InertialNavigationRuntime();
    emergencyRoutes.set(owner, clock);
  }
  clock.advance(
    {
      ship,
      target,
      performance,
      obstacles: traffic?.obstacles ?? [],
      clearance: traffic?.clearance ?? 30,
      adaptiveSearch: true,
      ...(bounds ? { bounds } : {}),
    },
    seconds
  );
  return { stop: true, speed: performance.combatSpeed * 0.25, constrained: false };
}
