import type { LocalShipState } from '../../core/local-space-types';
import type { PhysicalShipState } from '../../core/physical-ship-state';
import type { WorldPoint } from '../../core/world-types';
import {
  applyShipVelocityCommand,
  brakeShip,
  flightAngleDelta,
  turnShipTowardHeading,
  type ShipFlightPerformance,
  type ShipFlightBounds,
} from '../../core/ship-flight-physics';

export interface IdleStationKeepingState {
  targetHeading: number;
  angularVelocity: number;
  disturbanceTimer: number;
  disturbanceIndex: number;
  drift?: IdleDriftState;
}

interface IdleDriftState {
  targetVelocity: WorldPoint;
  translationPulse: number;
  angularVelocity: number;
  targetAngularVelocity: number;
  angularPulse: number;
  started: boolean;
}

const IDLE_PULSE_SECONDS = 0.12;
const IDLE_THRUST_FRACTION = 0.08;

/**
 * Use the shared inertial flight response to hold a physical ship at a moving
 * work point. The caller chooses a context-appropriate speed cap and thrust.
 */
export function advancePositionKeeping(
  ship: PhysicalShipState,
  hold: WorldPoint,
  deltaSeconds: number,
  performance?: ShipFlightPerformance,
  maxSpeed = 0.8,
  accelerationMultiplier = 0.4,
  bounds?: ShipFlightBounds,
  targetVelocity: WorldPoint = { x: 0, y: 0 },
  fallbackAcceleration = 1.2
): void {
  const offsetX = hold.x - ship.position.x;
  const offsetY = hold.y - ship.position.y;
  const distance = Math.hypot(offsetX, offsetY);
  const acceleration = performance?.accelerationMetersPerSecond2 ?? fallbackAcceleration;
  // Limit correction relative to the work site, not its world-space drift.
  const correctionSpeed = Math.min(
    maxSpeed,
    Math.sqrt(2 * acceleration * accelerationMultiplier * distance),
    distance / Math.max(0.001, deltaSeconds)
  );
  const scale = correctionSpeed / Math.max(0.001, distance);
  const desired = {
    x: targetVelocity.x + offsetX * scale,
    y: targetVelocity.y + offsetY * scale,
  };
  const targetSpeed = Math.hypot(desired.x, desired.y);
  const direction = {
    x: desired.x / Math.max(0.001, targetSpeed),
    y: desired.y / Math.max(0.001, targetSpeed),
  };
  applyShipVelocityCommand(ship, {
    direction,
    targetSpeed,
    acceleration,
    accelerationMultiplier,
    deltaSeconds,
    ...(performance?.authority ? { authority: performance.authority } : {}),
    ...(bounds ? { bounds } : {}),
  });
}

/** Turn and match the moving reference frame in the same physics step. */
export function trackWorkPosition(
  ship: PhysicalShipState,
  hold: WorldPoint,
  target: WorldPoint,
  deltaSeconds: number,
  performance: ShipFlightPerformance | undefined,
  bounds: ShipFlightBounds,
  targetVelocity?: WorldPoint,
  turnRate = 0.4
): number {
  const remaining = turnShipTowardHeading(
    ship,
    Math.atan2(target.y - ship.position.y, target.x - ship.position.x),
    performance?.turnRateRadiansPerSecond ?? turnRate,
    deltaSeconds,
    performance?.authority
  );
  advancePositionKeeping(ship, hold, deltaSeconds, performance, 8, 0.4, bounds, targetVelocity, 30);
  return remaining;
}

export function createIdleStationKeepingState(
  seed: number,
  ship: LocalShipState
): IdleStationKeepingState {
  return {
    targetHeading: ship.headingRadians,
    angularVelocity: ((seed % 997) / 996 - 0.5) * 0.025,
    disturbanceTimer: 1.8 + (seed % 2400) / 1000,
    disturbanceIndex: 0,
  };
}

export function resetIdleStationKeeping(
  state: IdleStationKeepingState,
  ship: LocalShipState
): void {
  state.targetHeading = ship.headingRadians;
  state.angularVelocity *= 0.35;
  state.disturbanceTimer = Math.max(1.2, state.disturbanceTimer);
  delete state.drift;
}

/** Existing precise scan-position behavior, kept separate from free idle drift. */
export function updateScanStationKeeping(
  state: IdleStationKeepingState,
  ship: LocalShipState,
  hold: WorldPoint,
  seed: number,
  deltaSeconds: number,
  performance?: ShipFlightPerformance,
  bounds?: ShipFlightBounds
): void {
  const disturbance = idleDisturbance(state, seed, deltaSeconds);
  const targetVelocity = {
    x: -Math.sin(ship.headingRadians) * disturbance,
    y: Math.cos(ship.headingRadians) * disturbance,
  };
  advancePositionKeeping(ship, hold, deltaSeconds, performance, 0.8, 0.4, bounds, targetVelocity);
  applyHeadingKeeping(state, ship, deltaSeconds, performance);
}

