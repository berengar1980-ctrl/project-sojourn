import { SHIP_RCS_ACCELERATION_FACTOR } from '../../core/ship-flight-performance';
import { emergencyPerformance } from '../../core/ship-flight-performance';
import type { PhysicalShipState } from '../../core/physical-ship-state';
import {
  advanceShipDrift,
  advanceUnpoweredShip,
  applyShipVelocityCommand,
  brakeShip,
  standardShipManeuver,
  turnShipTowardHeading,
  type ShipFlightBounds,
  type ShipFlightPerformance,
} from '../../core/ship-flight-physics';

export interface ManualFlightInput {
  readonly forward: number;
  readonly lateral: number;
  readonly turn: number;
  readonly brake: boolean;
  readonly boost: boolean;
}

// A transient input lease attached to the live actor, not its ID or checkpoint.
// Background actors, simulations and other encounters never inherit input.
const inputs = new WeakMap<PhysicalShipState, ManualFlightInput>();

export function setManualFlightInput(
  ship: PhysicalShipState,
  input: ManualFlightInput | null
): void {
  if (input) inputs.set(ship, { ...input });
  else inputs.delete(ship);
}

export function manualFlightInput(ship: PhysicalShipState): ManualFlightInput | undefined {
  return inputs.get(ship);
}

function drift(ship: PhysicalShipState, dt: number, bounds: ShipFlightBounds): void {
  ship.longitudinalThrust = 0;
  ship.lateralThrust = 0;
  delete ship.cruiseThrust;
  delete ship.lateralCruiseThrust;
  delete ship.rcsOnly;
  advanceShipDrift(ship, dt, bounds);
}

/** Translate key input into the existing physical velocity/heading integrator. */
export function advanceManualFlight(
  ship: PhysicalShipState,
  input: ManualFlightInput,
  performance: ShipFlightPerformance,
  bounds: ShipFlightBounds,
  dt: number
): void {
  if (dt <= 0) return;
  const emergency = emergencyPerformance(performance);
  if (emergency) {
    advanceManualFlight(ship, input, emergency, bounds, dt);
    ship.rcsOnly = true;
    delete ship.cruiseThrust;
    return;
  }
  const { authority, turnRateRadiansPerSecond: turnRate, combatSpeed } = performance;
  turnShipTowardHeading(ship, ship.headingRadians + input.turn * turnRate, turnRate, dt, authority);
  if (authority && (!authority.engineAvailable || !authority.powerAvailable)) {
    advanceUnpoweredShip(ship, dt, bounds, authority);
    return;
  }
  if (input.brake) {
    brakeShip(ship, dt, performance, bounds);
    return;
  }
  const forward = input.forward < 0 ? input.forward * SHIP_RCS_ACCELERATION_FACTOR : input.forward;
  const lateral = input.lateral * SHIP_RCS_ACCELERATION_FACTOR;
  const strength = Math.hypot(forward, lateral);
  if (strength === 0) {
    drift(ship, dt, bounds);
    return;
  }
  const cos = Math.cos(ship.headingRadians);
  const sin = Math.sin(ship.headingRadians);
  const direction = {
    x: (cos * forward - sin * lateral) / strength,
    y: (sin * forward + cos * lateral) / strength,
  };
  const maneuver = standardShipManeuver(
    ship.position,
    direction,
    combatSpeed,
    performance.maneuver
  );
  const desired = {
    x: ship.velocity.x + direction.x * combatSpeed,
    y: ship.velocity.y + direction.y * combatSpeed,
  };
  const speed = Math.hypot(desired.x, desired.y);
  applyShipVelocityCommand(ship, {
    ...maneuver,
    direction: speed > 0 ? { x: desired.x / speed, y: desired.y / speed } : { x: 0, y: 0 },
    targetSpeed: speed / (maneuver.boost?.active ? maneuver.boost.speedMultiplier : 1),
    acceleration: performance.accelerationMetersPerSecond2,
    accelerationFraction: 1,
    rcsMultiplier: Math.min(1, strength),
    deltaSeconds: dt,
    bounds,
    ...(authority ? { authority } : {}),
  });
  if (input.forward > 0 && input.lateral === 0 && !performance.maneuver?.tractorLocked)
    ship.cruiseThrust = true;
}
