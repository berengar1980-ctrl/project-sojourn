import type { FieldTrafficProgress } from './field-traffic-types';

export interface MutablePhysicalPoint {
  x: number;
  y: number;
}

/** Physical pose shared by every live ship simulation and its field handoffs. */
export interface PhysicalShipState {
  trafficProgress?: FieldTrafficProgress;
  position: MutablePhysicalPoint;
  velocity: MutablePhysicalPoint;
  headingRadians: number;
  turnRateRadiansPerSecond: number;
  angularThrust: number;
  lateralThrust: number;
  longitudinalThrust: number;
  /** Presentation-only powered forward command at steady speed. */
  cruiseThrust?: boolean;
  /** Signed lateral travel presentation, not physical acceleration. */
  lateralCruiseThrust?: number;
  /** True only for deliberately small station-keeping RCS impulses. */
  rcsOnly?: boolean;
}

export interface ManeuveringShipControls {
  turnRateRadiansPerSecond: number;
  angularThrust: number;
  lateralThrust?: number;
  longitudinalThrust?: number;
  cruiseThrust?: boolean;
  /** Signed lateral travel presentation, not physical acceleration. */
  lateralCruiseThrust?: number;
  rcsOnly?: boolean;
}

/** Kinematic heading and translational maneuver controls shared by powered hulls. */
export type ManeuveringShipState = PhysicalShipState;

export function velocityFromHeading(headingRadians: number, speed: number): MutablePhysicalPoint {
  return { x: Math.cos(headingRadians) * speed, y: Math.sin(headingRadians) * speed };
}

export function ensurePhysicalShipVelocity(
  ship: {
    headingRadians: number;
    velocity?: MutablePhysicalPoint;
    speed?: number;
    turnRateRadiansPerSecond?: number;
    angularThrust?: number;
    lateralThrust?: number;
    longitudinalThrust?: number;
  },
  forwardSpeed = false
): asserts ship is PhysicalShipState & { speed: number } {
  const legacySpeed = Number.isFinite(ship.speed) ? (ship.speed as number) : 0;
  ship.velocity ??= velocityFromHeading(ship.headingRadians, legacySpeed);
  ship.turnRateRadiansPerSecond ??= 0;
  ship.angularThrust ??= 0;
  ship.lateralThrust ??= 0;
  ship.longitudinalThrust ??= 0;
  const descriptor = Object.getOwnPropertyDescriptor(ship, 'speed');
  if (descriptor?.get) return;
  Object.defineProperty(ship, 'speed', {
    configurable: true,
    enumerable: true,
    get() {
      return forwardSpeed
        ? Math.cos(this.headingRadians) * this.velocity.x +
            Math.sin(this.headingRadians) * this.velocity.y
        : Math.hypot(this.velocity.x, this.velocity.y);
    },
  });
}

/** Apply the maneuver controls supplied by the owning simulation at a handoff. */
export function syncShipManeuvering(
  ship: PhysicalShipState,
  maneuvering: Partial<ManeuveringShipControls>
): void {
  ship.turnRateRadiansPerSecond = maneuvering.turnRateRadiansPerSecond ?? 0;
  ship.angularThrust = maneuvering.angularThrust ?? 0;
  ship.lateralThrust = maneuvering.lateralThrust ?? 0;
  ship.longitudinalThrust = maneuvering.longitudinalThrust ?? 0;
  if (maneuvering.cruiseThrust) ship.cruiseThrust = true;
  else delete ship.cruiseThrust;
  if (maneuvering.lateralCruiseThrust) ship.lateralCruiseThrust = maneuvering.lateralCruiseThrust;
  else delete ship.lateralCruiseThrust;
  if (maneuvering.rcsOnly) ship.rcsOnly = true;
  else delete ship.rcsOnly;
}
