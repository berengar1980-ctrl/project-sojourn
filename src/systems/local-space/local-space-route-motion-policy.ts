import type { WorldPoint } from '../../core/world-types';
import type { RouteSpeedProfile } from '../../core/field-geometry';
import type { ShipFlightBounds, ShipFlightPerformance } from '../../core/ship-flight-physics';

export interface RouteMotionOptions {
  readonly cruiseSpeed: number;
  readonly deltaSeconds: number;
  readonly brakeAtFinalWaypoint: boolean;
  readonly allowReverseCorrection: boolean;
  readonly turnRateMultiplier: number;
  readonly performance: ShipFlightPerformance | undefined;
  readonly bounds: ShipFlightBounds | undefined;
}

export function routeSpeedProfile(
  options: RouteMotionOptions,
  defaultTurnRate: number
): RouteSpeedProfile {
  return {
    cruiseSpeed: options.cruiseSpeed,
    acceleration: options.performance?.accelerationMetersPerSecond2 ?? 30,
    turnRate:
      options.performance?.turnRateRadiansPerSecond ?? defaultTurnRate * options.turnRateMultiplier,
    brakeAtEnd: options.brakeAtFinalWaypoint,
  };
}

export function routePerformance(
  options: RouteMotionOptions,
  profile: RouteSpeedProfile,
  speed: number
): ShipFlightPerformance {
  const performance: ShipFlightPerformance = options.performance ?? {
    combatSpeed: profile.cruiseSpeed,
    turnRateRadiansPerSecond: profile.turnRate,
    accelerationMetersPerSecond2: profile.acceleration,
  };
  if (speed >= profile.cruiseSpeed) return performance;
  return { ...performance, maneuver: { ...performance.maneuver, boostActive: false } };
}

/** Select translation only when the current navigation policy allows it. */
export function routeTranslation(
  position: WorldPoint,
  waypoint: WorldPoint,
  omni: boolean,
  constrained: boolean,
  terminal: boolean,
  headingError: number
): { translation?: WorldPoint } {
  if (!omni && !constrained && !(terminal && Math.abs(headingError) > 0.35)) return {};
  const dx = waypoint.x - position.x;
  const dy = waypoint.y - position.y;
  const magnitude = Math.hypot(dx, dy);
  const translation = magnitude > 0 ? { x: dx / magnitude, y: dy / magnitude } : { x: 0, y: 0 };
  return { translation };
}
