import type { LocalAsteroid, LocalSpaceInstance } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import { shipFlightBounds, type ShipFlightPerformance } from '../../core/ship-flight-physics';
import { advanceAutopilotRoute } from './local-space-autopilot';
import {
  fieldTrafficObstacles,
  reviewFieldTrafficRoute,
  trafficRouteBodies,
} from '../navigation/field-traffic-obstacles';
import type { FieldRouteObstacle } from '../navigation/field-ship-routing';
import type { ShieldWorldGeometry } from './local-space-collision';
import {
  planMiningApproachRoute,
  planPointRoute,
  routeSegmentClear,
} from './local-space-navigation';
import { solidFieldRockObstacles } from './local-asteroid-footprint';
import { workPointFromDirection, workSurfaceDistance } from './local-space-work-geometry';
import {
  distance,
  routeGoalMoved,
  routeMotionInputs,
  routeRecoverySpeedFactor,
} from '../../core/field-geometry';
import { endTrafficLeg } from '../navigation/field-traffic-priority';
import {
  crewAvoidsAsteroid,
  findRouteAsteroidHazard,
  previewRouteAsteroidHazard,
} from './local-space-hazard-avoidance';

export class LocalSpaceAutopilotHazards {
  private elapsed = 0;
  private recoveryPending = false;
  private destination: WorldPoint | undefined;
  private readonly checked = new Set<string>();
  private stalledSeconds = 0;
  private bestRange = Infinity;
  private progressRoute: readonly WorldPoint[] | undefined;
  private progressIndex = -1;
  private progressWaypoint: WorldPoint | undefined;
  private retried = false;
  private fallback = false;

  constructor(
    private readonly instance: LocalSpaceInstance,
    private readonly shield: ShieldWorldGeometry,
    private readonly speed: number,
    private readonly crew: { readonly piloting: number; readonly sensors: number },
    private readonly random: () => number,
    private readonly notice: (message: string) => void,
    private readonly additionalObstacles: () => readonly LocalAsteroid[] = () => [],
    private readonly getTraffic: () => readonly FieldRouteObstacle[] = () =>
      fieldTrafficObstacles(instance, 'player'),
    private readonly performance?: ShipFlightPerformance
  ) {}

  advanceRoute(...args: Parameters<typeof advanceAutopilotRoute>) {
    const [ship, route, index, speed, dt, brake, reverse, turnRate, , performance, bounds] = args;
    return advanceAutopilotRoute(
      ship,
      route,
      index,
      this.fallback ? speed * routeRecoverySpeedFactor(8) : speed,
      dt,
      brake,
      reverse,
      turnRate,
      {
        obstacles: this.getTraffic(),
        ...(this.destination ? { destination: this.destination } : {}),
        ...(this.fallback
          ? { manageLeg: false }
          : {
              solids: () =>
                solidFieldRockObstacles([
                  ...this.instance.asteroids,
                  ...this.additionalObstacles(),
                ]),
            }),
        clearance: Math.max(this.shield.radiusX, this.shield.radiusY),
      },
      this.fallback && performance
        ? { ...performance, maneuver: { ...performance.maneuver, boostActive: false } }
        : performance,
      bounds ?? shipFlightBounds(this.instance.width, this.instance.height)
    );
  }

