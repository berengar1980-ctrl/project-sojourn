import type { LocalSpaceInstance } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import { routePredictionSeconds, type RouteEntryMotion } from '../../core/field-geometry';
import type { ShieldWorldGeometry } from './local-space-collision';
import type {
  PointRoutePlanningOptions,
  RoutePlanningOptions,
  RouteObstacle,
} from './local-space-navigation';
import { selectedRouteOptions } from './local-space-scanning';
import type { LocalSpaceServiceOptions } from './local-space-options';
import { trafficRouteBodies } from '../navigation/field-traffic-obstacles';

/** Merge moving, recoverable wrecks into the normal asteroid route graph. */
function navigationBodies(
  instance: LocalSpaceInstance,
  additional: readonly RouteObstacle[]
): readonly RouteObstacle[] {
  return additional.length ? [...instance.asteroids, ...additional] : instance.asteroids;
}

export function selectedWreckAwareRouteOptions(
  options: Pick<
    LocalSpaceServiceOptions,
    'instance' | 'additionalObstacles' | 'getTrafficObstacles' | 'flightPerformance'
  >,
  selectedId: string | null,
  shield: ShieldWorldGeometry
): RoutePlanningOptions | null {
  const instance = options.instance;
  const additional = [
    ...(options.additionalObstacles?.() ?? []),
    ...trafficRouteBodies(options.getTrafficObstacles?.() ?? []),
  ];
  const route = selectedRouteOptions(instance, selectedId, shield);
  return route
    ? {
        ...route,
        ...routeMotionOptions(options),
        minimumClearance: Math.max(shield.radiusX, shield.radiusY),
        asteroids: navigationBodies(instance, additional),
      }
    : null;
}

export function pointWreckAwareRouteOptions(
  options: Pick<
    LocalSpaceServiceOptions,
    'instance' | 'additionalObstacles' | 'getTrafficObstacles' | 'flightPerformance'
  >,
  target: WorldPoint,
  shield: ShieldWorldGeometry
): PointRoutePlanningOptions {
  const instance = options.instance;
  const additional = [
    ...(options.additionalObstacles?.() ?? []),
    ...trafficRouteBodies(options.getTrafficObstacles?.() ?? []),
  ];
  return {
    start: { ...instance.ship.position },
    ...routeMotionOptions(options),
    target,
    asteroids: navigationBodies(instance, additional),
    clearance: Math.max(shield.radiusX, shield.radiusY) + 24,
    minimumClearance: Math.max(shield.radiusX, shield.radiusY),
    width: instance.width,
    height: instance.height,
  };
}

function routeMotionOptions(
  options: Pick<LocalSpaceServiceOptions, 'instance' | 'flightPerformance'>
): { entryMotion: RouteEntryMotion; predictionSeconds: number } {
  const ship = options.instance.ship;
  const acceleration = options.flightPerformance?.accelerationMetersPerSecond2 ?? 30;
  return {
    entryMotion: {
      velocity: { ...ship.velocity },
      headingRadians: ship.headingRadians,
      acceleration,
      turnRate: options.flightPerformance?.turnRateRadiansPerSecond ?? 1.15,
    },
    predictionSeconds: routePredictionSeconds(
      Math.hypot(ship.velocity.x, ship.velocity.y),
      acceleration
    ),
  };
}
