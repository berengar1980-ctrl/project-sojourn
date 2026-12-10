import type { WorldPoint } from '../../core/world-types';
import type { LocalShipState } from '../../core/local-space-types';
import type { FieldRouteObstacle } from '../../core/field-traffic-types';
import { LOCAL_PHYSICS_STEP_SECONDS } from '../../core/simulation-step';
import {
  flightStepContactsObstacle,
  shipFlightBounds,
  type ShipFlightPerformance,
} from '../../core/ship-flight-physics';
import { advanceAutopilotRoute } from './local-space-autopilot';
import { localAsteroidContactRadius } from './local-asteroid-footprint';
import { routeObstacleVelocity } from './local-space-route-flanks';
import {
  planPointRoute,
  type PointRoutePlan,
  type PointRoutePlanningOptions,
} from './local-space-navigation';

const MAX_PREVIEW_SECONDS = 120;
const MOVING_FORECAST_SECONDS = 3;

export interface RouteFlightSample {
  readonly position: WorldPoint;
  readonly velocity: WorldPoint;
  readonly headingRadians: number;
  readonly seconds: number;
}

export interface RouteFlightPreview {
  readonly samples: readonly RouteFlightSample[];
  readonly completed: boolean;
  readonly contactId?: string;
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

function sample(ship: LocalShipState, seconds: number): RouteFlightSample {
  return {
    position: { ...ship.position },
    velocity: { ...ship.velocity },
    headingRadians: ship.headingRadians,
    seconds,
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
  const samples = [sample(ship, 0)];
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
    index = result.nextIndex;
    const contact = previewContact(
      start,
      ship.position,
      obstacles,
      clearance,
      seconds - dt,
      seconds
    );
    if (frame % 8 === 7 || contact || result.completed) samples.push(sample(ship, seconds));
    if (contact) return { samples, completed: false, contactId: contact.id };
    if (result.completed) return { samples, completed: true };
  }
  return { samples, completed: false };
}

function verified(preview: RouteFlightPreview | undefined): boolean {
  return preview?.completed === true && !preview.contactId;
}

function routeSeconds(preview: RouteFlightPreview | undefined): number {
  return verified(preview) ? (preview?.samples.at(-1)?.seconds ?? Infinity) : Infinity;
}

/** Compare a live curved entry with the direct plan; only actual traversal earns priority. */
export function planPointRouteWithPreview(options: PointRoutePlanningOptions): PointRoutePlan {
  const plan = planPointRoute(options);
  const preview = traceRouteFlight(options, plan.route);
  if (!options.entryMotion?.cruiseSpeed) return plan;
  const curved = planPointRoute({ ...options, previewEntryLead: true });
  const same = JSON.stringify(curved.route) === JSON.stringify(plan.route);
  const curvedPreview = same ? preview : traceRouteFlight(options, curved.route);
  if (routeSeconds(curvedPreview) < routeSeconds(preview)) return curved;
  if (verified(preview)) return plan;
  const alternative = planPointRoute({ ...options, clearance: options.clearance + 28 });
  if (verified(traceRouteFlight(options, alternative.route))) return alternative;
  // Retain a possible course; live crew checks and bounded risk recovery still own execution.
  return { ...(plan.route.length ? plan : curved), compromised: true };
}
