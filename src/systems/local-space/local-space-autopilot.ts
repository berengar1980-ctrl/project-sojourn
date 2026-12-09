import type { LocalShipState } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import {
  routePhysicalSpeed,
  routeWaypointCaptureRadius,
  routeWaypointPassed,
} from '../../core/field-geometry';
import {
  brakeShip,
  applySteeredShipThrust,
  flightAngleDelta,
  turnShipTowardHeading,
  type ShipFlightBounds,
  type ShipFlightPerformance,
} from '../../core/ship-flight-physics';
import { ensurePhysicalShipVelocity } from '../../core/physical-ship-state';
import type { FieldRouteObstacle } from '../../core/field-traffic-types';
import { trafficStepClear } from '../navigation/field-traffic-obstacles';
import {
  beginTrafficLeg,
  completeTrafficEscape,
  endTrafficLeg,
  noteTrafficProgress,
  needsTrafficEscape,
  trafficEscapeWaypoint,
} from '../navigation/field-traffic-priority';
import { distance, heading } from './local-space-motion';

const MAX_TURN_RATE = 1.15;
const REVERSE_CORRECTION_DISTANCE = 120;
const REVERSE_HEADING_THRESHOLD = Math.PI * 0.58;
const MAX_REVERSE_SPEED = 18;
const ARRIVAL_POSITION_TOLERANCE = 0.5;
const ARRIVAL_SPEED_TOLERANCE = 0.1;
const STOP_CORNER_ANGLE = 0.75;
const ROUTE_ACCELERATION_MARGIN = 0.4;

export interface RouteAdvanceResult {
  readonly nextIndex: number;
  readonly completed: boolean;
}

export function resetAutopilotMotion(ship: LocalShipState): void {
  endTrafficLeg(ship);
  // Reset the order and indicators, not the physical velocity.
  ship.turnRateRadiansPerSecond = 0;
  ship.angularThrust = 0;
  ship.lateralThrust = 0;
  ship.longitudinalThrust = 0;
  delete ship.rcsOnly;
}

function canReverseToFinalWaypoint(
  ship: LocalShipState,
  waypoint: WorldPoint,
  remainingDistance: number,
  finalWaypoint: boolean,
  allowReverseCorrection: boolean
): boolean {
  if (
    !allowReverseCorrection ||
    !finalWaypoint ||
    remainingDistance > REVERSE_CORRECTION_DISTANCE
  ) {
    return false;
  }

  const targetHeading = heading(ship.position, waypoint);
  return (
    Math.abs(flightAngleDelta(ship.headingRadians, targetHeading)) >= REVERSE_HEADING_THRESHOLD
  );
}

function advanceFixedHeadingCorrection(
  ship: LocalShipState,
  waypoint: WorldPoint,
  cruiseSpeed: number,
  deltaSeconds: number,
  remainingDistance: number,
  performance?: ShipFlightPerformance,
  bounds?: ShipFlightBounds,
  lateral = false
): void {
  const correctionSpeed = lateral
    ? Math.min(32, cruiseSpeed * 0.32)
    : Math.min(MAX_REVERSE_SPEED, cruiseSpeed * 0.24);
  const targetSpeed = terminalApproachSpeed(
    correctionSpeed,
    remainingDistance,
    (performance?.accelerationMetersPerSecond2 ?? 30) * (lateral ? 0.4 : 1),
    deltaSeconds
  );
  const direction = heading(ship.position, waypoint);
  ship.turnRateRadiansPerSecond = 0;
  ship.angularThrust = 0;
  applySteeredShipThrust(ship, {
    headingError: 0,
    referenceSpeed: performance?.combatSpeed ?? cruiseSpeed,
    translation: { x: Math.cos(direction), y: Math.sin(direction) },
    translationMultiplier: lateral ? 0.4 : 1,
    maneuver: { ...performance?.maneuver, boostActive: false },
    targetSpeed,
    acceleration: performance?.accelerationMetersPerSecond2 ?? 30,
    deltaSeconds,
    ...(performance?.authority ? { authority: performance.authority } : {}),
    ...(bounds ? { bounds } : {}),
  });
}

function terminalApproachSpeed(
  cruiseSpeed: number,
  range: number,
  acceleration: number,
  dt: number
): number {
  if (range <= ARRIVAL_POSITION_TOLERANCE) return 0;
  return Math.min(cruiseSpeed, Math.sqrt(2 * acceleration * range), range / Math.max(dt, 0.001));
}

/** The same committed polyline defines the brake and translation decisions. */
function routeCornerAngle(route: readonly WorldPoint[], index: number): number {
  const previous = route[index - 1];
  const corner = route[index];
  const next = route[index + 1];
  if (!previous || !corner || !next) return 0;
  if (distance(previous, corner) < 0.01 || distance(corner, next) < 0.01) return 0;
  return Math.abs(flightAngleDelta(heading(previous, corner), heading(corner, next)));
}

