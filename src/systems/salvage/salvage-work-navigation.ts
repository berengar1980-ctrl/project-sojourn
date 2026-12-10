import type { WorldPoint } from '../../core/world-types';
import { routeGoalMoved, routeMotionInputs } from '../../core/field-geometry';
import { rememberRouteFlight } from '../../core/route-flight-preview';

export type SalvageApproachPurpose = 'inspect' | 'diagnose' | 'strip' | 'component';
export const SALVAGE_WORK_PHASE: Record<
  SalvageApproachPurpose,
  'inspecting' | 'diagnosing' | 'stripping' | 'extracting-component'
> = {
  inspect: 'inspecting',
  diagnose: 'diagnosing',
  strip: 'stripping',
  component: 'extracting-component',
};
import type { LocalShipState } from '../../core/local-space-types';
import { seededLocalGate } from '../../core/local-space-exit';
import type { SalvageField, SalvageLocalPhase, SalvageWreck } from '../../core/salvage-types';
import {
  planPointRoute,
  planWorkApproachRoute,
  type RouteObstacle,
} from '../local-space/local-space-navigation';
import type { PhysicalShipState } from '../../core/physical-ship-state';
import {
  planPointRouteWithPreview,
  traceRouteFlight,
  type PreviewedRoutePlan,
} from '../local-space/local-space-route-preview';
import {
  shipFlightBounds,
  turnShipTowardHeading,
  type ShipFlightBounds,
  type ShipFlightPerformance,
} from '../../core/ship-flight-physics';
import { advancePositionKeeping } from '../local-space/local-space-station-keeping';
import {
  FIELD_WORK_STANDOFF,
  withinWorkRange,
  workPointFromDirection,
} from '../local-space/local-space-work-geometry';
import { salvageFieldPhysicsBodies } from './salvage-container-motion';
import {
  fieldTrafficObstacles,
  reviewFieldTrafficRoute,
  trafficRouteBodies,
} from '../navigation/field-traffic-obstacles';

export const WORK_STANDOFF = FIELD_WORK_STANDOFF;
export const DISTRESS_DIAGNOSIS_STANDOFF = 70;

export function clampPoint(point: WorldPoint, width: number, height: number): WorldPoint {
  return {
    x: Math.max(0, Math.min(width, point.x)),
    y: Math.max(0, Math.min(height, point.y)),
  };
}

export function workPoint(ship: LocalShipState, wreck: SalvageWreck): WorldPoint {
  const dx = ship.position.x - wreck.position.x;
  const dy = ship.position.y - wreck.position.y;
  const standoff = wreck.id.startsWith('event-wreck-salvage-distress-')
    ? DISTRESS_DIAGNOSIS_STANDOFF
    : WORK_STANDOFF;
  return workPointFromDirection(wreck.position, wreck.radius, standoff, { x: dx, y: dy });
}

export function salvageWorkInRange(
  ship: WorldPoint,
  wreck: Pick<SalvageWreck, 'position' | 'radius'>
): boolean {
  return withinWorkRange(ship, wreck.position, wreck.radius, WORK_STANDOFF, 12);
}

export function distressDiagnosisInRange(
  ship: WorldPoint,
  wreck: Pick<SalvageWreck, 'position' | 'radius'>
): boolean {
  return withinWorkRange(ship, wreck.position, wreck.radius, DISTRESS_DIAGNOSIS_STANDOFF, 6);
}

/** Shared low-speed physical hold for player and NPC salvage work. */
export function advanceSalvageWorkStationKeeping(
  ship: PhysicalShipState,
  hold: WorldPoint,
  target: WorldPoint,
  deltaSeconds: number,
  performance: ShipFlightPerformance | undefined,
  bounds: ShipFlightBounds,
  targetVelocity?: WorldPoint
): void {
  turnShipTowardHeading(
    ship,
    Math.atan2(target.y - ship.position.y, target.x - ship.position.x),
    performance?.turnRateRadiansPerSecond ?? 0.4,
    deltaSeconds,
    performance?.authority
  );
  advancePositionKeeping(ship, hold, deltaSeconds, performance, 8, 0.4, bounds, targetVelocity, 30);
}

export function advanceSalvageWorkPosition(
  phase: string,
  ship: LocalShipState,
  wreck: SalvageWreck,
  deltaSeconds: number,
  performance: ShipFlightPerformance | undefined,
  bounds: ShipFlightBounds
): void {
  if (!['inspecting', 'diagnosing', 'stripping', 'extracting-component'].includes(phase)) return;
  advanceSalvageWorkStationKeeping(
    ship,
    workPoint(ship, wreck),
    wreck.position,
    deltaSeconds,
    performance,
    bounds,
    wreck.driftVelocity
  );
}

