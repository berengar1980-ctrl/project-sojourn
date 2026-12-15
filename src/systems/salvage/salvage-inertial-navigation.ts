import { advanceManualFlight, type ManualFlightInput } from '../navigation/manual-flight-control';
import type { SalvageWreck } from '../../core/salvage-types';
import type { LocalShipState } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import { shipFlightBounds } from '../../core/ship-flight-physics';
import type { InertialNavigationRuntime } from '../navigation/inertial-navigation-runtime';
import { solidFieldRockObstacles } from '../local-space/local-asteroid-footprint';
import { fieldTrafficObstacles } from '../navigation/field-traffic-obstacles';
import {
  clampPoint,
  salvageApproachInRange,
  salvageTrafficSolids,
  workPoint,
} from './salvage-work-navigation';
import type { SalvageRuntimeOptions } from './salvage-local-space-types';

export function advanceSalvageInertialNavigation(
  runtime: InertialNavigationRuntime,
  options: SalvageRuntimeOptions,
  ship: LocalShipState,
  targetPoint: WorldPoint,
  deltaSeconds: number
): void {
  runtime.advance(
    {
      ship,
      target: targetPoint,
      performance: options.flightPerformance ?? {
        combatSpeed: options.approachSpeed,
        accelerationMetersPerSecond2: 30,
        turnRateRadiansPerSecond: 1.15 * (options.turnRateMultiplier ?? 1),
      },
      obstacles: [
        ...solidFieldRockObstacles(salvageTrafficSolids(options.field)),
        ...fieldTrafficObstacles(options.field, 'player'),
      ],
      clearance: Math.max(32, (options.shipLengthMeters ?? 70) * 0.46),
      bounds: shipFlightBounds(options.field.width, options.field.height),
      adaptiveSearch: true,
      preferForwardTravel: true,
    },
    deltaSeconds
  );
}

export function salvageNavigationArrived(
  ship: LocalShipState,
  target: WorldPoint,
  wreck: SalvageWreck | null,
  diagnosing: boolean
): boolean {
  const speed = Math.hypot(ship.velocity.x, ship.velocity.y);
  if (wreck && salvageApproachInRange(ship.position, wreck, diagnosing) && speed <= 8) return true;
  return Math.hypot(ship.position.x - target.x, ship.position.y - target.y) <= 0.5 && speed <= 0.1;
}

export function salvageApproachPoint(
  options: SalvageRuntimeOptions,
  ship: LocalShipState,
  wreck: SalvageWreck
): WorldPoint {
  return clampPoint(workPoint(ship, wreck), options.field.width, options.field.height);
}

export function advanceSalvageManualFlight(
  options: SalvageRuntimeOptions,
  ship: LocalShipState,
  input: ManualFlightInput,
  dt: number
): void {
  advanceManualFlight(
    ship,
    input,
    options.flightPerformance ?? {
      combatSpeed: options.approachSpeed,
      accelerationMetersPerSecond2: 30,
      turnRateRadiansPerSecond: 1.15 * (options.turnRateMultiplier ?? 1),
    },
    shipFlightBounds(options.field.width, options.field.height),
    dt
  );
}