function isStopCorner(route: readonly WorldPoint[], index: number): boolean {
  return routeCornerAngle(route, index) >= STOP_CORNER_ANGLE;
}

/** Short transverse legs can be flown without yawing the hull twice. */
function canStrafeRouteLeg(
  ship: LocalShipState,
  route: readonly WorldPoint[],
  index: number,
  cruiseSpeed: number,
  performance?: ShipFlightPerformance
): boolean {
  const previous = route[index - 1];
  const target = route[index];
  if (!previous || !target || performance?.omnidirectional) return false;
  if (!isStopCorner(route, index - 1)) return false;
  const length = distance(previous, target);
  const error = Math.abs(flightAngleDelta(ship.headingRadians, heading(previous, target)));
  return length <= Math.max(100, cruiseSpeed * 3.2) && Math.abs(error - Math.PI / 2) < 0.32;
}

function cornerSpeedLimit(
  route: readonly WorldPoint[],
  index: number,
  acceleration: number,
  turnRate: number
): number {
  const angle = routeCornerAngle(route, index);
  if (angle >= STOP_CORNER_ANGLE) return 0;
  if (angle < 0.025) return Infinity;
  const corner = route[index]!;
  const length = Math.min(distance(route[index - 1]!, corner), distance(corner, route[index + 1]!));
  const radius = length / (2 * Math.sin(angle / 2));
  return Math.min(Math.sqrt(acceleration * radius), turnRate * radius) * 0.75;
}

/** Look through the rounded samples, not just at the next waypoint. */
function plannedRouteSpeed(
  ship: LocalShipState,
  route: readonly WorldPoint[],
  index: number,
  cruiseSpeed: number,
  turnRateMultiplier: number,
  brakeAtFinalWaypoint: boolean,
  performance?: ShipFlightPerformance
): number {
  const acceleration =
    (performance?.accelerationMetersPerSecond2 ?? 30) * ROUTE_ACCELERATION_MARGIN;
  const turnRate = performance?.turnRateRadiansPerSecond ?? MAX_TURN_RATE * turnRateMultiplier;
  let range = distance(ship.position, route[index]!);
  let speed = cruiseSpeed;
  for (let cursor = index; cursor < route.length; cursor += 1) {
    const final = cursor === route.length - 1;
    const cornerSpeed =
      final && brakeAtFinalWaypoint ? 0 : cornerSpeedLimit(route, cursor, acceleration, turnRate);
    speed = Math.min(speed, Math.sqrt(cornerSpeed ** 2 + 2 * acceleration * range));
    if (range > cruiseSpeed ** 2 / (2 * Math.max(0.01, acceleration))) break;
    if (!final) range += distance(route[cursor]!, route[cursor + 1]!);
  }
  return speed;
}

interface AutopilotTraffic {
  readonly obstacles: readonly FieldRouteObstacle[];
  readonly clearance: number;
  readonly solids?: () => readonly FieldRouteObstacle[];
  /** Original order remains available while its route is temporarily empty. */
  readonly destination?: WorldPoint;
  /** Field workers already coordinate their leg and escape before delegating flight. */
  readonly manageLeg?: boolean;
}

