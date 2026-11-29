import type { WorldPoint } from '../../core/world-types';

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
import { planPointRoute, type RouteObstacle } from '../local-space/local-space-navigation';
import type { PhysicalShipState } from '../../core/physical-ship-state';
import {
  shipFlightBounds,
  turnShipTowardHeading,
  type ShipFlightBounds,
  type ShipFlightPerformance,
} from '../../core/ship-flight-physics';
import { advancePositionKeeping } from '../local-space/local-space-station-keeping';
import { withinWorkRange, workPointFromDirection } from '../local-space/local-space-work-geometry';
import { salvageFieldPhysicsBodies } from './salvage-container-motion';
import {
  fieldTrafficObstacles,
  reviewFieldTrafficRoute,
  trafficRouteBodies,
} from '../navigation/field-traffic-obstacles';

export const WORK_STANDOFF = 105;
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
  bounds: ShipFlightBounds
): void {
  turnShipTowardHeading(
    ship,
    Math.atan2(target.y - ship.position.y, target.x - ship.position.x),
    performance?.turnRateRadiansPerSecond ?? 0.4,
    deltaSeconds
  );
  advancePositionKeeping(ship, hold, deltaSeconds, performance, 8, 0.4, bounds);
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
    bounds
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
  if (!wreck || !endpoint) return null;
  const destination = clampPoint(workPoint(ship, wreck), field.width, field.height);
  return Math.hypot(destination.x - endpoint.x, destination.y - endpoint.y) > 12
    ? destination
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

export function planSalvageRoute(
  field: SalvageField,
  from: WorldPoint,
  target: WorldPoint,
  shipLengthMeters: number,
  workWreckId?: string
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
    width: field.width,
    height: field.height,
    searchOrder: 'grid-first' as const,
  });
  const preferred = planPointRoute(options(target));
  if (preferred.route.length >= 2) return preferred.route;

  const wreck = field.wrecks.find((entry) => entry.id === workWreckId);
  if (!wreck) return preferred.route;
  const radius = Math.max(
    wreck.radius +
      (wreck.id.startsWith('event-wreck-salvage-distress-')
        ? DISTRESS_DIAGNOSIS_STANDOFF
        : WORK_STANDOFF),
    Math.hypot(target.x - wreck.position.x, target.y - wreck.position.y)
  );
  const baseAngle = Math.atan2(target.y - wreck.position.y, target.x - wreck.position.x);
  const candidates = Array.from({ length: 16 }, (_, index) => {
    const alternating = index === 0 ? 0 : Math.ceil(index / 2) * (index % 2 === 0 ? -1 : 1);
    const angle = baseAngle + alternating * ((Math.PI * 2) / 16);
    return clampPoint(
      {
        x: wreck.position.x + Math.cos(angle) * radius,
        y: wreck.position.y + Math.sin(angle) * radius,
      },
      field.width,
      field.height
    );
  });
  const alternatives = candidates
    .map((destination) => planPointRoute(options(destination)))
    .filter((plan) => plan.route.length >= 2)
    .sort((left, right) => routeLength(left.route) - routeLength(right.route));
  return alternatives[0]?.route ?? [];
}

function routeLength(route: readonly WorldPoint[]): number {
  let length = 0;
  for (let index = 1; index < route.length; index += 1) {
    length += Math.hypot(
      route[index]!.x - route[index - 1]!.x,
      route[index]!.y - route[index - 1]!.y
    );
  }
  return length;
}

export function salvageTrafficSolids(field: SalvageField) {
  return salvageFieldPhysicsBodies(field).filter((rock) => rock.routeBlocking);
}

export function reviewSalvageTrafficRoute(
  field: SalvageField,
  from: WorldPoint,
  route: readonly WorldPoint[],
  index: number,
  shipLengthMeters: number
): { readonly route: readonly WorldPoint[]; readonly index: number } {
  return reviewFieldTrafficRoute(
    {
      start: from,
      asteroids: salvageRouteBodies(field),
      clearance: Math.max(32, shipLengthMeters * 0.46),
      width: field.width,
      height: field.height,
    },
    route,
    index,
    fieldTrafficObstacles(field, 'player')
  );
}

export function reviewSalvageNavigation(
  field: SalvageField,
  ship: LocalShipState,
  phase: SalvageLocalPhase,
  wreckId: string | null,
  route: readonly WorldPoint[],
  index: number,
  shipLengthMeters: number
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
          wreckId ?? undefined
        ),
        index: 1,
        target: destination,
      };
    }
  }
  return reviewSalvageTrafficRoute(field, ship.position, route, index, shipLengthMeters);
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
