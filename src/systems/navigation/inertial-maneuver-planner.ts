import { SHIP_RCS_ACCELERATION_FACTOR } from '../../core/ship-flight-performance';
import type { PhysicalShipState } from '../../core/physical-ship-state';
import type { FieldRouteObstacle } from '../../core/field-traffic-types';
import type { WorldPoint } from '../../core/world-types';
import {
  advanceShipDrift,
  applySteeredShipThrust,
  brakeShip,
  flightStepContactsObstacle,
  flightAngleDelta,
  turnShipTowardHeading,
  type ShipFlightBounds,
  type ShipFlightPerformance,
} from '../../core/ship-flight-physics';

import type {
  FlightCommand,
  FlightManeuver,
  FlightForecastSample,
  FlightManeuverPreference,
  FlightPlanCheckpoint,
} from '../../core/inertial-navigation-types';
export type {
  FlightCommand,
  FlightManeuver,
  FlightManeuverSequence,
  FlightForecastSample,
  FlightManeuverPreference,
} from '../../core/inertial-navigation-types';

export interface ManeuverPlanningInput {
  readonly ship: PhysicalShipState;
  readonly target: WorldPoint;
  readonly performance: ShipFlightPerformance;
  readonly obstacles: readonly FieldRouteObstacle[];
  readonly clearance: number;
  readonly bounds?: ShipFlightBounds;
  readonly horizonSeconds?: number;
  readonly previous?: FlightManeuver;
  readonly previousElapsedSeconds?: number;
  readonly adaptiveSearch?: boolean;
  readonly backgroundSearch?: boolean;
  readonly preferredHeading?: number;
  readonly preferForwardTravel?: boolean;
  readonly speedFactor?: number;
  readonly continuousFlight?: boolean;
  /** Tactical impact is a through-target pass, not an arrival or docking order. */
  readonly committedImpact?: boolean;
  readonly preference?: FlightManeuverPreference;
}

/** Runtime score augments the existing persisted flight-plan shape. */
export interface ManeuverPlan extends FlightPlanCheckpoint {
  readonly score: number;
}

export const FLIGHT_FORECAST_STEP_SECONDS = 0.05;

