import type { PhysicalShipState } from '../../core/physical-ship-state';
import type { FieldRouteObstacle } from '../../core/field-traffic-types';
import type { WorldPoint } from '../../core/world-types';
import {
  advanceShipDrift,
  applySteeredShipThrust,
  brakeShip,
  flightStepContactsObstacle,
  turnShipTowardHeading,
  type ShipFlightBounds,
  type ShipFlightPerformance,
} from '../../core/ship-flight-physics';

export type FlightManeuver =
  | { readonly kind: 'drive'; readonly heading: number; readonly speed: number }
  | { readonly kind: 'translate'; readonly direction: WorldPoint; readonly speed: number }
  | { readonly kind: 'coast' }
  | { readonly kind: 'brake' };

export interface ManeuverPlanningInput {
  readonly ship: PhysicalShipState;
  readonly target: WorldPoint;
  readonly performance: ShipFlightPerformance;
  readonly obstacles: readonly FieldRouteObstacle[];
  readonly clearance: number;
  readonly bounds?: ShipFlightBounds;
  readonly horizonSeconds?: number;
  readonly previous?: FlightManeuver;
}

export interface ManeuverPlan {
  readonly maneuver: FlightManeuver;
  readonly trajectory: readonly WorldPoint[];
  readonly safe: boolean;
  readonly score: number;
  readonly contactSeconds?: number;
}

const STEP = 0.1;

function range(a: WorldPoint, b: WorldPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Execute the same command used in the forecast, without a path-error feedback term. */
export function advanceFlightManeuver(
  ship: PhysicalShipState,
  maneuver: FlightManeuver,
  performance: ShipFlightPerformance,
  seconds: number,
  bounds?: ShipFlightBounds
): void {
  if (maneuver.kind !== 'drive') {
    ship.angularThrust = 0;
    ship.turnRateRadiansPerSecond = 0;
  }
  if (maneuver.kind === 'coast') {
    ship.longitudinalThrust = 0;
    ship.lateralThrust = 0;
    delete ship.cruiseThrust;
    delete ship.rcsOnly;
    advanceShipDrift(ship, seconds, bounds);
    return;
  }
  if (maneuver.kind === 'brake') {
    brakeShip(ship, seconds, performance, bounds);
    return;
  }
  const headingError =
    maneuver.kind === 'drive'
      ? turnShipTowardHeading(
          ship,
          maneuver.heading,
          performance.turnRateRadiansPerSecond,
          seconds,
          performance.authority
        )
      : 0;
  applySteeredShipThrust(ship, {
    headingError,
    referenceSpeed: performance.combatSpeed,
    targetSpeed: maneuver.speed,
    acceleration: performance.accelerationMetersPerSecond2,
    deltaSeconds: seconds,
    ...(maneuver.kind === 'translate'
      ? { translation: maneuver.direction, translationMultiplier: 0.4 }
      : {}),
    ...(performance.authority ? { authority: performance.authority } : {}),
    ...(bounds ? { bounds } : {}),
  });
}

function candidates(input: ManeuverPlanningInput): FlightManeuver[] {
  const { ship, target, performance } = input;
  const dx = target.x - ship.position.x;
  const dy = target.y - ship.position.y;
  const distance = Math.hypot(dx, dy);
  const bearing = Math.atan2(dy, dx);
  const speed = Math.min(
    performance.combatSpeed,
    Math.sqrt(2 * performance.accelerationMetersPerSecond2 * distance)
  );
  const commands: FlightManeuver[] = [{ kind: 'brake' }, { kind: 'coast' }];
  if (input.previous) commands.push(input.previous);
  for (const offset of [0, -0.35, 0.35, -0.75, 0.75, -1.2, 1.2, -1.57, 1.57]) {
    commands.push({ kind: 'drive', heading: bearing + offset, speed });
    commands.push({ kind: 'drive', heading: bearing + offset, speed: speed * 0.55 });
  }
  if (distance > 0) {
    for (const offset of [0, -0.65, 0.65]) {
      commands.push({
        kind: 'translate',
        direction: { x: Math.cos(bearing + offset), y: Math.sin(bearing + offset) },
        speed: Math.min(speed, performance.combatSpeed * 0.4),
      });
    }
  }
  return commands;
}

function detachedPose(ship: PhysicalShipState): PhysicalShipState {
  const trial = { ...ship, position: { ...ship.position }, velocity: { ...ship.velocity } };
  delete trial.trafficProgress;
  return trial;
}

function nearbyObstacles(input: ManeuverPlanningInput, horizon: number): FieldRouteObstacle[] {
  const { ship, performance, clearance } = input;
  const reach = Math.max(performance.combatSpeed, Math.hypot(ship.velocity.x, ship.velocity.y));
  return input.obstacles.filter((rock) => {
    const drift = Math.hypot(rock.velocity?.x ?? 0, rock.velocity?.y ?? 0);
    return range(ship.position, rock.position) <= (reach + drift) * horizon + rock.radius + clearance;
  });
}

function forecast(
  input: ManeuverPlanningInput,
  maneuver: FlightManeuver,
  obstacles: readonly FieldRouteObstacle[],
  horizon: number
): ManeuverPlan {
  const trial = detachedPose(input.ship);
  const trajectory: WorldPoint[] = [{ ...trial.position }];
  let effort = 0;
  for (let time = 0; time < horizon - 0.000001;) {
    const seconds = Math.min(STEP, horizon - time);
    const start = { ...trial.position };
    advanceFlightManeuver(trial, maneuver, input.performance, seconds, input.bounds);
    trajectory.push({ ...trial.position });
    const contact = obstacles.some((rock) =>
      flightStepContactsObstacle(start, trial.position, rock, input.clearance, time, time + seconds)
    );
    if (contact)
      return { maneuver, trajectory, safe: false, score: -Infinity, contactSeconds: time + seconds };
    effort +=
      (Math.abs(trial.angularThrust) +
        Math.abs(trial.lateralThrust) +
        Math.abs(trial.longitudinalThrust)) *
      seconds;
    time += seconds;
  }
  const remaining = range(trial.position, input.target);
  const speed = Math.hypot(trial.velocity.x, trial.velocity.y);
  const stoppingDistance = speed ** 2 / Math.max(1, 2 * input.performance.accelerationMetersPerSecond2);
  const overshoot = Math.max(0, stoppingDistance - remaining);
  const score =
    range(input.ship.position, input.target) -
    remaining -
    overshoot * 2 -
    effort * 0.5 +
    (maneuver === input.previous ? 3 : 0);
  return { maneuver, trajectory, safe: true, score };
}

/** Bounded receding-horizon search. Samples commands, never a reference polyline. */
export function planFlightManeuver(input: ManeuverPlanningInput): ManeuverPlan {
  const horizon = Math.max(STEP, Math.min(6, input.horizonSeconds ?? 3));
  const obstacles = nearbyObstacles(input, horizon);
  let best: ManeuverPlan | undefined;
  for (const command of candidates(input)) {
    const plan = forecast(input, command, obstacles, horizon);
    if (!best || (plan.safe && (!best.safe || plan.score > best.score))) best = plan;
    else if (!best.safe && !plan.safe && (plan.contactSeconds ?? 0) > (best.contactSeconds ?? 0))
      best = plan;
  }
  return best!;
}
