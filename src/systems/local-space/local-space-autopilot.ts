import type { LocalShipState } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import {
  ROUTE_ACCELERATION_MARGIN,
  routeCornerRequiresStop,
  routeLateralSpeed,
  routePlannedSpeed,
  routeShouldStrafe,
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
import {
  completeTrafficEscape,
  endTrafficLeg,
  noteTrafficProgress,
} from '../navigation/field-traffic-priority';
import {
  autopilotEscape,
  intendedRouteStep,
  recoveryTraffic,
  autopilotTrafficStepClear,
  type AutopilotTraffic,
} from './local-space-autopilot-traffic';
import { distance, heading } from './local-space-motion';
import {
  routeSpeedProfile,
  routePerformance,
  routeTranslation,
  routeCornerCapture,
  routeEntryLimitedSpeed,
  routeGuidancePoint,
  type RouteMotionOptions,
} from './local-space-route-motion-policy';

const MAX_TURN_RATE = 1.15;
const REVERSE_CORRECTION_DISTANCE = 120;
const REVERSE_HEADING_THRESHOLD = Math.PI * 0.58;
const MAX_REVERSE_SPEED = 18;
const ARRIVAL_POSITION_TOLERANCE = 0.5;
const CORNER_STOP_TOLERANCE = 1.5;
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

function advanceReverseCorrection(
  ship: LocalShipState,
  waypoint: WorldPoint,
  cruiseSpeed: number,
  deltaSeconds: number,
  remainingDistance: number,
  performance?: ShipFlightPerformance,
  bounds?: ShipFlightBounds
): void {
  advanceFixedHeadingCorrection(
    ship,
    waypoint,
    cruiseSpeed,
    deltaSeconds,
    remainingDistance,
    performance,
    bounds
  );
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

function advanceCommittedRouteStep(
  ship: LocalShipState,
  route: readonly WorldPoint[],
  index: number,
  waypoint: WorldPoint,
  escape: boolean,
  options: RouteMotionOptions
): { stop: boolean; speed: number; constrained: boolean } {
  const profile = routeSpeedProfile(options, MAX_TURN_RATE);
  // A direct order or omnidirectional hull does not need a corner controller.
  const constrained = !escape && !options.performance?.omnidirectional && route.length > 2;
  const lateral = constrained && routeShouldStrafe(ship, route, index, profile);
  const final = index === route.length - 1;
  const cornerStop = constrained && routeCornerRequiresStop(route, index);
  const stop = final || escape || cornerStop;
  const planned = constrained
    ? routePlannedSpeed(ship.position, route, index, profile)
    : profile.cruiseSpeed;
  const speed = routeEntryLimitedSpeed(ship, waypoint, index, planned, profile, options, escape);
  const range = distance(ship.position, waypoint);
  if (cornerStop && range <= CORNER_STOP_TOLERANCE) {
    ship.angularThrust = 0;
    ship.turnRateRadiansPerSecond = 0;
    brakeShip(ship, options.deltaSeconds, options.performance, options.bounds);
    return { stop, speed: 0, constrained };
  }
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
    return { stop, speed: routeLateralSpeed(profile.cruiseSpeed), constrained };
  }
  advanceRouteMotion(
    ship,
    routeGuidancePoint(ship, route, index, waypoint, constrained && !stop),
    speed,
    options.deltaSeconds,
    range,
    stop,
    escape || (stop && (!final || options.brakeAtFinalWaypoint)),
    options.allowReverseCorrection,
    options.turnRateMultiplier,
    constrained || speed < planned
      ? routePerformance(options, profile, speed)
      : options.performance,
    options.bounds,
    constrained
  );
  return { stop, speed, constrained };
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
  const escape = autopilotEscape(ship, route[index] ?? traffic?.destination, traffic, bounds);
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
  const arrived = routeWaypointReached(
    trial,
    route,
    index,
    waypoint,
    motion.stop,
    escape,
    motion.constrained
  );
  const intendedNext = intendedRouteStep(start, waypoint, motion.speed, deltaSeconds, motion.stop);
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
  bounds?: ShipFlightBounds,
  constrained = false
): void {
  const canCorrectReverse = canReverseToFinalWaypoint(
    ship,
    waypoint,
    remainingDistance,
    finalWaypoint,
    allowReverseCorrection
  );
  if (!performance?.omnidirectional && canCorrectReverse) {
    advanceReverseCorrection(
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
    bounds,
    constrained
  );
}

function routeWaypointReached(
  ship: LocalShipState,
  route: readonly WorldPoint[],
  index: number,
  waypoint: WorldPoint,
  finalWaypoint: boolean,
  escape: WorldPoint | null | undefined,
  constrained: boolean
): boolean {
  if (!finalWaypoint && !escape) {
    return routeWaypointPassed(
      ship.position,
      waypoint,
      route[index - 1],
      constrained
        ? routeCornerCapture(route, index, routeWaypointCaptureRadius(routePhysicalSpeed(ship)))
        : routeWaypointCaptureRadius(routePhysicalSpeed(ship))
    );
  }
  const tolerance =
    constrained && !escape && index < route.length - 1
      ? CORNER_STOP_TOLERANCE
      : ARRIVAL_POSITION_TOLERANCE;
  return (
    distance(ship.position, waypoint) <= tolerance &&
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
  bounds?: ShipFlightBounds,
  constrained = false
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

  const terminal = brakeAtFinalWaypoint && finalWaypoint;
  const desiredSpeed = terminal
    ? terminalApproachSpeed(
        cruiseSpeed,
        remainingDistance,
        (performance?.accelerationMetersPerSecond2 ?? 30) *
          (constrained || remainingTurn > 0.35 ? ROUTE_ACCELERATION_MARGIN : 1),
        deltaSeconds
      )
    : cruiseSpeed;
  applySteeredShipThrust(ship, {
    headingError: initialHeadingError,
    referenceSpeed: performance?.combatSpeed ?? cruiseSpeed,
    ...routeTranslation(ship.position, waypoint, omni, constrained, terminal, initialHeadingError),
    ...(omni || (constrained && Math.abs(initialHeadingError) < 0.12)
      ? { translationMultiplier: 1 }
      : {}),
    ...routeCommandContext(terminal, performance, bounds),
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