function autopilotEscape(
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

function intendedRouteStep(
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

export function advanceAutopilotRoute(
  ship: LocalShipState,
  route: readonly WorldPoint[],
  index: number,
  cruiseSpeed: number,
  deltaSeconds: number,
  brakeAtFinalWaypoint: boolean,
  allowReverseCorrection = false,
  turnRateMultiplier = 1,
  traffic?: AutopilotTraffic,
  performance?: ShipFlightPerformance,
  bounds?: ShipFlightBounds
): RouteAdvanceResult {
  if (route.length && index >= route.length) return { nextIndex: index, completed: true };
  ensurePhysicalShipVelocity(ship);
  const start = { ...ship.position };
  const escape = autopilotEscape(
    ship,
    traffic?.destination ?? route[route.length - 1],
    traffic,
    bounds
  );
  if (escape === null || (!route.length && !escape)) {
    brakeShip(ship, deltaSeconds, performance, bounds);
    noteTrafficProgress(ship, deltaSeconds, true);
    return { nextIndex: index, completed: false };
  }
  const waypoint = escape ?? route[index]!;
  const remainingDistance = distance(ship.position, waypoint);
  const finalWaypoint = !escape && index === route.length - 1;

  const trial = traffic ? copyFlightPose(ship) : ship;
  const lateral = !escape && canStrafeRouteLeg(ship, route, index, cruiseSpeed, performance);
  const stop = finalWaypoint || Boolean(escape) || lateral || isStopCorner(route, index);
  const routeSpeed = escape
    ? cruiseSpeed
    : plannedRouteSpeed(
        ship,
        route,
        index,
        cruiseSpeed,
        turnRateMultiplier,
        brakeAtFinalWaypoint,
        performance
      );
  const limitedPerformance =
    performance && routeSpeed < cruiseSpeed
      ? { ...performance, maneuver: { ...performance.maneuver, boostActive: false } }
      : performance;
  if (lateral) {
    advanceFixedHeadingCorrection(
      trial,
      waypoint,
      cruiseSpeed,
      deltaSeconds,
      remainingDistance,
      performance,
      bounds,
      true
    );
  } else {
    advanceRouteMotion(
      trial,
      waypoint,
      routeSpeed,
      deltaSeconds,
      remainingDistance,
      stop,
      stop && (!finalWaypoint || brakeAtFinalWaypoint),
      allowReverseCorrection,
      turnRateMultiplier,
      limitedPerformance,
      bounds
    );
  }

  const arrived = routeWaypointReached(trial, route, index, waypoint, stop, escape);
  const intendedNext = intendedRouteStep(
    start,
    waypoint,
    lateral ? Math.min(32, cruiseSpeed * 0.32) : routeSpeed,
    deltaSeconds,
    true
  );
  if (
    traffic &&
    !autopilotTrafficStepClear(
      ship,
      start,
      trial.position,
      intendedNext,
      deltaSeconds,
      recoveryTraffic(traffic, escape)
    )
  ) {
    // Reject the translation, not the turn. Otherwise a ship facing a rock
    // repeatedly proposes the same blocked step and can never turn clear.
    commitFlightRotation(ship, trial);
    brakeShip(ship, deltaSeconds, performance, bounds);
    noteTrafficProgress(ship, deltaSeconds, true);
    return { nextIndex: index, completed: false };
  }
  if (traffic) commitFlightPose(ship, trial);
  return finishRouteProgress(
    ship,
    route,
    index,
    arrived,
    finalWaypoint,
    escape,
    traffic,
    deltaSeconds
  );
}

function advanceRouteMotion(
  ship: LocalShipState,
  waypoint: WorldPoint,
  cruiseSpeed: number,
  deltaSeconds: number,
  remainingDistance: number,
  finalWaypoint: boolean,
  brakeAtFinalWaypoint: boolean,
  allowReverseCorrection: boolean,
  turnRateMultiplier: number,
  performance?: ShipFlightPerformance,
  bounds?: ShipFlightBounds
): void {
  const canCorrectReverse = canReverseToFinalWaypoint(
    ship,
    waypoint,
    remainingDistance,
    finalWaypoint,
    allowReverseCorrection
  );
  if (!performance?.omnidirectional && canCorrectReverse) {
    advanceFixedHeadingCorrection(
      ship,
      waypoint,
      cruiseSpeed,
      deltaSeconds,
      remainingDistance,
      performance,
      bounds
    );
    return;
  }
  advanceForwardRoute(
    ship,
    waypoint,
    cruiseSpeed,
    deltaSeconds,
    remainingDistance,
    finalWaypoint,
    brakeAtFinalWaypoint,
    turnRateMultiplier,
    performance,
    bounds
  );
}

function routeWaypointReached(
  ship: LocalShipState,
  route: readonly WorldPoint[],
  index: number,
  waypoint: WorldPoint,
  finalWaypoint: boolean,
  escape: WorldPoint | null | undefined
): boolean {
  if (!finalWaypoint && !escape) {
    return routeWaypointPassed(
      ship.position,
      waypoint,
      route[index - 1],
      Math.min(4, routeWaypointCaptureRadius(routePhysicalSpeed(ship)))
    );
  }
  return (
    distance(ship.position, waypoint) <= ARRIVAL_POSITION_TOLERANCE &&
    Math.hypot(ship.velocity.x, ship.velocity.y) <= ARRIVAL_SPEED_TOLERANCE
  );
}

function finishRouteProgress(
  ship: LocalShipState,
  route: readonly WorldPoint[],
  index: number,
  arrived: boolean,
  finalWaypoint: boolean,
  escape: WorldPoint | null | undefined,
  traffic: AutopilotTraffic | undefined,
  deltaSeconds: number
): RouteAdvanceResult {
  if (traffic) noteTrafficProgress(ship, deltaSeconds, false);
  if (!arrived) return { nextIndex: index, completed: false };
  if (escape) {
    completeTrafficEscape(ship);
    return { nextIndex: index, completed: false };
  }
  const nextIndex = index + 1;
  if (finalWaypoint && nextIndex >= route.length && traffic?.manageLeg !== false)
    endTrafficLeg(ship);
  return { nextIndex, completed: nextIndex >= route.length };
}

function copyFlightPose(ship: LocalShipState): LocalShipState {
  return { ...ship, position: { ...ship.position }, velocity: { ...ship.velocity } };
}

function commitFlightRotation(ship: LocalShipState, trial: LocalShipState): void {
  ship.headingRadians = trial.headingRadians;
  ship.angularThrust = trial.angularThrust;
  ship.turnRateRadiansPerSecond = trial.turnRateRadiansPerSecond;
}

/** Commit one previously integrated, collision-checked step. */
function commitFlightPose(ship: LocalShipState, trial: LocalShipState): void {
  Object.assign(ship.position, trial.position);
  Object.assign(ship.velocity, trial.velocity);
  commitFlightRotation(ship, trial);
  Object.assign(ship, {
    lateralThrust: trial.lateralThrust,
    longitudinalThrust: trial.longitudinalThrust,
  });
  if (!trial.rcsOnly) delete ship.rcsOnly;
}

function recoveryTraffic(
  traffic: AutopilotTraffic,
  escape: WorldPoint | null | undefined
): AutopilotTraffic {
  return escape && traffic.solids
    ? { ...traffic, obstacles: [...traffic.solids(), ...traffic.obstacles] }
    : traffic;
}

function autopilotTrafficStepClear(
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

function routeCommandContext(
  terminal: boolean,
  performance?: ShipFlightPerformance,
  bounds?: ShipFlightBounds
) {
  return {
    maneuver: {
      ...performance?.maneuver,
      boostActive: !terminal && !!performance?.maneuver?.boostActive,
    },
    acceleration: performance?.accelerationMetersPerSecond2 ?? 30,
    ...(performance?.authority ? { authority: performance.authority } : {}),
    ...(bounds ? { bounds } : {}),
  };
}

function advanceForwardRoute(
  ship: LocalShipState,
  waypoint: WorldPoint,
  cruiseSpeed: number,
  deltaSeconds: number,
  remainingDistance: number,
  finalWaypoint: boolean,
  brakeAtFinalWaypoint: boolean,
  turnRateMultiplier: number,
  performance?: ShipFlightPerformance,
  bounds?: ShipFlightBounds
): void {
  const desiredHeading = heading(ship.position, waypoint);
  const omni = performance?.omnidirectional === true;
  const initialHeadingError = omni ? 0 : flightAngleDelta(ship.headingRadians, desiredHeading);
  const turnRate = performance?.turnRateRadiansPerSecond ?? MAX_TURN_RATE * turnRateMultiplier;
  let remainingTurn = 0;
  if (omni) {
    ship.turnRateRadiansPerSecond = 0;
    ship.angularThrust = 0;
  } else {
    const authority = performance?.authority;
    const turn = turnShipTowardHeading(ship, desiredHeading, turnRate, deltaSeconds, authority);
    remainingTurn = Math.abs(turn);
  }
  ship.lateralThrust = 0;

  const desiredSpeed =
    brakeAtFinalWaypoint && finalWaypoint
      ? terminalApproachSpeed(
          cruiseSpeed,
          remainingDistance,
          (performance?.accelerationMetersPerSecond2 ?? 30) *
            (remainingTurn > 0.35 ? 0.4 : ROUTE_ACCELERATION_MARGIN),
          deltaSeconds
        )
      : cruiseSpeed;
  const dx = waypoint.x - ship.position.x;
  const dy = waypoint.y - ship.position.y;
  const magnitude = Math.hypot(dx, dy);
  const translation = magnitude > 0 ? { x: dx / magnitude, y: dy / magnitude } : { x: 0, y: 0 };
  applySteeredShipThrust(ship, {
    headingError: initialHeadingError,
    referenceSpeed: performance?.combatSpeed ?? cruiseSpeed,
    translation,
    translationMultiplier: omni || Math.abs(initialHeadingError) < 0.12 ? 1 : 0.4,
    ...routeCommandContext(brakeAtFinalWaypoint && finalWaypoint, performance, bounds),
    targetSpeed: desiredSpeed,
    deltaSeconds,
  });
}

export function faceAutopilotTarget(
  ship: LocalShipState,
  target: WorldPoint,
  deltaSeconds: number,
  turnRateMultiplier = 1,
  performance?: ShipFlightPerformance,
  bounds?: ShipFlightBounds
): boolean {
  const desiredHeading = heading(ship.position, target);
  const turnRate = performance?.turnRateRadiansPerSecond ?? MAX_TURN_RATE * turnRateMultiplier;
  const remaining = turnShipTowardHeading(
    ship,
    desiredHeading,
    turnRate,
    deltaSeconds,
    performance?.authority
  );
  brakeShip(ship, deltaSeconds, performance, bounds);
  return (
    Math.abs(remaining) <= 0.04 &&
    Math.hypot(ship.velocity.x, ship.velocity.y) <= ARRIVAL_SPEED_TOLERANCE
  );
}
