import { advanceManualFlight, type ManualFlightInput } from '../navigation/manual-flight-control';
import type { WorldPoint } from '../../core/world-types';
import { shipFlightBounds } from '../../core/ship-flight-physics';
import type { InertialNavigationRuntime } from '../navigation/inertial-navigation-runtime';
import { fieldTrafficObstacles } from '../navigation/field-traffic-obstacles';
import { solidFieldRockObstacles } from './local-asteroid-footprint';
import type { ShieldWorldGeometry } from './local-space-collision';
import type { LocalSpaceServiceOptions } from './local-space-options';

export function advanceLocalInertialNavigation(
  runtime: InertialNavigationRuntime,
  options: LocalSpaceServiceOptions,
  shield: ShieldWorldGeometry,
  target: WorldPoint,
  deltaSeconds: number
): readonly WorldPoint[] {
  return runtime.advance(
    {
      ship: options.instance.ship,
      target,
      performance: options.flightPerformance ?? {
        combatSpeed: options.approachSpeed,
        accelerationMetersPerSecond2: 30,
        turnRateRadiansPerSecond: 1.15 * (options.turnRateMultiplier ?? 1),
      },
      obstacles: [
        ...solidFieldRockObstacles([
          ...options.instance.asteroids,
          ...(options.additionalObstacles?.() ?? []),
        ]),
        ...(options.getTrafficObstacles?.() ?? fieldTrafficObstacles(options.instance, 'player')),
      ],
      adaptiveSearch: true,
      preferForwardTravel: true,
      clearance: Math.max(shield.radiusX, shield.radiusY),
      bounds: shipFlightBounds(options.instance.width, options.instance.height),
    },
    deltaSeconds
  );
}

export function advanceLocalManualFlight(
  options: LocalSpaceServiceOptions,
  input: ManualFlightInput,
  dt: number
): void {
  advanceManualFlight(
    options.instance.ship,
    input,
    options.flightPerformance ?? {
      combatSpeed: options.approachSpeed,
      accelerationMetersPerSecond2: 30,
      turnRateRadiansPerSecond: 1.15 * (options.turnRateMultiplier ?? 1),
    },
    shipFlightBounds(options.instance.width, options.instance.height),
    dt
  );
}
