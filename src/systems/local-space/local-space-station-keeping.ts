import type { LocalShipState } from '../../core/local-space-types';
import type { PhysicalShipState } from '../../core/physical-ship-state';
import type { WorldPoint } from '../../core/world-types';
import {
  applyShipVelocityCommand,
  turnShipTowardHeading,
  type ShipFlightPerformance,
  type ShipFlightBounds,
} from '../../core/ship-flight-physics';

export interface IdleStationKeepingState {
  targetHeading: number;
  angularVelocity: number;
  disturbanceTimer: number;
  disturbanceIndex: number;
}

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
}

export function updateIdleStationKeeping(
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
