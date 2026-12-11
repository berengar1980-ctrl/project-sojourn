import type { LocalShipState } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import { shipFlightBounds } from '../../core/ship-flight-physics';
import type { InertialNavigationRuntime } from '../navigation/inertial-navigation-runtime';
import { solidFieldRockObstacles } from '../local-space/local-asteroid-footprint';
import { fieldTrafficObstacles } from '../navigation/field-traffic-obstacles';
import { salvageTrafficSolids } from './salvage-work-navigation';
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
      ship: ship,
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
