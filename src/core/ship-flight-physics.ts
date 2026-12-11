import type { PhysicalShipState } from './physical-ship-state';
import type { WorldPoint } from './world-types';
import { clamp, wrapAngle } from './numeric-geometry';
import type { FieldRouteObstacle } from './field-traffic-types';
import { pointToSegmentDistanceSquared, squaredDistance } from './field-geometry';

export interface ShipFlightBounds {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** Return the shared rectangular field limits, optionally inset from each edge. */
export function shipFlightBounds(width: number, height: number, inset = 0): ShipFlightBounds {
  return {
    left: inset,
    top: inset,
    right: Math.max(inset, width - inset),
    bottom: Math.max(inset, height - inset),
  };
}

/** Physical authority is independent of the order or game mode. */
export interface ShipFlightAuthority {
  readonly engineAvailable: boolean;
  readonly powerAvailable: boolean;
}

export interface ShipFlightPerformance {
  readonly combatSpeed: number;
  readonly omnidirectional?: boolean;
  readonly turnRateRadiansPerSecond: number;
  readonly accelerationMetersPerSecond2: number;
  readonly authority?: ShipFlightAuthority;
  readonly maneuver?: ShipManeuverContext;
}

export interface ShipManeuverAnchor {
  readonly kind: string;
  readonly position: WorldPoint;
  readonly radius: number;
}

/** Transient order inputs, not a second owner of ship or equipment state. */
export interface ShipManeuverContext {
  readonly boostActive?: boolean;
  readonly boostRampSeconds?: number;
  readonly tractorLocked?: boolean;
  readonly tractorAvailable?: boolean;
  readonly tractorRangeMeters?: number;
  readonly anchors?: readonly ShipManeuverAnchor[];
  /** Optional visual observer of the actual anchor selected by the flight command. */
  readonly onTractorAnchor?: (anchor: ShipManeuverAnchor) => void;
}

export const SHIP_BOOST_RAMP_SECONDS = 2;

export function shipTractorAccelerationFactor(
  position: WorldPoint,
  direction: WorldPoint,
  maneuver?: ShipManeuverContext
): number {
  const reach = maneuver?.tractorRangeMeters ?? 0;
  if (!maneuver?.boostActive || !maneuver.tractorAvailable || maneuver.tractorLocked || reach <= 0)
    return 1;
  const anchor = (maneuver.anchors ?? []).find((rock) => {
    if (rock.kind !== 'resource' || rock.radius < 35) return false;
    const dx = position.x - rock.position.x;
    const dy = position.y - rock.position.y;
    const distance = Math.hypot(dx, dy);
    return (
      distance > rock.radius + 40 &&
      distance <= reach &&
      (direction.x * dx + direction.y * dy) / distance >= 0.7
    );
  });
  if (anchor) maneuver.onTractorAnchor?.(anchor);
  return anchor ? 1.2 : 1;
}

function standardShipManeuver(
  position: WorldPoint,
  direction: WorldPoint,
  referenceSpeed: number,
  maneuver?: ShipManeuverContext
): Pick<ShipVelocityCommand, 'boost' | 'accelerationMultiplier' | 'targetSpeedCap' | 'maxSpeed'> {
  const boosted = maneuver?.boostActive === true;
  return {
    boost: {
      active: boosted,
      speedMultiplier: 1.65,
      accelerationRampMultiplier: 2.5,
      rampSeconds: maneuver?.boostRampSeconds ?? 0,
      rampDurationSeconds: SHIP_BOOST_RAMP_SECONDS,
    },
    accelerationMultiplier: shipTractorAccelerationFactor(position, direction, maneuver),
    ...(maneuver?.tractorLocked ? { targetSpeedCap: 25 } : {}),
    maxSpeed: maneuver?.tractorLocked ? 25 : referenceSpeed * (boosted ? 1.65 : 1.05),
  };
}

export interface ShipBoostCommand {
  readonly active: boolean;
  readonly speedMultiplier: number;
  readonly accelerationRampMultiplier: number;
  readonly rampSeconds: number;
  readonly rampDurationSeconds: number;
}

export interface ShipVelocityCommand {
  readonly direction: WorldPoint;
  readonly targetSpeed: number;
  readonly acceleration: number;
  readonly deltaSeconds: number;
  readonly accelerationMultiplier?: number;
  readonly rcsMultiplier?: number;
  readonly accelerationFraction?: number;
  readonly boost?: ShipBoostCommand;
  readonly targetSpeedCap?: number;
  readonly maxSpeed?: number;
  readonly bounds?: ShipFlightBounds;
  readonly authority?: ShipFlightAuthority;
}

/**
 * Turn the shared physical pose toward a heading and record the resulting
 * angular controls. Combat, route following, and work positioning use the
 * same turn clamp and signed turn-rate calculation.
 */
export function turnShipTowardHeading(
  ship: PhysicalShipState,
  targetHeadingRadians: number,
  maxTurnRateRadiansPerSecond: number,
  deltaSeconds: number,
  authority?: ShipFlightAuthority
): number {
  if (deltaSeconds <= 0 || authority?.powerAvailable === false) {
    ship.turnRateRadiansPerSecond = 0;
    ship.angularThrust = 0;
    return angleDelta(ship.headingRadians, targetHeadingRadians);
  }

  const error = angleDelta(ship.headingRadians, targetHeadingRadians);
  const maximumTurn = Math.max(0, maxTurnRateRadiansPerSecond) * deltaSeconds;
  const turn = clamp(error, -maximumTurn, maximumTurn);
  ship.headingRadians = wrapAngle(ship.headingRadians + turn);
  ship.turnRateRadiansPerSecond = turn / deltaSeconds;
  ship.angularThrust =
    maxTurnRateRadiansPerSecond > 0 ? clamp(error / maxTurnRateRadiansPerSecond, -1, 1) : 0;
  return angleDelta(ship.headingRadians, targetHeadingRadians);
}

/** Apply the shared acceleration-limited velocity response and advance position. */
export function applyShipVelocityCommand(
  ship: PhysicalShipState,
  command: ShipVelocityCommand
): void {
  const dt = Math.max(0, command.deltaSeconds);
  if (dt === 0) return;
  // Idle RCS telemetry is transient; ordinary flight never inherits it.
  delete ship.rcsOnly;
  delete ship.cruiseThrust;
  delete ship.lateralCruiseThrust;
  if (command.authority && !flightCanTranslate(command.authority)) {
    advanceUnpoweredShip(ship, dt, command.bounds, command.authority);
    return;
  }
  applyPoweredShipVelocity(ship, command, dt);
}

function flightCanTranslate(authority: ShipFlightAuthority): boolean {
  return authority.engineAvailable && authority.powerAvailable;
}

function applyPoweredShipVelocity(
  ship: PhysicalShipState,
  command: ShipVelocityCommand,
  dt: number
): void {
  const boost = command.boost?.active ? command.boost : undefined;
  const boostRamp = boost
    ? Math.min(1, Math.max(0, boost.rampSeconds) / Math.max(0.001, boost.rampDurationSeconds))
    : 0;
  const targetSpeed = Math.min(
    command.targetSpeed * (boost?.speedMultiplier ?? 1),
    command.targetSpeedCap ?? Infinity
  );
  const changeX = command.direction.x * targetSpeed - ship.velocity.x;
  const changeY = command.direction.y * targetSpeed - ship.velocity.y;
  const changeMagnitude = Math.hypot(changeX, changeY);
  const slowing = changeX * ship.velocity.x + changeY * ship.velocity.y < 0;
  const accelerationFraction = command.accelerationFraction ?? (slowing ? 1.35 : 1);
  const accelerationRamp = 1 + (boost?.accelerationRampMultiplier ?? 0) * boostRamp;
  const capacity =
    command.acceleration *
    (command.accelerationMultiplier ?? 1) *
    accelerationRamp *
    (command.rcsMultiplier ?? 1) *
    accelerationFraction *
    dt;
  const fraction = Math.min(1, capacity / Math.max(0.001, changeMagnitude));
  const previous = { ...ship.velocity };
  ship.velocity.x += changeX * fraction;
  ship.velocity.y += changeY * fraction;
  // Record delivered thrust before external field limits or speed caps change the pose.
  recordShipAcceleration(ship, previous, capacity);

  const speed = Math.hypot(ship.velocity.x, ship.velocity.y);
  if (command.maxSpeed !== undefined && speed > command.maxSpeed) {
    ship.velocity.x *= command.maxSpeed / speed;
    ship.velocity.y *= command.maxSpeed / speed;
  }

  integrateShipPosition(ship, dt, command.bounds, true);
}

export interface SteeredShipThrustCommand extends Omit<
  ShipVelocityCommand,
  'direction' | 'rcsMultiplier'
> {
  /** Error before turning, identical for combat and work orders. */
  readonly headingError: number;
  readonly translation?: WorldPoint;
  readonly translationMultiplier?: number;
  readonly referenceSpeed: number;
  readonly maneuver?: ShipManeuverContext;
}

/** One heading-dependent throttle and RCS translation command for every hull. */
export function applySteeredShipThrust(
  ship: PhysicalShipState,
  command: SteeredShipThrustCommand
): void {
  const {
    headingError,
    translation,
    translationMultiplier = 0.4,
    referenceSpeed,
    maneuver,
    ...velocityCommand
  } = command;
  const alignment = Math.max(0.25, Math.cos(Math.min(Math.PI / 2, Math.abs(headingError))));
  const forward = { x: Math.cos(ship.headingRadians), y: Math.sin(ship.headingRadians) };
  const direction = translation ?? forward;
  const targetSpeed = command.targetSpeed * alignment;
  applyShipVelocityCommand(ship, {
    ...standardShipManeuver(ship.position, direction, referenceSpeed, maneuver),
    ...velocityCommand,
    direction,
    targetSpeed,
    ...(translation ? { rcsMultiplier: translationMultiplier } : {}),
  });
  if (command.deltaSeconds > 0 && forwardCruiseCommand(ship, command, direction, targetSpeed))
    ship.cruiseThrust = true;
}

/** Visual intent only: an aligned powered cruise is not an acceleration impulse. */
function forwardCruiseCommand(
  ship: PhysicalShipState,
  command: SteeredShipThrustCommand,
  direction: WorldPoint,
  speed: number
): boolean {
  if (command.authority && !flightCanTranslate(command.authority)) return false;
  if (speed < 12 || ship.longitudinalThrust < -0.02) return false;
  const forward =
    Math.cos(ship.headingRadians) * direction.x + Math.sin(ship.headingRadians) * direction.y;
  const current = Math.hypot(ship.velocity.x, ship.velocity.y);
  return forward >= 0.94 && current >= speed * 0.7;
}

/** Record the acceleration actually delivered by the shared command. */
function recordShipAcceleration(
  ship: PhysicalShipState,
  previousVelocity: WorldPoint,
  capacity: number
): void {
  const scale = Math.max(0.001, capacity);
  const x = (ship.velocity.x - previousVelocity.x) / scale;
  const y = (ship.velocity.y - previousVelocity.y) / scale;
  const forwardX = Math.cos(ship.headingRadians);
  const forwardY = Math.sin(ship.headingRadians);
  ship.longitudinalThrust = clamp(x * forwardX + y * forwardY, -1, 1);
  ship.lateralThrust = clamp(-x * forwardY + y * forwardX, -1, 1);
}

/** A stop is a normal velocity command, not a reset of the physical pose. */
export function brakeShip(
  ship: PhysicalShipState,
  deltaSeconds: number,
  performance?: ShipFlightPerformance,
  bounds?: ShipFlightBounds
): void {
  const acceleration = performance?.accelerationMetersPerSecond2 ?? 30;
  applyShipVelocityCommand(ship, {
    direction: { x: 0, y: 0 },
    targetSpeed: 0,
    acceleration,
    deltaSeconds,
    ...(performance?.authority ? { authority: performance.authority } : {}),
    ...(bounds ? { bounds } : {}),
  });
}

/** One inertial response to an engine or total power failure. */
export function advanceUnpoweredShip(
  ship: PhysicalShipState,
  deltaSeconds: number,
  bounds: ShipFlightBounds | undefined,
  authority: ShipFlightAuthority
): void {
  ship.longitudinalThrust = 0;
  ship.lateralThrust = 0;
  delete ship.cruiseThrust;
  delete ship.lateralCruiseThrust;
  if (!authority.powerAvailable) {
    ship.turnRateRadiansPerSecond = 0;
    ship.angularThrust = 0;
  }
  advanceShipDrift(ship, deltaSeconds, bounds);
}

/** Advance the existing inertial velocity when powered thrust is unavailable. */
export function advanceShipDrift(
  ship: PhysicalShipState,
  deltaSeconds: number,
  bounds?: ShipFlightBounds
): void {
  integrateShipPosition(ship, Math.max(0, deltaSeconds), bounds, false);
}

function integrateShipPosition(
  ship: PhysicalShipState,
  dt: number,
  bounds: ShipFlightBounds | undefined,
  stopAtEdge: boolean
): void {
  const nextX = ship.position.x + ship.velocity.x * dt;
  const nextY = ship.position.y + ship.velocity.y * dt;
  if (!bounds) {
    ship.position.x = nextX;
    ship.position.y = nextY;
    return;
  }
  ship.position.x = clamp(nextX, bounds.left, bounds.right);
  ship.position.y = clamp(nextY, bounds.top, bounds.bottom);
  if (stopAtEdge) {
    if (nextX !== ship.position.x) ship.velocity.x = 0;
    if (nextY !== ship.position.y) ship.velocity.y = 0;
  }
}

export function flightAngleDelta(current: number, target: number): number {
  return angleDelta(current, target);
}

function angleDelta(current: number, target: number): number {
  return wrapAngle(target - current);
}

export interface ShipBoostState {
  boostSeconds?: number;
  boostActive?: boolean;
  boostCooldownSeconds?: number;
  boostRampSeconds?: number;
}

/** Existing boost capacity and staged recharge, independent of combat choreography. */
export const BOOST_DURATION_SECONDS = 3.5;
export const BOOST_COOLDOWN_SECONDS = 14;

export function activateShipBoost(ship: ShipBoostState, authority: ShipFlightAuthority): boolean {
  if (
    !authority.powerAvailable ||
    !authority.engineAvailable ||
    (ship.boostSeconds ?? BOOST_DURATION_SECONDS) <= 0
  )
    return false;
  ship.boostActive = true;
  return true;
}

export function stopShipBoost(ship: ShipBoostState): void {
  ship.boostActive = false;
}

export function updateShipBoost(
  ship: ShipBoostState,
  authority: ShipFlightAuthority,
  dt: number
): void {
  const charge = ship.boostSeconds ?? BOOST_DURATION_SECONDS;
  const active = ship.boostActive === true && flightCanTranslate(authority) && charge > 0;
  if (active) {
    ship.boostSeconds = Math.max(0, charge - dt);
    if (ship.boostSeconds === 0) ship.boostActive = false;
  } else {
    ship.boostActive = false;
    // A completely depleted tank takes 14 seconds to refill:
    // first third 6s, middle third 4.5s, final third 3.5s.
    const third = BOOST_DURATION_SECONDS / 3;
    let remaining = Math.max(0, dt);
    let energy = charge;
    while (remaining > 0 && energy < BOOST_DURATION_SECONDS) {
      const stage = energy < third ? 0 : energy < third * 2 ? 1 : 2;
      const boundary = stage === 0 ? third : stage === 1 ? third * 2 : BOOST_DURATION_SECONDS;
      const secondsPerThird = stage === 0 ? 6 : stage === 1 ? 4.5 : 3.5;
      const rate = third / secondsPerThird;
      const timeToBoundary = (boundary - energy) / rate;
      const elapsed = Math.min(remaining, timeToBoundary);
      energy = Math.min(boundary, energy + elapsed * rate);
      remaining -= elapsed;
    }
    ship.boostSeconds = energy;
  }
  const energy = ship.boostSeconds ?? BOOST_DURATION_SECONDS;
  const third = BOOST_DURATION_SECONDS / 3;
  ship.boostCooldownSeconds =
    (energy < third ? (third - energy) * (6 / third) + 8 : 0) +
    (energy >= third && energy < third * 2 ? (third * 2 - energy) * (4.5 / third) + 3.5 : 0) +
    (energy >= third * 2 ? (BOOST_DURATION_SECONDS - energy) * (3.5 / third) : 0);
}

export function advanceShipBoostRamp(ship: ShipBoostState, dt: number): void {
  ship.boostRampSeconds =
    ship.boostActive === true
      ? Math.min(SHIP_BOOST_RAMP_SECONDS, (ship.boostRampSeconds ?? 0) + dt)
      : 0;
}

export interface FlightContactForecast {
  readonly obstacle: FieldRouteObstacle;
  readonly timeSeconds: number;
}

/** Forecast relative swept clearance by advancing a detached pose with the live flight integrator. */
export function previewFlightContact<T extends PhysicalShipState>(
  ship: T,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  maximumSpeed: number,
  advance: (trial: T, seconds: number) => void,
  horizon = 2.4
): FlightContactForecast | undefined {
  const reach = Math.max(maximumSpeed, Math.hypot(ship.velocity.x, ship.velocity.y)) * horizon;
  const nearby = obstacles.filter((rock) => {
    const drift = Math.hypot(rock.velocity?.x ?? 0, rock.velocity?.y ?? 0) * horizon;
    const radius = reach + drift + rock.radius + clearance;
    return squaredDistance(ship.position, rock.position) <= radius ** 2;
  });
  if (!nearby.length) return undefined;
  const trial = { ...ship, position: { ...ship.position }, velocity: { ...ship.velocity } };
  delete trial.trafficProgress;
  for (let time = 0; time < horizon - 0.0001;) {
    const step = Math.min(0.16, horizon - time);
    const start = { ...trial.position };
    advance(trial, step);
    const end = time + step;
    const obstacle = nearby.find((rock) =>
      flightStepContactsObstacle(start, trial.position, rock, clearance, time, end)
    );
    if (obstacle) return { obstacle, timeSeconds: end };
    time = end;
  }
  return undefined;
}

export function flightStepContactsObstacle(
  start: WorldPoint,
  end: WorldPoint,
  rock: FieldRouteObstacle,
  clearance: number,
  from: number,
  to: number
): boolean {
  const vx = rock.velocity?.x ?? 0;
  const vy = rock.velocity?.y ?? 0;
  const relativeStart = { x: start.x - vx * from, y: start.y - vy * from };
  const relativeEnd = { x: end.x - vx * to, y: end.y - vy * to };
  const radiusSquared = (rock.radius + clearance) ** 2;
  const initial = squaredDistance(relativeStart, rock.position);
  const outward =
    (relativeStart.x - rock.position.x) * (relativeEnd.x - relativeStart.x) +
    (relativeStart.y - rock.position.y) * (relativeEnd.y - relativeStart.y);
  if (initial < radiusSquared) {
    if (outward >= 0) return false;
    // A drifting body may close faster than a stopped hull can accelerate.
    // Permit an outward commanded step only while outside the actual solid.
    const commandedOutward =
      (relativeStart.x - rock.position.x) * (end.x - start.x) +
      (relativeStart.y - rock.position.y) * (end.y - start.y);
    if (
      commandedOutward > 0 &&
      pointToSegmentDistanceSquared(rock.position, relativeStart, relativeEnd) >= rock.radius ** 2
    )
      return false;
  }
  return pointToSegmentDistanceSquared(rock.position, relativeStart, relativeEnd) < radiusSquared;
}