function idleDisturbance(
  state: IdleStationKeepingState,
  seed: number,
  deltaSeconds: number
): number {
  state.disturbanceTimer -= deltaSeconds;
  if (state.disturbanceTimer > 0) return 0;

  const phase = seed * 0.00017 + state.disturbanceIndex * 1.618;
  state.angularVelocity += Math.sin(phase * 11.73 + 0.8) * 0.024;
  state.disturbanceIndex += 1;
  state.disturbanceTimer = 2.2 + Math.abs(Math.sin(phase * 3.17)) * 3.2;
  return Math.sin(phase * 7.31) * 0.23;
}

function applyHeadingKeeping(
  state: IdleStationKeepingState,
  ship: LocalShipState,
  deltaSeconds: number,
  performance?: ShipFlightPerformance
): void {
  state.angularVelocity *= Math.exp(-1.22 * deltaSeconds);
  turnShipTowardHeading(
    ship,
    state.targetHeading + state.angularVelocity,
    performance?.turnRateRadiansPerSecond ?? 0.4,
    deltaSeconds,
    performance?.authority
  );
}

// This is an idle-only policy. Navigation, combat, and precise work keep their
// existing trajectory, steering, acceleration, and integrator.
export function updateIdleStationKeeping(
  state: IdleStationKeepingState,
  ship: LocalShipState,
  hold: WorldPoint,
  seed: number,
  deltaSeconds: number,
  performance?: ShipFlightPerformance,
  bounds?: ShipFlightBounds,
  lengthMeters = 80
): void {
  if (deltaSeconds <= 0) return;
  const authority = performance?.authority;
  if (authority && (!authority.engineAvailable || !authority.powerAvailable)) {
    delete state.drift;
    brakeShip(ship, deltaSeconds, performance, bounds);
    ship.angularThrust = 0;
    ship.turnRateRadiansPerSecond = 0;
    return;
  }

  const acceleration = performance?.accelerationMetersPerSecond2 ?? 1.2;
  const radius = Math.max(1, lengthMeters * 0.07);
  // A full reversal fits inside one weak valve pulse. Heavier, lower-
  // acceleration hulls consequently drift more slowly.
  const driftSpeed = Math.min(
    lengthMeters * 0.006,
    acceleration * IDLE_THRUST_FRACTION * IDLE_PULSE_SECONDS * 0.5
  );
  const offsetX = ship.position.x - hold.x;
  const offsetY = ship.position.y - hold.y;
  const distance = Math.hypot(offsetX, offsetY);
  const speed = Math.hypot(ship.velocity.x, ship.velocity.y);

  // Finish any inherited navigation/collision motion using the existing
  // station-keeping regulator before entering the subtle idle envelope.
  if (speed > Math.max(0.25, driftSpeed * 1.5) || distance > radius) {
    delete state.drift;
    state.targetHeading = ship.headingRadians;
    advancePositionKeeping(ship, hold, deltaSeconds, performance, 0.8, 0.4, bounds);
    ship.angularThrust = 0;
    ship.turnRateRadiansPerSecond = 0;
    return;
  }

  const drift = (state.drift ??= {
    targetVelocity: { x: 0, y: 0 },
    translationPulse: 0,
    angularVelocity: 0,
    targetAngularVelocity: 0,
    angularPulse: 0,
    started: false,
  });
  // Begin diagonally backwards and sideways instead of following a single
  // lateral axis. The first impulse can use the bow and lateral RCS.
  const side = seed % 2 === 0 ? 1 : -1;
  const phase = state.targetHeading + side * ((2 * Math.PI) / 3);
  state.disturbanceTimer -= deltaSeconds;
  if (!drift.started && state.disturbanceTimer <= 0) {
    drift.started = true;
    drift.targetVelocity = {
      x: Math.cos(phase) * driftSpeed,
      y: Math.sin(phase) * driftSpeed,
    };
    drift.translationPulse = IDLE_PULSE_SECONDS;
    drift.targetAngularVelocity = idleAngularRate(seed);
    drift.angularPulse = IDLE_PULSE_SECONDS;
    state.disturbanceIndex += 1;
    state.disturbanceTimer = IDLE_PULSE_SECONDS;
  }

  scheduleIdleTranslation(state, ship, drift, hold, radius, driftSpeed, phase);

  advanceIdleTranslation(ship, drift, acceleration, deltaSeconds, authority, bounds);
  advanceIdleRotation(state, ship, drift, seed, deltaSeconds, performance);
  ship.rcsOnly = true;
}

