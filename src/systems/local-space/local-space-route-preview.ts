import type { WorldPoint } from '../../core/world-types';
import type { LocalShipState } from '../../core/local-space-types';
import type { FieldRouteObstacle } from '../../core/field-traffic-types';
import type { RouteFlightPreview, RouteFlightSample } from '../../core/route-flight-preview';
import { LOCAL_PHYSICS_STEP_SECONDS } from '../../core/simulation-step';
import {
  flightStepContactsObstacle,
  previewFlightContact,
  shipFlightBounds,
  type ShipFlightBounds,
  type ShipFlightPerformance,
} from '../../core/ship-flight-physics';
import { advanceAutopilotRoute } from './local-space-autopilot';
import { localAsteroidContactRadius } from './local-asteroid-footprint';
import { routeEntryBrakingPoint } from '../../core/field-geometry';
import { routeEntryTurnLead, routeObstacleVelocity } from './local-space-route-flanks';
import {
  planMiningApproachRoute,
  planPointRoute,
  type PointRoutePlan,
  type PointRoutePlanningOptions,
  type RoutePlanningOptions,
} from './local-space-navigation';

const MAX_PREVIEW_SECONDS = 120;
const MOVING_FORECAST_SECONDS = 3;

export interface PreviewedRoutePlan extends PointRoutePlan {
  readonly flightPreview?: RouteFlightPreview;
}

function previewObstacles(options: PointRoutePlanningOptions): FieldRouteObstacle[] {
  return options.asteroids
    .filter((rock) => rock.routeBlocking)
    .map((rock) => ({
      id: rock.id,
      position: rock.position,
      radius: localAsteroidContactRadius(rock),
      velocity: routeObstacleVelocity(rock) ?? { x: 0, y: 0 },
    }));
}

function sample(ship: LocalShipState, seconds: number, routeIndex: number): RouteFlightSample {
  return {
    position: { ...ship.position },
    velocity: { ...ship.velocity },
    headingRadians: ship.headingRadians,
    seconds,
    routeIndex,
  };
}

function previewContact(
  start: WorldPoint,
  end: WorldPoint,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  from: number,
  to: number
): FieldRouteObstacle | undefined {
  return obstacles.find((rock) => {
    const moving = Math.hypot(rock.velocity?.x ?? 0, rock.velocity?.y ?? 0) >= 1;
    // Do not extrapolate free moving objects across a whole journey.
    if (moving && from >= MOVING_FORECAST_SECONDS) return false;
    return flightStepContactsObstacle(start, end, rock, clearance, from, to);
  });
}

/** Run the same route follower and physical time step on a detached, unboosted pose. */
export function traceRouteFlight(
  options: PointRoutePlanningOptions,
  route: readonly WorldPoint[]
): RouteFlightPreview | undefined {
  const motion = options.entryMotion;
  if (!motion?.cruiseSpeed || route.length < 2) return undefined;
  const performance: ShipFlightPerformance = {
    combatSpeed: motion.cruiseSpeed,
    accelerationMetersPerSecond2: motion.acceleration,
    turnRateRadiansPerSecond: motion.turnRate,
  };
  const ship: LocalShipState = {
    position: { ...options.start },
    velocity: { ...motion.velocity },
    headingRadians: motion.headingRadians,
    turnRateRadiansPerSecond: 0,
    angularThrust: 0,
    lateralThrust: 0,
    longitudinalThrust: 0,
    get speed() {
      return Math.hypot(this.velocity.x, this.velocity.y);
    },
  };
  const obstacles = previewObstacles(options);
  const bounds = shipFlightBounds(options.width, options.height);
  const clearance = options.minimumClearance ?? options.clearance;
  const samples = [sample(ship, 0, 1)];
  const dt = LOCAL_PHYSICS_STEP_SECONDS;
  let index = 1;
  for (let frame = 0; frame < MAX_PREVIEW_SECONDS / dt; frame += 1) {
    const start = { ...ship.position };
    const seconds = (frame + 1) * dt;
    const result = advanceAutopilotRoute(
      ship,
      route,
      index,
      motion.cruiseSpeed,
      dt,
      true,
      true,
      1,
      undefined,
      performance,
      bounds
    );
    const advanced = result.nextIndex !== index;
    index = result.nextIndex;
    const contact = previewContact(
      start,
      ship.position,
      obstacles,
      clearance,
      seconds - dt,
      seconds
    );
    if (frame % 8 === 7 || contact || result.completed || advanced)
      samples.push(sample(ship, seconds, index));
    if (contact) return { samples, completed: false, contactId: contact.id };
    if (result.completed) return { samples, completed: true };
  }
  const elapsed = Math.ceil(MAX_PREVIEW_SECONDS / dt) * dt;
  if (samples.at(-1)?.seconds !== elapsed) samples.push(sample(ship, elapsed, index));
  return { samples, completed: false };
}

function verified(preview: RouteFlightPreview | undefined): boolean {
  return preview?.completed === true && !preview.contactId;
}

function routeSeconds(preview: RouteFlightPreview | undefined): number {
  return verified(preview) ? (preview?.samples.at(-1)?.seconds ?? Infinity) : Infinity;
}

function withFlightPreview(
  plan: PointRoutePlan,
  preview: RouteFlightPreview | undefined
): PreviewedRoutePlan {
  return preview && verified(preview) ? { ...plan, flightPreview: preview } : plan;
}

interface CheckedRoute {
  readonly plan: PointRoutePlan;
  readonly trace: RouteFlightPreview | undefined;
}

