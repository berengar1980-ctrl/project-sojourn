import type { WorldPoint } from './world-types';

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
/** Full powered lateral and reverse RCS acceleration relative to main drive. */
export const SHIP_RCS_ACCELERATION_FACTOR = 0.6;

// Only the emergency command gets a reduced budget. The ship retains its real engine state.
export function emergencyPerformance(p: ShipFlightPerformance): ShipFlightPerformance | undefined {
  if (!p.authority?.powerAvailable || p.authority.engineAvailable) return;
  return {
    combatSpeed: p.combatSpeed * 0.25,
    accelerationMetersPerSecond2: p.accelerationMetersPerSecond2 * 0.2,
    turnRateRadiansPerSecond: p.turnRateRadiansPerSecond,
    omnidirectional: true,
    maneuver: { ...p.maneuver, boostActive: false, tractorAvailable: false },
  };
}
