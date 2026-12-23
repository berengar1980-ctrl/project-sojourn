import type { ShipFlightPerformance } from './ship-flight-physics';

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