export function advanceSalvageFieldWorkPosition(
  phase: string,
  workTargetId: string | null,
  field: SalvageField,
  ship: LocalShipState,
  deltaSeconds: number,
  performance: ShipFlightPerformance | undefined,
  combatOwnsBodies: boolean
): void {
  if (combatOwnsBodies || !workTargetId) return;
  const wreck = field.wrecks.find((entry) => entry.id === workTargetId);
  if (!wreck) return;
  advanceSalvageWorkPosition(
    phase,
    ship,
    wreck,
    deltaSeconds,
    performance,
    shipFlightBounds(field.width, field.height)
  );
}

export function salvageApproachInRange(
  ship: WorldPoint,
  wreck: SalvageWreck,
  diagnosing: boolean
): boolean {
  return diagnosing ? distressDiagnosisInRange(ship, wreck) : salvageWorkInRange(ship, wreck);
}

export function findSalvageWreck(field: SalvageField, wreckId: string | null): SalvageWreck | null {
  return wreckId ? (field.wrecks.find((wreck) => wreck.id === wreckId) ?? null) : null;
}

export function movingSalvageWorkDestination(
  field: SalvageField,
  ship: LocalShipState,
  wreckId: string | null,
  route: readonly WorldPoint[]
): WorldPoint | null {
  const wreck = findSalvageWreck(field, wreckId);
  const endpoint = route[route.length - 1];
  if (!wreck) return null;
  if (!endpoint) return clampPoint(workPoint(ship, wreck), field.width, field.height);
  const standoff = wreck.id.startsWith('event-wreck-salvage-distress-')
    ? DISTRESS_DIAGNOSIS_STANDOFF
    : WORK_STANDOFF;
  const direction = { x: endpoint.x - wreck.position.x, y: endpoint.y - wreck.position.y };
  const destination = workPointFromDirection(wreck.position, wreck.radius, standoff, direction);
  return routeGoalMoved(endpoint, destination)
    ? clampPoint(destination, field.width, field.height)
    : null;
}

export function salvageTargetAfterCombat(
  field: SalvageField,
  ship: LocalShipState,
  phase: SalvageLocalPhase,
  workTargetId: string | null,
  navigationTarget: WorldPoint | null
): WorldPoint | null {
  if (phase === 'navigating') return navigationTarget;
  if (phase === 'approaching' && workTargetId) {
    const wreck = findSalvageWreck(field, workTargetId);
    if (wreck) return clampPoint(workPoint(ship, wreck), field.width, field.height);
  }
  if (
    (phase === 'inspecting' ||
      phase === 'diagnosing' ||
      phase === 'stripping' ||
      phase === 'extracting-component') &&
    workTargetId
  ) {
    const wreck = findSalvageWreck(field, workTargetId);
    const inRange =
      wreck &&
      (phase === 'diagnosing'
        ? distressDiagnosisInRange(ship.position, wreck)
        : salvageWorkInRange(ship.position, wreck));
    if (wreck && !inRange) return clampPoint(workPoint(ship, wreck), field.width, field.height);
  }
  return null;
}

export function salvageCombatReturnRoute(
  phase: SalvageLocalPhase,
  elapsed: number
): {
  readonly phase: SalvageLocalPhase;
  readonly purpose?: SalvageApproachPurpose;
  readonly resumeWorkElapsed?: number;
} {
  if (phase === 'inspecting')
    return { phase: 'approaching', purpose: 'inspect', resumeWorkElapsed: elapsed };
  if (phase === 'diagnosing')
    return { phase: 'approaching', purpose: 'diagnose', resumeWorkElapsed: elapsed };
  if (phase === 'stripping')
    return { phase: 'approaching', purpose: 'strip', resumeWorkElapsed: elapsed };
  if (phase === 'extracting-component')
    return { phase: 'approaching', purpose: 'component', resumeWorkElapsed: elapsed };
  return { phase };
}

function salvageRouteBodies(field: SalvageField): RouteObstacle[] {
  const bodies: RouteObstacle[] = salvageFieldPhysicsBodies(field).map((body) => ({
    id: body.id,
    position: body.position,
    radius: body.radius,
    ...(body.collisionRadius !== undefined ? { collisionRadius: body.collisionRadius } : {}),
    routeBlocking: body.routeBlocking,
    velocity: body.physics.velocity,
  }));
  const knownIds = new Set(bodies.map((body) => body.id));
  for (const wreck of field.wrecks) {
    if (!wreck.id.startsWith('event-wreck-salvage-distress-') || knownIds.has(wreck.id)) continue;
    bodies.push({
      id: wreck.id,
      position: wreck.position,
      radius: wreck.radius,
      collisionRadius: wreck.radius,
      routeBlocking: true,
      velocity: wreck.driftVelocity ?? { x: 0, y: 0 },
    });
  }
  return bodies;
}

