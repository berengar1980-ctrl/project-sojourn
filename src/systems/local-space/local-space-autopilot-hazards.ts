import type { LocalAsteroid, LocalSpaceInstance } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import { shipFlightBounds } from '../../core/ship-flight-physics';
import { advanceAutopilotRoute } from './local-space-autopilot';
import {
  fieldTrafficObstacles,
  reviewFieldTrafficRoute,
  trafficRouteBodies,
} from '../navigation/field-traffic-obstacles';
import type { FieldRouteObstacle } from '../navigation/field-ship-routing';
import type { ShieldWorldGeometry } from './local-space-collision';
import { planMiningApproachRoute, planPointRoute } from './local-space-navigation';
import { solidFieldRockObstacles } from './local-asteroid-footprint';
import {
  MINING_STANDOFF,
  workPointFromDirection,
  workSurfaceDistance,
} from './local-space-work-geometry';
import { routeGoalMoved } from '../../core/field-geometry';
import { crewAvoidsAsteroid, findRouteAsteroidHazard } from './local-space-hazard-avoidance';

export class LocalSpaceAutopilotHazards {
  private elapsed = 0;
  private recoveryPending = false;
  private destination: WorldPoint | undefined;
  private readonly checked = new Set<string>();

  constructor(
    private readonly instance: LocalSpaceInstance,
    private readonly shield: ShieldWorldGeometry,
    private readonly speed: number,
    private readonly crew: { readonly piloting: number; readonly sensors: number },
    private readonly random: () => number,
    private readonly notice: (message: string) => void,
    private readonly additionalObstacles: () => readonly LocalAsteroid[] = () => [],
    private readonly getTraffic: () => readonly FieldRouteObstacle[] = () =>
      fieldTrafficObstacles(instance, 'player')
  ) {}

  advanceRoute(...args: Parameters<typeof advanceAutopilotRoute>) {
    const [ship, route, index, speed, dt, brake, reverse, turnRate, , performance, bounds] = args;
    return advanceAutopilotRoute(
      ship,
      route,
      index,
      speed,
      dt,
      brake,
      reverse,
      turnRate,
      {
        obstacles: this.getTraffic(),
        ...(this.destination ? { destination: this.destination } : {}),
        solids: () =>
          solidFieldRockObstacles([...this.instance.asteroids, ...this.additionalObstacles()]),
        clearance: Math.max(this.shield.radiusX, this.shield.radiusY),
      },
      performance,
      bounds ?? shipFlightBounds(this.instance.width, this.instance.height)
    );
  }

  reset(): void {
    this.elapsed = 0;
    this.checked.clear();
    this.destination = undefined;
    this.recoveryPending = false;
  }

  noteSolidContact(): void {
    this.recoveryPending = true;
  }

  /** One check per obstacle: recognition by sensors and a separate piloting reaction. */
  review(
    seconds: number,
    route: readonly WorldPoint[],
    index: number,
    workTarget?: LocalAsteroid,
    destination?: WorldPoint
  ): { readonly route: readonly WorldPoint[]; readonly index: number } {
    this.destination = destination ?? route[route.length - 1] ?? this.destination;
    this.elapsed += seconds;
    if (this.elapsed < 0.65) return { route, index };
    this.elapsed = 0;
    const forceRecovery = this.recoveryPending;
    this.recoveryPending = false;
    const clearance = Math.max(this.shield.radiusX, this.shield.radiusY) + 24;
    const endpoint = route[route.length - 1];
    if (
      workTarget &&
      (!endpoint ||
        routeGoalMoved(
          endpoint,
          workPointFromDirection(
            workTarget.position,
            0,
            workSurfaceDistance(workTarget.radius, MINING_STANDOFF),
            { x: endpoint.x - workTarget.position.x, y: endpoint.y - workTarget.position.y }
          )
        ))
    ) {
      const updated = planMiningApproachRoute({
        start: this.instance.ship.position,
        target: workTarget,
        preferredApproach: endpoint ?? this.instance.ship.position,
        asteroids: [
          ...this.instance.asteroids,
          ...this.additionalObstacles(),
          ...trafficRouteBodies(this.getTraffic()),
        ],
        clearance,
        width: this.instance.width,
        height: this.instance.height,
      });
      return { route: updated, index: 1 };
    }
    const traffic = reviewFieldTrafficRoute(
      {
        start: this.instance.ship.position,
        asteroids: [...this.instance.asteroids, ...this.additionalObstacles()],
        clearance,
        width: this.instance.width,
        height: this.instance.height,
      },
      route,
      index,
      this.getTraffic(),
      destination ?? endpoint,
      forceRecovery
    );
    return this.reviewAsteroidHazard(traffic.route, traffic.index, clearance);
  }

  private reviewAsteroidHazard(
    route: readonly WorldPoint[],
    index: number,
    clearance: number
  ): { readonly route: readonly WorldPoint[]; readonly index: number } {
    const waypoint = route[index];
    if (!waypoint) return { route, index };
    const hazard = findRouteAsteroidHazard(
      this.instance.ship,
      waypoint,
      [...this.instance.asteroids, ...this.additionalObstacles()],
      clearance,
      this.speed
    );
    if (!hazard || this.checked.has(hazard.asteroid.id)) return { route, index };
    this.checked.add(hazard.asteroid.id);
    if (
      !crewAvoidsAsteroid(this.crew.piloting, this.crew.sensors, hazard.timeToCrossing, this.random)
    ) {
      this.notice('NAV > ASTEROID IM KURS · AUSWEICHREAKTION NICHT RECHTZEITIG');
      return { route, index };
    }
    const projected = [...this.instance.asteroids, ...this.additionalObstacles()].map((asteroid) =>
      asteroid.id === hazard.asteroid.id
        ? { ...asteroid, position: hazard.predictedPosition }
        : asteroid
    );
    const detour = planPointRoute({
      start: this.instance.ship.position,
      target: waypoint,
      asteroids: projected,
      clearance,
      width: this.instance.width,
      height: this.instance.height,
    });
    if (detour.compromised || detour.route.length <= 2) {
      this.notice('NAV > GEFAHR ERKANNT · KEIN SICHERER AUSWEICHKURS');
      return { route, index };
    }
    this.notice('NAV > SENSORIK / STEUERMANN · AUSWEICHKURS BERECHNET');
    return { route: [...detour.route, ...route.slice(index + 1)], index: 1 };
  }
}