function checkRoute(options: PointRoutePlanningOptions, plan: PointRoutePlan): CheckedRoute {
  return { plan, trace: traceRouteFlight(options, plan.route) };
}

function entryAlternative(options: PointRoutePlanningOptions, plan: PointRoutePlan) {
  const motion = options.entryMotion!;
  const first = plan.route[1];
  const reverse = routeEntryBrakingPoint(options.start, options.target, motion);
  if (reverse) return planPointRoute({ ...options, previewDirectEntry: true });
  if (first && routeEntryTurnLead(options.start, first, motion))
    return planPointRoute({ ...options, previewEntryLead: true });
  return plan;
}

function partialDistance(trace: RouteFlightPreview, target: WorldPoint): number {
  const end = trace.samples.at(-1)?.position;
  return end ? Math.hypot(end.x - target.x, end.y - target.y) : Infinity;
}

function chooseFaster(
  options: PointRoutePlanningOptions,
  first: CheckedRoute,
  candidate: PointRoutePlan
): CheckedRoute {
  if (JSON.stringify(candidate.route) === JSON.stringify(first.plan.route)) return first;
  const second = checkRoute(options, candidate);
  if (preferCheckedRoute(first, second, options.target)) return second;
  return first;
}

function preferCheckedRoute(first: CheckedRoute, second: CheckedRoute, target: WorldPoint): boolean {
  const a = first.trace;
  const b = second.trace;
  if (!b) return false;
  if (!a) return true;
  if (verified(a) || verified(b)) return routeSeconds(b) < routeSeconds(a);
  if (Boolean(a.contactId) !== Boolean(b.contactId)) return !b.contactId;
  if (a.contactId && b.contactId) {
    const safeA = a.samples.at(-1)?.seconds ?? 0;
    const safeB = b.samples.at(-1)?.seconds ?? 0;
    if (Math.abs(safeA - safeB) > 0.5) return safeB > safeA;
  }
  return partialDistance(b, target) < partialDistance(a, target);
}

function clearanceAlternative(options: PointRoutePlanningOptions, plan: PointRoutePlan) {
  // A larger margin cannot solve an empty plan. Try present geometry at the
  // physical floor first; actual swept contact checks still use that floor.
  if (!plan.route.length && options.minimumClearance !== undefined) {
    return planPointRoute({
      ...options,
      clearance: options.minimumClearance,
      predictionSeconds: 0,
    });
  }
  return planPointRoute({ ...options, clearance: options.clearance + 28 });
}

/** Compare entry choices with actual traversal, retaining a bounded risk course. */
export function planPointRouteWithPreview(options: PointRoutePlanningOptions): PreviewedRoutePlan {
  const plan = planPointRoute(options);
  if (!options.entryMotion?.cruiseSpeed) return plan;
  const first = checkRoute(options, plan);
  const best = chooseFaster(options, first, entryAlternative(options, plan));
  if (verified(best.trace)) return withFlightPreview(best.plan, best.trace);
  const alternative = clearanceAlternative(options, best.plan);
  const chosen = chooseFaster(options, best, alternative);
  if (verified(chosen.trace)) return withFlightPreview(chosen.plan, chosen.trace);
  // A horizon limit is not a predicted collision. Do not penalize a valid
  // long route just because it takes more than the preview budget to finish.
  if (chosen.trace && !chosen.trace.contactId) return chosen.plan;
  return { ...chosen.plan, compromised: true };
}

function traceMiningApproach(options: RoutePlanningOptions, route: readonly WorldPoint[]) {
  const target = route.at(-1);
  if (!target) return undefined;
  return traceRouteFlight(
    {
      ...options,
      target,
      asteroids: [
        ...options.asteroids.filter((body) => body.id !== options.target.id),
        { ...options.target, routeBlocking: true },
      ],
    },
    route
  );
}

/** Verify the work approach and try one different approach angle, not another solver. */
export function planMiningApproachWithPreview(options: RoutePlanningOptions): PreviewedRoutePlan {
  const route = planMiningApproachRoute(options);
  const plan = { route, compromised: route.length < 2 };
  const preview = traceMiningApproach(options, route);
  if (!preview || verified(preview)) return withFlightPreview(plan, preview);
  const endpoint = route.at(-1)!;
  const alternative = planMiningApproachRoute({ ...options, avoidApproach: endpoint });
  const checked = traceMiningApproach(options, alternative);
  if (verified(checked))
    return withFlightPreview({ route: alternative, compromised: false }, checked);
  return { ...plan, compromised: true };
}

/** Shared short-horizon forecast; the same follower runs on a detached live pose. */
export function previewAutopilotContact(
  ship: LocalShipState,
  route: readonly WorldPoint[],
  index: number,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  cruiseSpeed: number,
  performance: ShipFlightPerformance,
  bounds?: ShipFlightBounds
) {
  if (!route[index]) return undefined;
  let nextIndex = index;
  const { onTractorAnchor: _observer, ...maneuver } = performance.maneuver ?? {};
  const safePerformance = { ...performance, maneuver };
  return previewFlightContact(ship, obstacles, clearance, cruiseSpeed * 1.65, (trial, dt) => {
    const result = advanceAutopilotRoute(
      trial,
      route,
      nextIndex,
      cruiseSpeed,
      dt,
      true,
      true,
      1,
      undefined,
      safePerformance,
      bounds
    );
    nextIndex = result.nextIndex;
  });
}