type SalvageRouteMotion = ReturnType<typeof routeMotionInputs>;

export function salvageRouteMotion(
  ship: LocalShipState,
  options: { readonly approachSpeed: number; readonly flightPerformance?: ShipFlightPerformance }
): SalvageRouteMotion | undefined {
  const performance = options.flightPerformance;
  if (!performance || performance.omnidirectional || !ship.velocity) return undefined;
  return routeMotionInputs(
    ship,
    performance.accelerationMetersPerSecond2,
    performance.turnRateRadiansPerSecond,
    options.approachSpeed
  );
}

export function planSalvageRoute(
  field: SalvageField,
  from: WorldPoint,
  target: WorldPoint,
  shipLengthMeters: number,
  workWreckId?: string,
  motion?: SalvageRouteMotion,
  preview = false
): readonly WorldPoint[] {
  const clearance = Math.max(32, shipLengthMeters * 0.46);
  const asteroids = [
    ...salvageRouteBodies(field),
    ...trafficRouteBodies(fieldTrafficObstacles(field, 'player')),
  ];
  const options = (destination: WorldPoint) => ({
    start: from,
    target: destination,
    asteroids,
    clearance,
    ...(motion ? { ...motion, minimumClearance: clearance } : {}),
    width: field.width,
    height: field.height,
  });
  const preferred: PreviewedRoutePlan = preview
    ? planPointRouteWithPreview(options(target))
    : planPointRoute(options(target));
  if (preferred.route.length >= 2 && (!workWreckId || !preferred.compromised)) {
    return rememberRouteFlight(preferred.route, preferred.flightPreview);
  }

  const wreck = field.wrecks.find((entry) => entry.id === workWreckId);
  if (!wreck) return workWreckId ? [] : preferred.route;
  const radius = Math.max(
    wreck.radius +
      (wreck.id.startsWith('event-wreck-salvage-distress-')
        ? DISTRESS_DIAGNOSIS_STANDOFF
        : WORK_STANDOFF),
    Math.hypot(target.x - wreck.position.x, target.y - wreck.position.y)
  );
  const route = planWorkApproachRoute(options(target), wreck.position, radius, target);
  return preview ? rememberRouteFlight(route, traceRouteFlight(options(target), route)) : route;
}

export function salvageTrafficSolids(field: SalvageField) {
  return salvageFieldPhysicsBodies(field).filter((rock) => rock.routeBlocking);
}

export function reviewSalvageTrafficRoute(
  field: SalvageField,
  from: WorldPoint,
  route: readonly WorldPoint[],
  index: number,
  shipLengthMeters: number,
  destination?: WorldPoint,
  motion?: SalvageRouteMotion
): { readonly route: readonly WorldPoint[]; readonly index: number } {
  const clearance = Math.max(32, shipLengthMeters * 0.46);
  return reviewFieldTrafficRoute(
    {
      start: from,
      asteroids: salvageRouteBodies(field),
      clearance,
      ...(motion ? { ...motion, minimumClearance: clearance } : {}),
      width: field.width,
      height: field.height,
    },
    route,
    index,
    fieldTrafficObstacles(field, 'player'),
    destination
  );
}

export function reviewSalvageNavigation(
  field: SalvageField,
  ship: LocalShipState,
  phase: SalvageLocalPhase,
  wreckId: string | null,
  route: readonly WorldPoint[],
  index: number,
  shipLengthMeters: number,
  navigationTarget?: WorldPoint,
  motion?: SalvageRouteMotion
): {
  readonly route: readonly WorldPoint[];
  readonly index: number;
  readonly target?: WorldPoint;
} {
  if (phase === 'approaching') {
    const destination = movingSalvageWorkDestination(field, ship, wreckId, route);
    if (destination) {
      return {
        route: planSalvageRoute(
          field,
          ship.position,
          destination,
          shipLengthMeters,
          wreckId ?? undefined,
          motion
        ),
        index: 1,
        target: destination,
      };
    }
  }
  return reviewSalvageTrafficRoute(
    field,
    ship.position,
    route,
    index,
    shipLengthMeters,
    navigationTarget,
    motion
  );
}

export function createInitialSalvageShip(field: SalvageField): LocalShipState {
  return {
    position: seededLocalGate(field.width, field.height, field.seed),
    velocity: { x: 0, y: 0 },
    headingRadians: 0,
    get speed() {
      return (
        this.velocity.x * Math.cos(this.headingRadians) +
        this.velocity.y * Math.sin(this.headingRadians)
      );
    },
    turnRateRadiansPerSecond: 0,
    angularThrust: 0,
    lateralThrust: 0,
    longitudinalThrust: 0,
  };
}
