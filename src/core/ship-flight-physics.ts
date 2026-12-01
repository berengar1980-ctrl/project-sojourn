import type { PhysicalShipState } from './physical-ship-state';
import type { WorldPoint } from './world-types';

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
  readonly turnRateRadiansPerSecond: number;
  readonly accelerationMetersPerSecond2: number;
  readonly authority?: ShipFlightAuthority;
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
  const fraction = Math.min(
    1,
    (command.acceleration *
      (command.accelerationMultiplier ?? 1) *
      accelerationRamp *
      (command.rcsMultiplier ?? 1) *
      accelerationFraction *
      dt) /
      Math.max(0.001, changeMagnitude)
  );
  ship.velocity.x += changeX * fraction;
  ship.velocity.y += changeY * fraction;

  const speed = Math.hypot(ship.velocity.x, ship.velocity.y);
  if (command.maxSpeed !== undefined && speed > command.maxSpeed) {
    ship.velocity.x *= command.maxSpeed / speed;
    ship.velocity.y *= command.maxSpeed / speed;
  }

  const nextX = ship.position.x + ship.velocity.x * dt;
  const nextY = ship.position.y + ship.velocity.y * dt;
  if (command.bounds) {
    ship.position.x = clamp(nextX, command.bounds.left, command.bounds.right);
    ship.position.y = clamp(nextY, command.bounds.top, command.bounds.bottom);
    if (nextX !== ship.position.x) ship.velocity.x = 0;
    if (nextY !== ship.position.y) ship.velocity.y = 0;
    return;
  }
  ship.position.x = nextX;
  ship.position.y = nextY;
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
  /** Keep legacy telemetry ownership without changing the physical thrust command. */
  readonly recordControls?: boolean;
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
    recordControls = true,
    ...velocityCommand
  } = command;
  const alignment = Math.max(0.25, Math.cos(Math.min(Math.PI / 2, Math.abs(headingError))));
  const forward = { x: Math.cos(ship.headingRadians), y: Math.sin(ship.headingRadians) };
  const direction = translation ?? forward;
  const targetSpeed = command.targetSpeed * alignment;
  if (recordControls) {
    const throttle = targetSpeed / Math.max(1, referenceSpeed);
    ship.longitudinalThrust = clamp(
      throttle * (forward.x * direction.x + forward.y * direction.y),
      -1,
      1
    );
    ship.lateralThrust = translation
      ? clamp(forward.x * direction.y - forward.y * direction.x, -1, 1)
      : 0;
  }
  applyShipVelocityCommand(ship, {
    ...velocityCommand,
    direction,
    targetSpeed,
    ...(translation ? { rcsMultiplier: translationMultiplier } : {}),
  });
}

/** Record the acceleration actually delivered by the shared command. */
export function recordShipAcceleration(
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
  const previous = { ...ship.velocity };
  const acceleration = performance?.accelerationMetersPerSecond2 ?? 30;
  applyShipVelocityCommand(ship, {
    direction: { x: 0, y: 0 },
    targetSpeed: 0,
    acceleration,
    deltaSeconds,
    ...(performance?.authority ? { authority: performance.authority } : {}),
    ...(bounds ? { bounds } : {}),
  });
  recordShipAcceleration(ship, previous, acceleration * deltaSeconds);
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
  const dt = Math.max(0, deltaSeconds);
  const nextX = ship.position.x + ship.velocity.x * dt;
  const nextY = ship.position.y + ship.velocity.y * dt;
  if (!bounds) {
    ship.position.x = nextX;
    ship.position.y = nextY;
    return;
  }
  ship.position.x = clamp(nextX, bounds.left, bounds.right);
  ship.position.y = clamp(nextY, bounds.top, bounds.bottom);
}

export function wrapFlightAngle(angle: number): number {
  return wrapAngle(angle);
}

export function flightAngleDelta(current: number, target: number): number {
  return angleDelta(current, target);
}

function angleDelta(current: number, target: number): number {
  return wrapAngle(target - current);
}

function wrapAngle(angle: number): number {
  let wrapped = angle;
  while (wrapped > Math.PI) wrapped -= Math.PI * 2;
  while (wrapped < -Math.PI) wrapped += Math.PI * 2;
  return wrapped;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}
