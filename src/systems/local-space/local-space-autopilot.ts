import type { LocalShipState } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import {
  ROUTE_ACCELERATION_MARGIN,
  routeCornerRequiresStop,
  routeLateralSpeed,
  routePlannedSpeed,
  routeShouldStrafe,
  routePhysicalSpeed,
  type RouteSpeedProfile,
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
    ? routeLateralSpeed(cruiseSpeed)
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
    referenceSpeed: Math.max(performance?.combatSpeed ?? cruiseSpeed, routePhysicalSpeed(ship)),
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

interface RouteMotionOptions {
  readonly cruiseSpeed: number;
  readonly deltaSeconds: number;
  readonly brakeAtFinalWaypoint: boolean;
  readonly allowReverseCorrection: boolean;
  readonly turnRateMultiplier: number;
  readonly performance: ShipFlightPerformance | undefined;
  readonly bounds: ShipFlightBounds | undefined;
}

function routeSpeedProfile(options: RouteMotionOptions): RouteSpeedProfile {
  return {
    cruiseSpeed: options.cruiseSpeed,
    acceleration: options.performance?.accelerationMetersPerSecond2 ?? 30,
    turnRate:
      options.performance?.turnRateRadiansPerSecond ?? MAX_TURN_RATE * options.turnRateMultiplier,
    brakeAtEnd: options.brakeAtFinalWaypoint,
  };
}

function routePerformance(options: RouteMotionOptions, speed: number): ShipFlightPerformance {
  const profile = routeSpeedProfile(options);
  const performance: ShipFlightPerformance = options.performance ?? {
    combatSpeed: profile.cruiseSpeed,
    turnRateRadiansPerSecond: profile.turnRate,
    accelerationMetersPerSecond2: profile.acceleration,
  };
  if (speed >= profile.cruiseSpeed) return performance;
  return { ...performance, maneuver: { ...performance.maneuver, boostActive: false } };
}

function advanceCommittedRouteStep(
  ship: LocalShipState,
  route: readonly WorldPoint[],
  index: number,
  waypoint: WorldPoint,
  escape: boolean,
  options: RouteMotionOptions
): { stop: boolean; speed: number } {
  const profile = routeSpeedProfile(options);
  const lateral =
    !escape &&
    !options.performance?.omnidirectional &&
    routeShouldStrafe(ship, route, index, profile);
  const final = index === route.length - 1;
  const stop = final || escape || lateral || routeCornerRequiresStop(route, index);
  const speed = escape
    ? profile.cruiseSpeed
    : routePlannedSpeed(ship.position, route, index, profile);
  const range = distance(ship.position, waypoint);
  if (lateral) {
    advanceFixedHeadingCorrection(
      ship,
      waypoint,
      profile.cruiseSpeed,
      options.deltaSeconds,
      range,
      options.performance,
      options.bounds,
      true
    );
    return { stop, speed: routeLateralSpeed(profile.cruiseSpeed) };
  }
  advanceRouteMotion(
    ship,
    waypoint,
    speed,
    options.deltaSeconds,
    range,
    stop,
    escape || (stop && (!final || options.brakeAtFinalWaypoint)),
    options.allowReverseCorrection,
    options.turnRateMultiplier,
    routePerformance(options, speed),
    options.bounds
  );
  return { stop, speed };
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
  const finalWaypoint = !escape && index === route.length - 1;
  const trial = traffic ? copyFlightPose(ship) : ship;
  const motion = advanceCommittedRouteStep(trial, route, index, waypoint, Boolean(escape), {
    cruiseSpeed,
    deltaSeconds,
    brakeAtFinalWaypoint,
    allowReverseCorrection,
    turnRateMultiplier,
    performance,
    bounds,
  });
  const arrived = routeWaypointReached(trial, route, index, waypoint, motion.stop, escape);
  const intendedNext = intendedRouteStep(start, waypoint, motion.speed, deltaSeconds, true);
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
  if (omni) {
    ship.turnRateRadiansPerSecond = 0;
    ship.angularThrust = 0;
  } else {
    const authority = performance?.authority;
    turnShipTowardHeading(ship, desiredHeading, turnRate, deltaSeconds, authority);
  }
  ship.lateralThrust = 0;

  const desiredSpeed =
    brakeAtFinalWaypoint && finalWaypoint
      ? terminalApproachSpeed(
          cruiseSpeed,
          remainingDistance,
          (performance?.accelerationMetersPerSecond2 ?? 30) * ROUTE_ACCELERATION_MARGIN,
          deltaSeconds
        )
      : cruiseSpeed;
  const dx = waypoint.x - ship.position.x;
  const dy = waypoint.y - ship.position.y;
  const magnitude = Math.hypot(dx, dy);
  const translation = magnitude > 0 ? { x: dx / magnitude, y: dy / magnitude } : { x: 0, y: 0 };
  applySteeredShipThrust(ship, {
    headingError: initialHeadingError,
    referenceSpeed: Math.max(performance?.combatSpeed ?? cruiseSpeed, routePhysicalSpeed(ship)),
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