function scheduleIdleTranslation(
  state: IdleStationKeepingState,
  ship: LocalShipState,
  drift: IdleDriftState,
  hold: WorldPoint,
  radius: number,
  driftSpeed: number,
  phase: number
): void {
  const offsetX = ship.position.x - hold.x;
  const offsetY = ship.position.y - hold.y;
  const distance = Math.hypot(offsetX, offsetY);
  const speed = Math.hypot(ship.velocity.x, ship.velocity.y);
  if (drift.started && drift.translationPulse <= 0) {
    const outward = offsetX * ship.velocity.x + offsetY * ship.velocity.y;
    if (distance >= radius * 0.85 && (outward >= 0 || speed < driftSpeed * 0.1)) {
      // Aim into the circle on a slightly different diagonal each time.
      // This remains a real velocity impulse, not a position animation.
      const inward = Math.atan2(-offsetY, -offsetX);
      const angle = inward + (Math.PI / 9) * (state.disturbanceIndex % 2 === 0 ? 1 : -1);
      drift.targetVelocity = {
        x: Math.cos(angle) * driftSpeed,
        y: Math.sin(angle) * driftSpeed,
      };
      state.disturbanceIndex += 1;
      drift.translationPulse = IDLE_PULSE_SECONDS;
    } else if (speed < driftSpeed * 0.1) {
      // A boundary or small external disturbance may leave the hull stopped.
      const direction = phase + state.disturbanceIndex++ * 1.618;
      drift.targetVelocity = {
        x: Math.cos(direction) * driftSpeed,
        y: Math.sin(direction) * driftSpeed,
      };
      drift.translationPulse = IDLE_PULSE_SECONDS;
    }
  }
}

function advanceIdleTranslation(
  ship: LocalShipState,
  drift: IdleDriftState,
  acceleration: number,
  dt: number,
  authority?: ShipFlightPerformance['authority'],
  bounds?: ShipFlightBounds
): void {
  const pulseFraction = Math.min(1, Math.max(0, drift.translationPulse) / dt);
  const target = pulseFraction > 0 ? drift.targetVelocity : ship.velocity;
  const speed = Math.hypot(target.x, target.y);
  const direction = speed > 0 ? { x: target.x / speed, y: target.y / speed } : { x: 0, y: 0 };
  const throttle = IDLE_THRUST_FRACTION * pulseFraction;
  applyShipVelocityCommand(ship, {
    direction,
    targetSpeed: speed,
    acceleration,
    accelerationFraction: 1,
    accelerationMultiplier: throttle,
    deltaSeconds: dt,
    ...(authority ? { authority } : {}),
    ...(bounds ? { bounds } : {}),
  });
  // The integrator reports demand relative to the command capacity. Express
  // the reduced idle command relative to normal thruster capacity for effects.
  ship.longitudinalThrust *= throttle;
  ship.lateralThrust *= throttle;
  drift.translationPulse = Math.max(0, drift.translationPulse - dt);
}

function idleAngularRate(seed: number): number {
  const rate = (0.24 + ((Math.abs(seed) % 97) / 96) * 0.24) * (Math.PI / 180);
  return seed % 2 === 0 ? rate : -rate;
}

function advanceIdleRotation(
  state: IdleStationKeepingState,
  ship: LocalShipState,
  drift: IdleDriftState,
  seed: number,
  dt: number,
  performance?: ShipFlightPerformance
): void {
  const rate = Math.abs(idleAngularRate(seed));
  const limit = (20 + (Math.abs(seed) % 6) * 2) * (Math.PI / 180);
  const angle = flightAngleDelta(state.targetHeading, ship.headingRadians);
  if (
    drift.started &&
    drift.angularPulse <= 0 &&
    Math.abs(angle) >= limit - rate * IDLE_PULSE_SECONDS &&
    angle * drift.angularVelocity > 0
  ) {
    drift.targetAngularVelocity = -Math.sign(angle) * rate;
    drift.angularPulse = IDLE_PULSE_SECONDS;
  }

  const previous = drift.angularVelocity;
  const maxChange = (rate * 2 * Math.min(dt, drift.angularPulse)) / IDLE_PULSE_SECONDS;
  const change = Math.max(-maxChange, Math.min(maxChange, drift.targetAngularVelocity - previous));
  drift.angularVelocity += change;
  drift.angularPulse = Math.max(0, drift.angularPulse - dt);
  turnShipTowardHeading(
    ship,
    ship.headingRadians + drift.angularVelocity * dt,
    performance?.turnRateRadiansPerSecond ?? 0.4,
    dt,
    performance?.authority
  );
  ship.angularThrust = (change / Math.max(rate * 2, 0.000001)) * IDLE_THRUST_FRACTION;
}