function range(a: WorldPoint, b: WorldPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Execute the same command used in the forecast, without a path-error feedback term. */
export function advanceFlightManeuver(
  ship: PhysicalShipState,
  maneuver: FlightCommand,
  performance: ShipFlightPerformance,
  seconds: number,
  bounds?: ShipFlightBounds
): void {
  if (maneuver.kind !== 'drive' && maneuver.kind !== 'turn' && maneuver.kind !== 'turn-translate') {
    ship.angularThrust = 0;
    ship.turnRateRadiansPerSecond = 0;
  }
  if (maneuver.kind === 'turn') {
    turnShipTowardHeading(
      ship,
      maneuver.heading,
      performance.turnRateRadiansPerSecond,
      seconds,
      performance.authority
    );
  }
  if (maneuver.kind === 'coast' || maneuver.kind === 'turn') {
    ship.longitudinalThrust = 0;
    ship.lateralThrust = 0;
    delete ship.cruiseThrust;
    delete ship.lateralCruiseThrust;
    delete ship.rcsOnly;
    advanceShipDrift(ship, seconds, bounds);
    return;
  }
  if (maneuver.kind === 'brake') {
    brakeShip(ship, seconds, performance, bounds);
    return;
  }
  advancePoweredManeuver(ship, maneuver, performance, seconds, bounds);
  if (maneuver.kind !== 'drive' && seconds > 0) {
    const side =
      -Math.sin(ship.headingRadians) * maneuver.direction.x +
      Math.cos(ship.headingRadians) * maneuver.direction.y;
    if (
      Math.abs(side) >= 0.35 &&
      maneuver.speed >= 2 &&
      (!performance.authority ||
        (performance.authority.engineAvailable && performance.authority.powerAvailable)) &&
      (Math.abs(ship.lateralThrust) <= 0.02 || Math.sign(ship.lateralThrust) === Math.sign(side))
    )
      ship.lateralCruiseThrust = Math.sign(side) * 0.18;
  }
}

function advancePoweredManeuver(
  ship: PhysicalShipState,
  maneuver: Extract<FlightCommand, { kind: 'drive' | 'translate' | 'turn-translate' }>,
  performance: ShipFlightPerformance,
  seconds: number,
  bounds?: ShipFlightBounds
): void {
  const turns = maneuver.kind === 'drive' || maneuver.kind === 'turn-translate';
  const headingError =
    turns && !performance.omnidirectional
      ? flightAngleDelta(ship.headingRadians, maneuver.heading)
      : 0;
  if (turns && !performance.omnidirectional) {
    turnShipTowardHeading(
      ship,
      maneuver.heading,
      performance.turnRateRadiansPerSecond,
      seconds,
      performance.authority
    );
  }
  if (performance.omnidirectional) {
    ship.angularThrust = 0;
    ship.turnRateRadiansPerSecond = 0;
  }
  applySteeredShipThrust(ship, {
    headingError,
    referenceSpeed: performance.combatSpeed,
    targetSpeed: maneuver.speed,
    acceleration: performance.accelerationMetersPerSecond2,
    deltaSeconds: seconds,
    ...(maneuver.kind === 'translate' || maneuver.kind === 'turn-translate'
      ? {
          translation: maneuver.direction,
          translationMultiplier: performance.omnidirectional ? 1 : SHIP_RCS_ACCELERATION_FACTOR,
        }
      : performance.omnidirectional && maneuver.kind === 'drive'
        ? {
            translation: { x: Math.cos(maneuver.heading), y: Math.sin(maneuver.heading) },
            translationMultiplier: 1,
          }
        : {}),
    ...(performance.authority ? { authority: performance.authority } : {}),
    ...(performance.maneuver ? { maneuver: performance.maneuver } : {}),
    ...(bounds ? { bounds } : {}),
  });
}

/** Sequences use elapsed command time, not proximity to predicted positions. */
export function advanceManeuverSequence(
  ship: PhysicalShipState,
  maneuver: FlightManeuver,
  performance: ShipFlightPerformance,
  elapsed: number,
  seconds: number,
  bounds?: ShipFlightBounds
): void {
  if (maneuver.kind !== 'sequence') {
    advanceFlightManeuver(ship, maneuver, performance, seconds, bounds);
    return;
  }
  const firstSeconds = Math.max(0, Math.min(seconds, maneuver.switchSeconds - elapsed));
  if (firstSeconds > 0)
    advanceFlightManeuver(ship, maneuver.first, performance, firstSeconds, bounds);
  if (seconds > firstSeconds)
    advanceFlightManeuver(ship, maneuver.second, performance, seconds - firstSeconds, bounds);
}

function remainingManeuver(input: ManeuverPlanningInput): FlightManeuver | undefined {
  const previous = input.previous;
  if (previous?.kind !== 'sequence') return previous;
  const remaining = previous.switchSeconds - (input.previousElapsedSeconds ?? 0);
  return remaining > 0 ? { ...previous, switchSeconds: remaining } : previous.second;
}

const COMPACT_OFFSETS = [0, -0.35, 0.35];
const EXPANDED_OFFSETS = [-0.75, 0.75, -1.2, 1.2, -1.57, 1.57];
const FULL_OFFSETS = [...COMPACT_OFFSETS, ...EXPANDED_OFFSETS];

function addDriveCandidates(
  commands: FlightManeuver[],
  bearing: number,
  speed: number,
  offsets: readonly number[]
): void {
  for (const offset of offsets) {
    commands.push({ kind: 'drive', heading: bearing + offset, speed });
    commands.push({ kind: 'drive', heading: bearing + offset, speed: speed * 0.55 });
  }
}

function candidates(
  input: ManeuverPlanningInput,
  previous: FlightManeuver | undefined,
  search: 'compact' | 'full' | 'expanded'
): FlightManeuver[] {
  const { ship, target, performance } = input;
  const dx = target.x - ship.position.x;
  const dy = target.y - ship.position.y;
  const distance = Math.hypot(dx, dy);
  const bearing = Math.atan2(dy, dx);
  const speed = Math.min(
    performance.combatSpeed * (input.speedFactor ?? 1),
    input.continuousFlight
      ? performance.combatSpeed
      : Math.sqrt(2 * performance.accelerationMetersPerSecond2 * distance)
  );
  if (search === 'expanded') {
    const commands: FlightManeuver[] = [];
    addDriveCandidates(commands, bearing, speed, EXPANDED_OFFSETS);
    return commands;
  }
  const commands: FlightManeuver[] = [{ kind: 'brake' }, { kind: 'coast' }];
  for (const body of input.obstacles) {
    const gap = range(ship.position, body.position);
    if (gap <= 0 || gap >= body.radius + input.clearance) continue;
    const outward = Math.atan2(
      ship.position.y - body.position.y,
      ship.position.x - body.position.x
    );
    commands.push({ kind: 'drive', heading: outward, speed });
    commands.push({
      kind: 'translate',
      direction: { x: Math.cos(outward), y: Math.sin(outward) },
      speed: Math.min(speed, performance.combatSpeed * 0.4),
    });
  }
  if (distance < 30) {
    const direction = { x: Math.cos(bearing), y: Math.sin(bearing) };
    for (const fraction of [0.1, 0.25, 0.5]) {
      commands.push({ kind: 'translate', direction, speed: Math.min(speed, distance * fraction) });
    }
  }
  if (previous) commands.push(previous);
  addDriveCandidates(
    commands,
    bearing,
    speed,
    search === 'compact' ? COMPACT_OFFSETS : FULL_OFFSETS
  );
  if (distance > 0) {
    for (const offset of [0, -0.65, 0.65]) {
      commands.push({
        kind: 'translate',
        direction: { x: Math.cos(bearing + offset), y: Math.sin(bearing + offset) },
        speed: Math.min(speed, performance.combatSpeed * 0.4),
      });
    }
  }
  if (input.preferredHeading !== undefined && !performance.omnidirectional) {
    commands.push({
      kind: 'turn-translate',
      heading: input.preferredHeading,
      direction: { x: Math.cos(bearing), y: Math.sin(bearing) },
      speed,
    });
  }
  if (forwardTravelWeight(input) > 0) {
    commands.push({
      kind: 'turn-translate',
      heading: bearing,
      direction: { x: Math.cos(bearing), y: Math.sin(bearing) },
      speed: Math.min(speed, performance.combatSpeed * 0.4),
    });
  }
  addCompositeCandidates(commands, input, bearing, speed);
  return commands.concat(input.preference?.commands() ?? []);
}

function forwardTravelWeight(input: ManeuverPlanningInput): number {
  if (!input.preferForwardTravel || input.performance.omnidirectional) return 0;
  const distance = range(input.ship.position, input.target);
  return Math.min(1, Math.max(0, (distance - 60) / 100));
}

function forwardTravelPenalty(input: ManeuverPlanningInput, trial: PhysicalShipState): number {
  const weight = forwardTravelWeight(input);
  if (weight === 0) return 0;
  const bearing = Math.atan2(
    input.target.y - input.ship.position.y,
    input.target.x - input.ship.position.x
  );
  const error = Math.abs(flightAngleDelta(trial.headingRadians, bearing));
  return weight * input.performance.combatSpeed * 1.5 * (1 - Math.cos(error));
}

function addCompositeCandidates(
  commands: FlightManeuver[],
  input: ManeuverPlanningInput,
  bearing: number,
  speed: number
): void {
  const drive: FlightCommand = { kind: 'drive', heading: bearing, speed };
  for (const offset of [-0.75, 0.75]) {
    const heading = bearing + offset;
    const direction = { x: Math.cos(heading), y: Math.sin(heading) };
    const first: FlightCommand = { kind: 'drive', heading, speed };
    commands.push({ kind: 'sequence', first, second: drive, switchSeconds: 1.2 });
    commands.push({
      kind: 'turn-translate',
      heading: bearing,
      direction,
      speed: Math.min(speed, input.performance.combatSpeed * 0.4),
    });
  }
  commands.push({ kind: 'sequence', first: { kind: 'coast' }, second: drive, switchSeconds: 0.8 });
  const velocity = input.ship.velocity;
  if (Math.hypot(velocity.x, velocity.y) < 1) return;
  const reverseHeading = Math.atan2(-velocity.y, -velocity.x);
  const angle = Math.atan2(
    Math.sin(reverseHeading - input.ship.headingRadians),
    Math.cos(reverseHeading - input.ship.headingRadians)
  );
  commands.push({
    kind: 'sequence',
    first: { kind: 'turn', heading: reverseHeading },
    second: { kind: 'brake' },
    switchSeconds: Math.abs(angle) / Math.max(0.01, input.performance.turnRateRadiansPerSecond),
  });
}

export function detachedFlightPerformance(
  performance: ShipFlightPerformance
): ShipFlightPerformance {
  const maneuver = performance.maneuver;
  return maneuver
    ? { ...performance, maneuver: { ...maneuver, onTractorAnchor: () => {} } }
    : performance;
}

function detachedPose(ship: PhysicalShipState): PhysicalShipState {
  const trial = { ...ship, position: { ...ship.position }, velocity: { ...ship.velocity } };
  delete trial.trafficProgress;
  return trial;
}

function nearbyObstacles(input: ManeuverPlanningInput, horizon: number): FieldRouteObstacle[] {
  const { ship, performance, clearance } = input;
  const maximum = performance.combatSpeed * (performance.maneuver?.boostActive ? 1.65 : 1.05);
  const reach = Math.max(maximum, Math.hypot(ship.velocity.x, ship.velocity.y));
  return input.obstacles.filter((rock) => {
    const drift = Math.hypot(rock.velocity?.x ?? 0, rock.velocity?.y ?? 0);
    return (
      range(ship.position, rock.position) <= (reach + drift) * horizon + rock.radius + clearance
    );
  });
}

function remainingFlightDistance(input: ManeuverPlanningInput, position: WorldPoint): number {
  if (!input.committedImpact) return range(position, input.target);
  // Score forward progress through the target rather than penalizing a
  // forecast that passes its center after the real contact would occur.
  const dx = input.target.x - input.ship.position.x;
  const dy = input.target.y - input.ship.position.y;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const x = input.target.x - position.x;
  const y = input.target.y - position.y;
  return (x * dx + y * dy + Math.abs(x * dy - y * dx)) / distance;
}

function sampleForecast(
  preference: FlightManeuverPreference | undefined,
  samples: FlightForecastSample[],
  trial: PhysicalShipState,
  time: number,
  horizon: number
): void {
  if (!preference || (time < (samples.length + 1) * 0.75 - 0.000001 && time < horizon - 0.000001))
    return;
  samples.push({
    seconds: time,
    position: { ...trial.position },
    velocity: { ...trial.velocity },
    headingRadians: trial.headingRadians,
  });
}

function goalUtility(
  input: ManeuverPlanningInput,
  remaining: number,
  samples: readonly FlightForecastSample[]
): number {
  return (
    (range(input.ship.position, input.target) - remaining) * (input.preference?.routeWeight ?? 1) +
    (input.preference?.score(samples) ?? 0)
  );
}

function forecast(
  input: ManeuverPlanningInput,
  maneuver: FlightManeuver,
  obstacles: readonly FieldRouteObstacle[],
  horizon: number,
  previous: FlightManeuver | undefined,
  recordTrajectory = false
): ManeuverPlan {
  const trial = detachedPose(input.ship);
  const trialPerformance = detachedFlightPerformance(input.performance);
  const trajectory: WorldPoint[] = recordTrajectory ? [{ ...trial.position }] : [];
  const samples: FlightForecastSample[] = [];
  let effort = 0;
  for (let time = 0; time < horizon - 0.000001;) {
    const seconds = Math.min(FLIGHT_FORECAST_STEP_SECONDS, horizon - time);
    const start = obstacles.length ? { ...trial.position } : trial.position;
    advanceManeuverSequence(trial, maneuver, trialPerformance, time, seconds, input.bounds);
    if (recordTrajectory) trajectory.push({ ...trial.position });
    const contact = obstacles.some((rock) =>
      flightStepContactsObstacle(start, trial.position, rock, input.clearance, time, time + seconds)
    );
    if (contact) {
      return {
        maneuver,
        trajectory,
        safe: false,
        score:
          input.preference?.contactScore?.({
            seconds: time + seconds,
            position: trial.position,
            velocity: trial.velocity,
            headingRadians: trial.headingRadians,
          }) ?? -Infinity,
        contactSeconds: time + seconds,
        durationSeconds: time + seconds,
      };
    }
    effort +=
      (Math.abs(trial.angularThrust) +
        Math.abs(trial.lateralThrust) +
        Math.abs(trial.longitudinalThrust)) *
      seconds;
    time += seconds;
    sampleForecast(input.preference, samples, trial, time, horizon);
  }
  const remaining = remainingFlightDistance(input, trial.position);
  const speed = Math.hypot(trial.velocity.x, trial.velocity.y);
  const stoppingDistance =
    speed ** 2 / Math.max(1, 2 * input.performance.accelerationMetersPerSecond2);
  const overshoot = input.continuousFlight ? 0 : Math.max(0, stoppingDistance - remaining);
  const commandedSpeed = input.performance.combatSpeed * (input.speedFactor ?? 1);
  const excessSpeed =
    input.continuousFlight && !input.committedImpact
      ? Math.max(0, speed - commandedSpeed * (input.performance.maneuver?.boostActive ? 1.65 : 1))
      : 0;
  const score =
    goalUtility(input, remaining, samples) -
    overshoot * 2 -
    excessSpeed * horizon * 2 -
    effort * 0.5 -
    forwardTravelPenalty(input, trial) * (input.preference ? 0.25 : 1) -
    impactVelocityPenalty(input, trial) -
    (input.preferredHeading === undefined
      ? 0
      : 35 * Math.abs(Math.sin((trial.headingRadians - input.preferredHeading) / 2))) +
    (maneuver === previous ? Math.min(input.preference ? 12 : 3, remaining * 0.05) : 0);
  return { maneuver, trajectory, safe: true, score, durationSeconds: horizon };
}

function impactVelocityPenalty(input: ManeuverPlanningInput, trial: PhysicalShipState): number {
  if (!input.committedImpact) return 0;
  const heading = Math.atan2(
    input.target.y - input.ship.position.y,
    input.target.x - input.ship.position.x
  );
  const closing = trial.velocity.x * Math.cos(heading) + trial.velocity.y * Math.sin(heading);
  return Math.max(0, input.performance.combatSpeed - closing);
}

function betterPlan(plan: ManeuverPlan, best: ManeuverPlan | undefined): boolean {
  if (!best || (plan.safe && (!best.safe || plan.score > best.score))) return true;
  return (
    !best.safe &&
    !plan.safe &&
    ((plan.contactSeconds ?? 0) > (best.contactSeconds ?? 0) ||
      (plan.contactSeconds === best.contactSeconds && plan.score > best.score))
  );
}

function searchCandidates(
  input: ManeuverPlanningInput,
  obstacles: readonly FieldRouteObstacle[],
  horizon: number,
  previous: FlightManeuver | undefined,
  search: 'compact' | 'full' | 'expanded',
  best?: ManeuverPlan
): ManeuverPlan | undefined {
  for (const command of candidates(input, previous, search)) {
    const plan = forecast(input, command, obstacles, horizon, previous);
    if (betterPlan(plan, best)) best = plan;
  }
  return best;
}

/** Bounded receding-horizon search. Samples commands, never a reference polyline. */
export function planFlightManeuver(input: ManeuverPlanningInput): ManeuverPlan {
  const horizon = Math.max(FLIGHT_FORECAST_STEP_SECONDS, Math.min(6, input.horizonSeconds ?? 3));
  const obstacles = nearbyObstacles(input, horizon);
  const previous = remainingManeuver(input);
  const compact =
    input.adaptiveSearch === true && (obstacles.length === 0 || input.backgroundSearch === true);
  let best = searchCandidates(input, obstacles, horizon, previous, compact ? 'compact' : 'full');
  if (input.backgroundSearch && compact && obstacles.length && (!best?.safe || best.score < 1)) {
    // The compact winner already includes every unchanged candidate, with
    // its original hysteresis and tie order. Only score the additional offsets.
    best = searchCandidates(input, obstacles, horizon, previous, 'expanded', best);
  }
  return forecast(input, best!.maneuver, obstacles, horizon, previous, true);
}