  reset(): void {
    this.elapsed = 0;
    this.checked.clear();
    this.destination = undefined;
    this.recoveryPending = false;
    this.stalledSeconds = 0;
    this.bestRange = Infinity;
    this.progressRoute = undefined;
    this.progressIndex = -1;
    this.progressWaypoint = undefined;
    this.retried = false;
    this.fallback = false;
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
    const recovery =
      destination && !workTarget
        ? this.reviewProgress(seconds, route, index, destination)
        : undefined;
    if (recovery) return recovery;
    this.elapsed += seconds;
    if (this.elapsed < 0.65) return { route, index };
    this.elapsed = 0;
    const forceRecovery = this.recoveryPending;
    this.recoveryPending = false;
    if (this.retried && !forceRecovery && !route[index] && !workTarget) return { route, index };
    if (!route.length && destination && !workTarget) {
      const recovered = this.recoverEmptyOrder(destination);
      if (recovered.length >= 2) return { route: recovered, index: 1 };
    }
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
            workSurfaceDistance(workTarget.radius, 120),
            { x: endpoint.x - workTarget.position.x, y: endpoint.y - workTarget.position.y }
          )
        ))
    ) {
      const updated = planMiningApproachRoute({
        start: this.instance.ship.position,
        ...this.motionOptions(),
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
        ...this.motionOptions(),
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
    if (!traffic.route.length && this.canRetainLeg(route[index])) return { route, index };
    return this.reviewAsteroidHazard(traffic.route, traffic.index, clearance);
  }

  private recoverEmptyOrder(destination: WorldPoint): readonly WorldPoint[] {
    const clearance = Math.max(this.shield.radiusX, this.shield.radiusY);
    const plan = planPointRoute({
      start: { ...this.instance.ship.position },
      ...this.motionOptions(),
      predictionSeconds: 0,
      asteroids: [
        ...this.instance.asteroids,
        ...this.additionalObstacles(),
        ...trafficRouteBodies(this.getTraffic()),
      ],
      clearance,
      minimumClearance: clearance,
      width: this.instance.width,
      height: this.instance.height,
      target: destination,
    });
    return plan.route;
  }

  private canRetainLeg(waypoint: WorldPoint | undefined): boolean {
    if (!waypoint) return false;
    return routeSegmentClear(
      this.instance.ship.position,
      waypoint,
      [...this.instance.asteroids, ...this.additionalObstacles()],
      Math.max(this.shield.radiusX, this.shield.radiusY)
    );
  }

  private motionOptions() {
    return {
      ...routeMotionInputs(
        this.instance.ship,
        this.performance?.accelerationMetersPerSecond2 ?? 30,
        this.performance?.turnRateRadiansPerSecond ?? 1.15,
        this.speed
      ),
      minimumClearance: Math.max(this.shield.radiusX, this.shield.radiusY),
    };
  }

  /** Progress is measured against the active leg, not the distant destination. */
  private reviewProgress(
    seconds: number,
    route: readonly WorldPoint[],
    index: number,
    destination: WorldPoint
  ): { route: readonly WorldPoint[]; index: number } | undefined {
    if (this.fallback) return { route, index };
    const waypoint = route[index] ?? destination;
    const range = distance(this.instance.ship.position, waypoint);
    if (route === this.progressRoute && index > this.progressIndex) {
      this.stalledSeconds = 0;
      this.retried = false;
    }
    if (!this.progressWaypoint || distance(this.progressWaypoint, waypoint) > 0.5) {
      this.bestRange = range;
      this.progressWaypoint = { ...waypoint };
    }
    this.progressRoute = route;
    this.progressIndex = index;
    const requiredProgress = Math.min(4, Math.max(0.15, this.bestRange * 0.1));
    if (range < this.bestRange - requiredProgress) {
      this.stalledSeconds = 0;
      this.bestRange = range;
      this.retried = false;
    } else {
      this.stalledSeconds += seconds;
    }
    if (routeRecoverySpeedFactor(this.stalledSeconds) > 0) {
      this.fallback = true;
      endTrafficLeg(this.instance.ship);
      this.notice('NAV > KURS BLOCKIERT · RISIKOFLUG MIT REDUZIERTEM TEMPO');
      return { route: this.riskRoute(destination), index: 1 };
    }
    if (!this.retried && this.stalledSeconds >= 4) {
      this.retried = true;
      this.recoveryPending = true;
    }
    return undefined;
  }

  /** One final low-margin route, then a committed risk course if none exists. */
  private riskRoute(destination: WorldPoint): readonly WorldPoint[] {
    const start = { ...this.instance.ship.position };
    const clearance = Math.max(this.shield.radiusX, this.shield.radiusY);
    const plan = planPointRoute({
      start,
      target: destination,
      ...this.motionOptions(),
      predictionSeconds: 0,
      asteroids: [...this.instance.asteroids, ...this.additionalObstacles()],
      clearance,
      minimumClearance: clearance,
      width: this.instance.width,
      height: this.instance.height,
    });
    return plan.route.length >= 2 ? plan.route : [start, destination];
  }

  private trajectoryHazard(route: readonly WorldPoint[], index: number, clearance: number) {
    if (!this.performance) return null;
    return previewRouteAsteroidHazard(
      this.instance.ship,
      route,
      index,
      [...this.instance.asteroids, ...this.additionalObstacles()],
      Math.min(clearance, Math.max(this.shield.radiusX, this.shield.radiusY)),
      this.speed,
      this.performance
    );
  }

  private reviewAsteroidHazard(
    route: readonly WorldPoint[],
    index: number,
    clearance: number
  ): { readonly route: readonly WorldPoint[]; readonly index: number } {
    const waypoint = route[index];
    if (!waypoint) return { route, index };
    const hazard =
      this.trajectoryHazard(route, index, clearance) ??
      findRouteAsteroidHazard(
        this.instance.ship,
        waypoint,
        [...this.instance.asteroids, ...this.additionalObstacles()],
        clearance,
        this.speed,
        null,
        this.performance?.accelerationMetersPerSecond2 ?? 30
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
      ...this.motionOptions(),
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
